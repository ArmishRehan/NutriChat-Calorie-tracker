import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import { getProfile } from '@/db/profileRepo';
import {
  addWeight,
  listDayTotals,
  listGoals,
  listWeights,
  type DayTotalsRow,
  type GoalRow,
  type WeightPoint,
} from '@/db/progressRepo';
import { useChatStore } from '@/features/chat/chatStore';
import { fibreTargetG } from '@/features/profile/calc';
import { useDaySync } from '@/features/day/useDaySync';
import { weeklyTips } from '@/features/progress/aiTips';
import { BarChart, WeightChart } from '@/features/progress/charts';
import {
  buildDays,
  buildWeeklyReport,
  isOnTarget,
  weightTrend,
  type DayPoint,
  type InsightKind,
} from '@/features/progress/report';
import { ProgressBar } from '@/features/today/MacroBars';
import { useSettingsStore } from '@/stores/settingsStore';
import { spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { addDays, fromDateKey } from '@/utils/date';
import { fmtKcal } from '@/utils/format';
import { formatWeight, kgToLb, lbToKg, parseDecimal } from '@/utils/units';

type Range = 7 | 30 | 90;
/** Load enough history for the 90-day view plus the previous week for comparisons. */
const HISTORY_DAYS = 97;

/** The weekly card shows only the most useful observations, to keep it calm. */
const MAX_INSIGHTS = 2;
const INSIGHT_ICON: Record<InsightKind, ComponentProps<typeof Ionicons>['name']> = {
  good: 'checkmark-circle-outline',
  up: 'trending-up-outline',
  down: 'trending-down-outline',
  tip: 'bulb-outline',
};

/** "23 to 29 Nov", or "28 Nov to 4 Dec" across months. */
function weekRange(from: string, to: string): string {
  const a = fromDateKey(from);
  const b = fromDateKey(to);
  const month = (d: Date) => d.toLocaleDateString(undefined, { month: 'short' });
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} to ${b.getDate()} ${month(b)}`
    : `${a.getDate()} ${month(a)} to ${b.getDate()} ${month(b)}`;
}

const longDate = (d: string) =>
  fromDateKey(d).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

export default function ProgressScreen() {
  const { colors } = useAppTheme();
  useDaySync();
  const today = useChatStore((s) => s.currentDay);
  const chatTotals = useChatStore((s) => s.totals); // changes whenever something is logged
  const units = useSettingsStore((s) => s.units);
  const [range, setRange] = useState<Range>(7);
  const [rows, setRows] = useState<DayTotalsRow[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [weights, setWeights] = useState<WeightPoint[]>([]);
  const [targetWeight, setTargetWeight] = useState<number | null>(null);
  const [selBar, setSelBar] = useState<number | null>(null);
  const [selWeight, setSelWeight] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [weighing, setWeighing] = useState(false);
  const [tips, setTips] = useState<string | null>(null);
  const [tipsLoading, setTipsLoading] = useState(false);

  const load = useCallback(() => {
    const from = addDays(today, -HISTORY_DAYS);
    Promise.all([listDayTotals(from, today), listGoals(), listWeights(from, today), getProfile()])
      .then(([r, g, w, p]) => {
        setRows(r);
        setGoals(g);
        setWeights(w);
        setTargetWeight(p?.targetWeightKg ?? null);
      })
      .catch((err: unknown) => console.error('progress load failed', err));
    // chatTotals: reload after logging elsewhere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, chatTotals]);
  useFocusEffect(load);

  const week = useMemo(
    () => buildDays(addDays(today, -6), today, rows, goals),
    [today, rows, goals],
  );
  const prevWeek = useMemo(
    () => buildDays(addDays(today, -13), addDays(today, -7), rows, goals),
    [today, rows, goals],
  );
  const report = useMemo(
    () => buildWeeklyReport(week, prevWeek, weights),
    [week, prevWeek, weights],
  );

  const days = useMemo(
    () => buildDays(addDays(today, -(range - 1)), today, rows, goals),
    [today, range, rows, goals],
  );
  const rangeWeights = weights.filter((w) => w.date >= days[0]!.date);
  const trend = weightTrend(weights).filter((w) => w.date >= days[0]!.date);
  const logged = days.filter((d) => d.logged);
  const avg = (f: (d: DayPoint) => number) =>
    logged.length ? Math.round(logged.reduce((a, d) => a + f(d), 0) / logged.length) : 0;
  const lastGoal = goals[goals.length - 1];

  const selDay = selBar !== null ? days[selBar] : undefined;
  const selW = selWeight !== null ? rangeWeights[selWeight] : undefined;
  const latestWeight = weights[weights.length - 1];

  const askTips = async () => {
    setTipsLoading(true);
    try {
      setTips(await weeklyTips(report));
    } catch (err) {
      Alert.alert('Could not get tips', err instanceof Error ? err.message : String(err));
    } finally {
      setTipsLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <Screen>
        <AppText variant="title">Progress</AppText>

        {/* Weekly report: last 7 days ending today. */}
        <Card>
          <View style={styles.headRow}>
            <AppText variant="heading" style={styles.flex}>
              This week
            </AppText>
            <AppText variant="caption" tone="secondary">
              {weekRange(report.from, report.to)}
            </AppText>
          </View>

          <View style={styles.hero}>
            <AppText variant="caption" tone="secondary">
              Average consumed per day
            </AppText>
            <View style={styles.heroValue}>
              <AppText variant="title">{fmtKcal(report.avgKcal)}</AppText>
              <AppText tone="secondary">
                {report.avgGoal > 0 ? `/ ${fmtKcal(report.avgGoal)} kcal` : 'kcal'}
              </AppText>
            </View>
            {report.avgGoal > 0 ? (
              <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.min(report.avgKcal / report.avgGoal, 1) * 100}%`,
                      backgroundColor: colors.accent,
                    },
                  ]}
                />
              </View>
            ) : null}
          </View>

          <View style={styles.tiles}>
            <Tile label="Days logged" value={`${report.daysLogged}/7`} />
            <Tile
              label="Protein"
              value={`${report.avgProteinG} g`}
              sub={report.proteinTarget > 0 ? `of ${report.proteinTarget} g` : undefined}
            />
            <Tile
              label="Weight"
              value={
                report.weightChangeKg === null
                  ? 'No data'
                  : `${report.weightChangeKg > 0 ? '+' : ''}${units.weight === 'lb' ? Math.round(kgToLb(report.weightChangeKg) * 10) / 10 : report.weightChangeKg} ${units.weight}`
              }
              muted={report.weightChangeKg === null}
            />
          </View>

          {report.insights.length > 0 ? (
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
          ) : null}
          {report.insights.slice(0, MAX_INSIGHTS).map((i) => (
            <View key={i.text} style={styles.insight}>
              <Ionicons
                name={INSIGHT_ICON[i.kind]}
                size={16}
                color={i.kind === 'good' ? colors.accent : colors.textSecondary}
              />
              <AppText variant="caption" style={styles.flex}>
                {i.text}
              </AppText>
            </View>
          ))}

          {tips ? (
            <View style={[styles.tips, { backgroundColor: colors.accentSoft }]}>
              <AppText variant="caption" style={styles.bold}>
                AI tips
              </AppText>
              <AppText variant="caption">{tips}</AppText>
            </View>
          ) : null}
          {report.daysLogged > 0 ? (
            <Pressable
              onPress={() => void askTips()}
              disabled={tipsLoading}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.tipsLink}>
              {tipsLoading ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Ionicons name="sparkles-outline" size={16} color={colors.accent} />
              )}
              <AppText variant="caption" tone="accent" style={styles.bold}>
                {tips ? 'New tips' : 'Get AI tips'}
              </AppText>
            </Pressable>
          ) : null}
        </Card>

        <SegmentedControl
          accessibilityLabel="Chart range"
          options={[
            { value: 7 as Range, label: '7 days' },
            { value: 30 as Range, label: '30 days' },
            { value: 90 as Range, label: '90 days' },
          ]}
          value={range}
          onChange={(r) => {
            setRange(r);
            setSelBar(null);
            setSelWeight(null);
          }}
        />

        <Card>
          <View style={styles.headRow}>
            <AppText variant="heading" style={styles.flex}>
              Calories consumed
            </AppText>
            {logged.length > 0 ? (
              <AppText variant="caption" tone="secondary">
                {logged.filter(isOnTarget).length}/{logged.length} days on target
              </AppText>
            ) : null}
          </View>
          <BarChart
            data={days.map((d) => ({ date: d.date, value: d.kcalIn, ref: d.budget }))}
            selected={selBar}
            onSelect={setSelBar}
            color={colors.accent}
          />
          {selDay ? (
            <AppText variant="caption" accessibilityLiveRegion="polite">
              {`${longDate(selDay.date)}: ${selDay.logged ? `${fmtKcal(selDay.kcalIn)} kcal` : 'nothing logged'} of ${fmtKcal(selDay.budget)}`}
            </AppText>
          ) : null}
          <Pressable onPress={() => setShowTable((s) => !s)} accessibilityRole="button" hitSlop={8}>
            <AppText variant="caption" tone="accent">
              {showTable ? 'Hide table' : 'Show as table'}
            </AppText>
          </Pressable>
          {showTable ? (
            <View accessibilityRole="list">
              {[...days].reverse().map((d) => (
                <View key={d.date} style={[styles.tableRow, { borderTopColor: colors.border }]}>
                  <AppText variant="caption" style={styles.flex}>
                    {longDate(d.date)}
                  </AppText>
                  <AppText variant="caption" style={styles.num}>
                    {d.logged ? fmtKcal(d.kcalIn) : '0'}
                  </AppText>
                  <AppText variant="caption" tone="secondary" style={styles.num}>
                    / {fmtKcal(d.budget)}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}
        </Card>

        <Card>
          <View style={styles.headRow}>
            <AppText variant="heading" style={styles.flex}>
              Weight
            </AppText>
            <Button
              label="Log weight"
              variant="secondary"
              size="small"
              onPress={() => setWeighing(true)}
            />
          </View>
          {rangeWeights.length === 0 ? (
            <AppText variant="caption" tone="secondary">
              No weigh-ins yet.
            </AppText>
          ) : (
            <>
              <WeightChart
                points={rangeWeights.map((w) => ({ date: w.date, value: w.weightKg }))}
                trend={trend.map((w) => ({ date: w.date, value: w.weightKg }))}
                dates={days.map((d) => d.date)}
                target={targetWeight}
                selected={selWeight}
                onSelect={setSelWeight}
              />
              <AppText
                variant="caption"
                tone={selW ? 'default' : 'secondary'}
                accessibilityLiveRegion="polite">
                {selW
                  ? `${longDate(selW.date)}: ${formatWeight(selW.weightKg, units.weight)}`
                  : latestWeight
                    ? `Latest ${formatWeight(latestWeight.weightKg, units.weight)}${targetWeight ? ` · target ${formatWeight(targetWeight, units.weight)}` : ''}`
                    : ''}
              </AppText>
            </>
          )}
        </Card>

        <Card>
          <View style={styles.headRow}>
            <AppText variant="heading" style={styles.flex}>
              Average per day
            </AppText>
            <AppText variant="caption" tone="secondary">
              {logged.length} logged day{logged.length === 1 ? '' : 's'}
            </AppText>
          </View>
          <ProgressBar
            label="Protein"
            value={avg((d) => d.proteinG)}
            target={lastGoal?.proteinG ?? 0}
            unit="g"
            color={colors.protein}
          />
          <ProgressBar
            label="Carbs"
            value={avg((d) => d.carbsG)}
            target={lastGoal?.carbsG ?? 0}
            unit="g"
            color={colors.carbs}
          />
          <ProgressBar
            label="Fat"
            value={avg((d) => d.fatG)}
            target={lastGoal?.fatG ?? 0}
            unit="g"
            color={colors.fat}
          />
          <ProgressBar
            label="Fibre"
            value={avg((d) => d.fiberG)}
            target={fibreTargetG(lastGoal?.kcal ?? 0)}
            unit="g"
            color={colors.fibre}
          />
          <ProgressBar
            label="Water"
            value={avg((d) => d.waterMl)}
            target={lastGoal?.waterMl ?? 0}
            unit="ml"
            color={colors.water}
          />
        </Card>
      </Screen>

      {weighing ? (
        <WeightModal
          unit={units.weight}
          initial={latestWeight?.weightKg ?? null}
          onCancel={() => setWeighing(false)}
          onSave={async (kg) => {
            setWeighing(false);
            await addWeight(today, kg);
            load();
          }}
        />
      ) : null}
    </View>
  );
}

function Tile({
  label,
  value,
  sub,
  muted,
}: {
  label: string;
  value: string;
  sub?: string;
  muted?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.surfaceAlt }]}>
      <AppText variant="caption" tone="secondary" numberOfLines={1}>
        {label}
      </AppText>
      <AppText
        tone={muted ? 'secondary' : 'default'}
        style={styles.bold}
        numberOfLines={1}
        adjustsFontSizeToFit>
        {value}
      </AppText>
      {sub ? (
        <AppText variant="caption" tone="secondary" numberOfLines={1}>
          {sub}
        </AppText>
      ) : null}
    </View>
  );
}

