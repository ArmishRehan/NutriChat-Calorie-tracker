import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Constants from 'expo-constants';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { ActionSheet } from '@/components/ActionSheet';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import { TimePickerModal } from '@/components/TimePickerModal';
import { Toggle } from '@/components/Toggle';
import { GEMINI } from '@/config';
import { getApiUsage } from '@/db/apiUsageRepo';
import { getDb } from '@/db/client';
import { getSchemaVersion } from '@/db/migrate';
import { getLatestWeightKg, getProfile, getTargetsFor } from '@/db/profileRepo';
import { useAiKeyStore } from '@/features/apiKey/aiKeyStore';
import { ApiKeyPanel } from '@/features/apiKey/ApiKeyPanel';
import { COMPANY_NAME } from '@/features/onboarding/introSlides';
import { removeKey } from '@/features/apiKey/connect';
import type { NutritionTargets, Profile } from '@/features/profile/types';
import {
  GLASS_ML_MAX,
  GLASS_ML_MIN,
  useSettingsStore,
  type ThemePreference,
} from '@/stores/settingsStore';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { formatClock } from '@/utils/date';
import { formatHeight, formatWeight, parseDecimal } from '@/utils/units';
import { fibreTargetG } from '@/features/profile/calc';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const GOAL_LABEL = { lose: 'Lose weight', maintain: 'Maintain', gain: 'Gain weight' } as const;

const MODEL_PRESETS = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Fastest',
    hint: 'Flash-Lite: quickest replies, slightly rougher estimates.',
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Balanced',
    hint: 'Gemini 3.6 Flash: good estimates, usually fast.',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Best',
    hint: 'Gemini 3.8 Flash: best estimates; can be slow when busy (the app falls back automatically).',
  },
] as const;

function ModelSettings() {
  const modelId = useSettingsStore((s) => s.modelId);
  const photoModelId = useSettingsStore((s) => s.photoModelId);
  const setModelId = useSettingsStore((s) => s.setModelId);
  const setPhotoModelId = useSettingsStore((s) => s.setPhotoModelId);
  const [text, setText] = useState(modelId);
  const [photo, setPhoto] = useState(photoModelId ?? '');
  const fallbackModelIds = useSettingsStore((s) => s.fallbackModelIds);
  const setFallbackModelIds = useSettingsStore((s) => s.setFallbackModelIds);
  const [fallbacks, setFallbacks] = useState(fallbackModelIds.join(', '));

  const preset = MODEL_PRESETS.find((p) => p.id === modelId)?.id ?? null;

  return (
    <>
      <AppText variant="caption" tone="secondary">
        Speed vs. quality
      </AppText>
      <SegmentedControl
        accessibilityLabel="Model preset"
        options={MODEL_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
        value={preset}
        onChange={(id) => {
          setText(id);
          void setModelId(id);
        }}
      />
      <AppText variant="caption" tone="secondary">
        {MODEL_PRESETS.find((p) => p.id === preset)?.hint ?? 'Custom model'}
      </AppText>
      <TextField
        label="Model ID"
        value={text}
        onChangeText={setText}
        onEndEditing={() =>
          void setModelId(text).then(() => setText(text.trim() || GEMINI.defaultModelId))
        }
        autoCapitalize="none"
        autoCorrect={false}
        hint={`Default: ${GEMINI.defaultModelId}. Empty = default.`}
      />
      <TextField
        label="Fallback models (comma-separated)"
        value={fallbacks}
        onChangeText={setFallbacks}
        onEndEditing={() => void setFallbackModelIds(fallbacks.split(','))}
        autoCapitalize="none"
        autoCorrect={false}
        hint={`Used automatically when the main model is busy. Default: ${GEMINI.defaultFallbackModelIds.join(', ')}`}
      />
      <TextField
        label="Photo model (accurate mode, optional)"
        value={photo}
        onChangeText={setPhoto}
        onEndEditing={() => void setPhotoModelId(photo)}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Same as above"
        hint="Photos try this model first, then the normal ones above. Empty = same as text. A Pro model may estimate photos better but may not be on the free tier."
      />
    </>
  );
}

function AutoSaveToggle() {
  const on = useSettingsStore((s) => s.autoSaveHighConfidence);
  const setOn = useSettingsStore((s) => s.setAutoSaveHighConfidence);
  return (
    <View style={styles.unitRow}>
      <View style={styles.flex}>
        <AppText>Auto-save high-confidence entries</AppText>
        <AppText variant="caption" tone="secondary">
          Skip the Save tap when the AI is sure about every item.
        </AppText>
      </View>
      <Toggle
        value={on}
        onValueChange={(v) => void setOn(v)}
        accessibilityLabel="Auto-save high-confidence entries"
      />
    </View>
  );
}

/** The one AI setting most people need: is it connected? Tap to connect, change or remove. */
function AIRow() {
  const { colors } = useAppTheme();
  const hasKey = useAiKeyStore((s) => s.hasKey);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const connect = () => router.push('/connect-ai');

  return (
    <Card>
      <Pressable
        onPress={hasKey ? () => setMenu(true) : connect}
        accessibilityRole="button"
        accessibilityLabel={hasKey ? 'AI connected. Change or remove the key' : 'Connect the AI'}
        style={styles.aiRow}>
        <Ionicons name="sparkles-outline" size={22} color={colors.accent} />
        <View style={styles.flex}>
          <AppText style={styles.bold}>AI</AppText>
          <AppText variant="caption" tone={hasKey ? 'accent' : 'secondary'}>
            {hasKey ? 'Connected ✓' : 'Not connected'}
          </AppText>
        </View>
        {hasKey ? (
          <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
        ) : (
          <Button label="Connect" size="small" onPress={connect} />
        )}
      </Pressable>
      <ActionSheet
        visible={menu}
        title="AI key"
        message="Changing the key never affects your logged data. It is stored on this phone."
        options={[
          { label: 'Change key', icon: 'key-outline', onPress: connect },
          { label: 'Remove key', icon: 'trash-outline', onPress: () => setConfirm(true) },
        ]}
        onClose={() => setMenu(false)}
      />
      <ConfirmDialog
        visible={confirm}
        title="Remove the AI key?"
        message="AI estimates stop until you connect again. Your logged data stays."
        confirmLabel="Remove"
        destructive
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          void removeKey();
        }}
      />
    </Card>
  );
}

