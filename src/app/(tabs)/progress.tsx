import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, View } from 'react-native';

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
import { useDaySync } from '@/features/day/useDaySync';
import { weeklyTips } from '@/features/progress/aiTips';
import { BarChart, WeightChart } from '@/features/progress/charts';
import {
  buildDays,
  buildWeeklyReport,
  isOnTarget,
  weightTrend,
  type DayPoint,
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
          <AppText variant="heading">This week</AppText>
          <AppText variant="caption" tone="secondary">
            {longDate(report.from)} – {longDate(report.to)}
          </AppText>
          <View style={styles.grid}>
            <Stat
              label="Avg eaten / day"
              value={`${fmtKcal(report.avgKcal)} kcal`}
              sub={`goal ${fmtKcal(report.avgGoal)}`}
            />
            <Stat
              label="Days logged"
              value={`${report.daysLogged} / 7`}
              sub={`${report.daysOnTarget} on target`}
            />
            <Stat
              label="Avg protein"
              value={`${report.avgProteinG} g`}
              sub={`target ${report.proteinTarget} g`}
            />
            <Stat
              label="Weight trend"
              value={
                report.weightChangeKg === null
                  ? '—'
                  : `${report.weightChangeKg > 0 ? '+' : ''}${units.weight === 'lb' ? Math.round(kgToLb(report.weightChangeKg) * 10) / 10 : report.weightChangeKg} ${units.weight}`
              }
              sub={`exercise ${fmtKcal(report.exerciseKcal)} kcal`}
            />
          </View>
          {report.insights.map((t) => (
            <View key={t} style={styles.bullet}>
              <AppText tone="secondary">•</AppText>
              <AppText style={styles.flex}>{t}</AppText>
            </View>
          ))}
          {tips ? (
            <View style={[styles.tips, { backgroundColor: colors.accentSoft }]}>
              <AppText variant="caption" style={styles.bold}>
                AI tips
              </AppText>
              <AppText>{tips}</AppText>
            </View>
          ) : null}
          {report.daysLogged > 0 ? (
            <Button
              label={tips ? 'Ask again' : 'Get AI tips for this week'}
              variant="secondary"
              onPress={() => void askTips()}
              loading={tipsLoading}
            />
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
          <AppText variant="heading">Calories eaten</AppText>
          <AppText variant="caption" tone="secondary">
            Bars = eaten. Dashed line = goal + exercise. {logged.filter(isOnTarget).length} of{' '}
            {logged.length} logged days on target (±10%).
          </AppText>
          <BarChart
            data={days.map((d) => ({ date: d.date, value: d.kcalIn, ref: d.budget }))}
            selected={selBar}
            onSelect={setSelBar}
            color={colors.accent}
          />
          <AppText
            variant="caption"
            tone={selDay ? 'default' : 'secondary'}
            accessibilityLiveRegion="polite">
            {selDay
              ? `${longDate(selDay.date)}: ${selDay.logged ? `${fmtKcal(selDay.kcalIn)} eaten` : 'nothing logged'} · goal ${fmtKcal(selDay.goal)}${selDay.kcalOut ? ` + ${fmtKcal(selDay.kcalOut)} exercise` : ''}`
              : 'Tap a bar to see that day.'}
          </AppText>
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
                    {d.logged ? fmtKcal(d.kcalIn) : '—'}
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
            <Button label="Log weight" variant="secondary" onPress={() => setWeighing(true)} />
          </View>
          {rangeWeights.length === 0 ? (
            <AppText tone="secondary">
              No weigh-ins in this period. Tap Log weight, or type “weight 72.4” in the chat.
            </AppText>
          ) : (
            <>
              <AppText variant="caption" tone="secondary">
                Dots = weigh-ins. Line = smoothed trend
                {targetWeight ? '. Dashed = your target' : ''}.
              </AppText>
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
                    ? `Latest ${formatWeight(latestWeight.weightKg, units.weight)} on ${longDate(latestWeight.date)}${targetWeight ? ` · target ${formatWeight(targetWeight, units.weight)}` : ''}`
                    : ''}
              </AppText>
            </>
          )}
        </Card>

        <Card>
          <AppText variant="heading">Daily averages</AppText>
          <AppText variant="caption" tone="secondary">
            Over the {logged.length} logged day{logged.length === 1 ? '' : 's'} in the last {range}{' '}
            days.
          </AppText>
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

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
      <AppText style={styles.bold}>{value}</AppText>
      {sub ? (
        <AppText variant="caption" tone="secondary">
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  stat: { width: '50%', gap: 2 },
  bullet: { flexDirection: 'row', gap: spacing.sm },
  tips: { borderRadius: 12, padding: spacing.md, gap: spacing.xs },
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