function WeightModal({
  unit,
  initial,
  onSave,
  onCancel,
}: {
  unit: 'kg' | 'lb';
  initial: number | null;
  onSave: (kg: number) => void;
  onCancel: () => void;
}) {
  const { colors } = useAppTheme();
  const toUnit = (kg: number) => (unit === 'lb' ? Math.round(kgToLb(kg) * 10) / 10 : kg);
  const [text, setText] = useState(initial ? String(toUnit(initial)) : '');
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const v = parseDecimal(text);
    const kg = v === null ? null : unit === 'lb' ? lbToKg(v) : v;
    if (kg === null || kg < 20 || kg > 400) return setError('Enter a realistic weight.');
    onSave(Math.round(kg * 10) / 10);
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
          <AppText variant="heading">Today’s weight</AppText>
          <TextField
            label="Weight"
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            suffix={unit}
            autoFocus
            error={error ?? undefined}
            hint="Weigh at the same time each day (e.g. morning, before breakfast)."
          />
          <View style={styles.dialogButtons}>
            <View style={styles.flex}>
              <Button label="Cancel" variant="secondary" onPress={onCancel} />
            </View>
            <View style={styles.flex}>
              <Button label="Save" onPress={save} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: { gap: spacing.xs, paddingVertical: spacing.xs },
  heroValue: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: spacing.xs },
  fill: { height: '100%', borderRadius: 3 },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, borderRadius: 12, padding: spacing.md, gap: 2 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: spacing.xs },
  insight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tips: { borderRadius: 12, padding: spacing.md, gap: spacing.xs },
  tipsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
    paddingTop: spacing.xs,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  num: { minWidth: 56, textAlign: 'right' },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  dialog: { borderRadius: 16, padding: spacing.lg, gap: spacing.md },
  dialogButtons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
});