/** Model choice, request count, auto-save and key diagnostics. Collapsed by default. */
function AdvancedSettings({ usage, onRefresh }: { usage: number | null; onRefresh: () => void }) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.aiRow}>
        <AppText variant="heading" style={styles.flex}>
          Advanced
        </AppText>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.textSecondary}
        />
      </Pressable>
      {open ? (
        <>
          <ModelSettings />
          <AutoSaveToggle />
          <AppText tone="secondary">
            Requests today: {usage ?? '…'}{' '}
            <AppText variant="caption" tone="secondary">
              (counted on this phone; Google’s daily quota resets at midnight Pacific time)
            </AppText>
          </AppText>
          <Button label="Refresh count" variant="secondary" size="small" onPress={onRefresh} />
          <ApiKeyPanel />
        </>
      ) : null}
    </Card>
  );
}

const GLASS_PRESETS = [150, 200, 250, 300, 500] as const;

/** Size of one glass of water: used by "+ 1 glass" on Today and by the AI ("2 glasses"). */
function GlassSetting() {
  const glassMl = useSettingsStore((s) => s.glassMl);
  const setGlassMl = useSettingsStore((s) => s.setGlassMl);
  const isPreset = (GLASS_PRESETS as readonly number[]).includes(glassMl);
  const [custom, setCustom] = useState(isPreset ? '' : String(glassMl));
  const [error, setError] = useState<string | null>(null);

  const applyCustom = () => {
    if (!custom.trim()) return;
    const n = parseDecimal(custom);
    if (n === null || n < GLASS_ML_MIN || n > GLASS_ML_MAX) {
      setError(`Enter ${GLASS_ML_MIN}–${GLASS_ML_MAX} ml.`);
      return;
    }
    setError(null);
    void setGlassMl(n);
  };

  return (
    <Card>
      <AppText variant="heading">Water glass size</AppText>
      <SegmentedControl
        accessibilityLabel="Glass size"
        options={GLASS_PRESETS.map((ml) => ({ value: ml, label: `${ml}` }))}
        value={isPreset ? glassMl : null}
        onChange={(ml) => {
          setCustom('');
          setError(null);
          void setGlassMl(ml);
        }}
      />
      <TextField
        value={custom}
        onChangeText={setCustom}
        onEndEditing={applyCustom}
        onSubmitEditing={applyCustom}
        keyboardType="number-pad"
        suffix="ml"
        placeholder="Custom size"
        error={error ?? undefined}
      />
    </Card>
  );
}

/** When a new log day begins, so late-night meals count towards the day before. */
function DayStartSetting() {
  const { colors } = useAppTheme();
  const dayStartMinutes = useSettingsStore((s) => s.dayStartMinutes);
  const setDayStartMinutes = useSettingsStore((s) => s.setDayStartMinutes);
  const [clock, setClock] = useState(false);
  const time = formatClock(dayStartMinutes);

  return (
    <Card>
      <View style={styles.aiRow}>
        <AppText variant="heading" style={styles.flex}>
          New day starts at
        </AppText>
        <Pressable
          onPress={() => setClock(true)}
          accessibilityRole="button"
          accessibilityLabel={`New day starts at ${time}. Change`}
          style={[styles.timeBtn, { backgroundColor: colors.surfaceAlt }]}>
          <Ionicons name="time-outline" size={18} color={colors.accent} />
          <AppText style={styles.bold}>{time}</AppText>
        </Pressable>
      </View>
      <TimePickerModal
        visible={clock}
        title="New day starts at"
        value={dayStartMinutes}
        onSet={(m) => void setDayStartMinutes(m)}
        onClose={() => setClock(false)}
      />
    </Card>
  );
}

