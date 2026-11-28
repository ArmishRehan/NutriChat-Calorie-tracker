import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import { GEMINI } from '@/config';
import { getApiUsage } from '@/db/apiUsageRepo';
import { getDb } from '@/db/client';
import { getSchemaVersion } from '@/db/migrate';
import { getLatestWeightKg, getProfile, getTargetsFor } from '@/db/profileRepo';
import { ApiKeyPanel } from '@/features/apiKey/ApiKeyPanel';
import type { NutritionTargets, Profile } from '@/features/profile/types';
import {
  DAY_START_HOURS,
  GLASS_ML_MAX,
  GLASS_ML_MIN,
  useSettingsStore,
  type ThemePreference,
} from '@/stores/settingsStore';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { formatHeight, formatWeight, parseDecimal } from '@/utils/units';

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
  const { colors } = useAppTheme();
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
      <Switch
        value={on}
        onValueChange={(v) => void setOn(v)}
        trackColor={{ true: colors.accent, false: colors.border }}
        accessibilityLabel="Auto-save high-confidence entries"
      />
    </View>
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
      <AppText variant="caption" tone="secondary">
        Used by “+ 1 glass” on the Today tab and when you tell the chat “2 glasses of water”.
        Currently {glassMl} ml.
      </AppText>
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
        label="Or your own size"
        value={custom}
        onChangeText={setCustom}
        onEndEditing={applyCustom}
        onSubmitEditing={applyCustom}
        keyboardType="number-pad"
        suffix="ml"
        placeholder="e.g. 350"
        error={error ?? undefined}
      />
    </Card>
  );
}

/** When a new log day begins, so late-night meals count towards the day before. */
function DayStartSetting() {
  const dayStartHour = useSettingsStore((s) => s.dayStartHour);
  const setDayStartHour = useSettingsStore((s) => s.setDayStartHour);
  return (
    <Card>
      <AppText variant="heading">New day starts at</AppText>
      <AppText variant="caption" tone="secondary">
        Food you log before this time counts towards the previous day. With 4 AM, a 1 AM snack is
        part of yesterday. You can always open any day on the Log tab with the arrows.
      </AppText>
      <SegmentedControl
        accessibilityLabel="New day starts at"
        options={DAY_START_HOURS.map((h) => ({
          value: h,
          label: h === 0 ? '12 AM' : `${h} AM`,
        }))}
        value={dayStartHour}
        onChange={(h) => void setDayStartHour(h)}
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

  return (
    <Screen>
      <AppText variant="title">Settings</AppText>

      <Card>
        <AppText variant="heading">Gemini AI & API key</AppText>
        <AppText variant="caption" tone="secondary">
          Changing the key never affects your logged data — it is stored on this phone.
        </AppText>
        <ApiKeyPanel onSaved={load} />
        <AppText tone="secondary">
          Requests today: {usage ?? '…'}{' '}
          <AppText variant="caption" tone="secondary">
            (counted on this phone; Google’s daily quota resets at midnight Pacific time)
          </AppText>
        </AppText>
        <Button label="Refresh count" variant="secondary" onPress={load} />
        <ModelSettings />
        <AutoSaveToggle />
      </Card>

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
            {targets.kcal} kcal · P {targets.proteinG} g · C {targets.carbsG} g · F {targets.fatG} g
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
        <AppText variant="heading">About</AppText>
        <AppText tone="secondary">Database schema version: {schemaVersion ?? '…'}</AppText>
        <AppText tone="secondary">
          Reminders and data export/import arrive in a later milestone.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  unitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  unitLabel: { width: 64 },
  flex: { flex: 1 },
});