export default function SettingsScreen() {
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const units = useSettingsStore((s) => s.units);
  const setUnits = useSettingsStore((s) => s.setUnits);
  const [schemaVersion, setSchemaVersion] = useState<number | null>(null);
  const [usage, setUsage] = useState<number | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [weight, setWeight] = useState<number | null>(null);
  const [targets, setTargets] = useState<NutritionTargets | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  /** `focus=ai`: opened from a "Tap to fix" link, so show the AI row at the top. */
  const { focus } = useLocalSearchParams<{ focus?: string }>();

  const load = useCallback(() => {
    Promise.all([
      getDb().then(getSchemaVersion),
      getApiUsage(),
      getProfile(),
      getLatestWeightKg(),
      getTargetsFor(),
    ])
      .then(([v, u, p, w, t]) => {
        setSchemaVersion(v);
        setUsage(u);
        setProfile(p);
        setWeight(w);
        setTargets(t);
      })
      .catch((err: unknown) => console.error('Failed to load settings', err));
  }, []);

  // Refresh when returning from the edit screen or after a connection test.
  useFocusEffect(load);
  useFocusEffect(
    useCallback(() => {
      if (focus !== 'ai') return;
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      router.setParams({ focus: undefined });
    }, [focus]),
  );

  return (
    <Screen scrollRef={scrollRef}>
      <AppText variant="title">Settings</AppText>

      <AIRow />

      <Card>
        <AppText variant="heading">Profile & goals</AppText>
        {profile ? (
          <>
            <AppText>
              {profile.name} · {formatHeight(profile.heightCm, units.height)}
              {weight !== null ? ` · ${formatWeight(weight, units.weight)}` : ''}
            </AppText>
            <AppText tone="secondary">
              {GOAL_LABEL[profile.goal]}
              {profile.goal !== 'maintain' ? ` · ${profile.targetRateKgPerWeek} kg/week` : ''}
              {profile.targetWeightKg !== null
                ? ` · target ${formatWeight(profile.targetWeightKg, units.weight)}`
                : ''}
            </AppText>
          </>
        ) : (
          <AppText tone="secondary">No profile yet.</AppText>
        )}
        {targets ? (
          <AppText tone="secondary">
            {targets.kcal} kcal · Protein {targets.proteinG} g · Carbs {targets.carbsG} g · Fat{' '}
            {targets.fatG} g · Fibre {fibreTargetG(targets.kcal)} g
          </AppText>
        ) : null}
        <Button
          label="Edit profile & goals"
          variant="secondary"
          onPress={() => router.push('/edit-profile')}
        />
      </Card>

      <DayStartSetting />

      <GlassSetting />

      <Card>
        <AppText variant="heading">Units</AppText>
        <View style={styles.unitRow}>
          <AppText style={styles.unitLabel}>Weight</AppText>
          <View style={styles.flex}>
            <SegmentedControl
              accessibilityLabel="Weight unit"
              options={[
                { value: 'kg', label: 'kg' },
                { value: 'lb', label: 'lb' },
              ]}
              value={units.weight}
              onChange={(weight) => void setUnits({ weight })}
            />
          </View>
        </View>
        <View style={styles.unitRow}>
          <AppText style={styles.unitLabel}>Height</AppText>
          <View style={styles.flex}>
            <SegmentedControl
              accessibilityLabel="Height unit"
              options={[
                { value: 'cm', label: 'cm' },
                { value: 'ft', label: 'ft/in' },
              ]}
              value={units.height}
              onChange={(height) => void setUnits({ height })}
            />
          </View>
        </View>
        <View style={styles.unitRow}>
          <AppText style={styles.unitLabel}>Volume</AppText>
          <View style={styles.flex}>
            <SegmentedControl
              accessibilityLabel="Volume unit"
              options={[
                { value: 'ml', label: 'ml' },
                { value: 'oz', label: 'fl oz' },
              ]}
              value={units.volume}
              onChange={(volume) => void setUnits({ volume })}
            />
          </View>
        </View>
      </Card>

      <Card>
        <AppText variant="heading">Theme</AppText>
        <SegmentedControl
          accessibilityLabel="Theme"
          options={THEME_OPTIONS}
          value={theme}
          onChange={(t) => void setTheme(t)}
        />
      </Card>

      <Card>
        <AppText variant="heading">Reminders & data</AppText>
        <Button label="Reminders" variant="secondary" onPress={() => router.push('/reminders')} />
        <Button
          label="Backup & Google account"
          variant="secondary"
          onPress={() => router.push('/data')}
        />
      </Card>

      <AdvancedSettings usage={usage} onRefresh={load} />

      <Card>
        <AppText variant="heading">About</AppText>
        <AppText>
          NutriChat {Constants.expoConfig?.version ?? ''} by {COMPANY_NAME}
        </AppText>
        <AppText tone="secondary">Database schema version: {schemaVersion ?? '…'}</AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  unitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  unitLabel: { width: 64 },
  aiRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  timeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: 999,
  },
});
