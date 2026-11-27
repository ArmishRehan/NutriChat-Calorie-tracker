import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { buildChatRows, type ChatRow } from '@/features/chat/chatRows';
import { useChatStore } from '@/features/chat/chatStore';
import { MessageItem } from '@/features/chat/MessageItem';
import { TypingIndicator } from '@/features/chat/TypingIndicator';
import { fontSize, radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { addDays, fromDateKey, relativeDayLabel, toDateKey } from '@/utils/date';
import { fmtKcal } from '@/utils/format';

const EXAMPLES = [
  '2 roti, 1 katori daal mash and salad for lunch',
  'half plate chicken biryani and raita',
  'walked 40 minutes briskly',
  'weight 72.4',
];

/** ‹ Yesterday · Today › switcher (tap the date to pick any day) plus that day's totals. */
function DayHeader() {
  const { colors } = useAppTheme();
  const day = useChatStore((s) => s.day);
  const totals = useChatStore((s) => s.totals);
  const targets = useChatStore((s) => s.targets);
  const setDay = useChatStore((s) => s.setDay);
  const today = useChatStore((s) => s.currentDay);
  const [picking, setPicking] = useState(false);
  const isToday = day === today;
  const goal = targets?.kcal ?? 0;
  const remaining = goal - totals.kcalIn + totals.kcalOut;
  const label = relativeDayLabel(day, today);

  const onPicked = (event: DateTimePickerEvent, date?: Date) => {
    setPicking(false);
    if (event.type === 'set' && date) void setDay(toDateKey(date));
  };

  return (
    <View
      style={[
        styles.header,
        { backgroundColor: colors.surface, borderBottomColor: colors.border },
      ]}>
      <View style={styles.dayRow}>
        <Pressable
          onPress={() => void setDay(addDays(day, -1))}
          accessibilityRole="button"
          accessibilityLabel="Previous day"
          hitSlop={12}
          style={styles.arrow}>
          <Ionicons name="chevron-back" size={24} color={colors.accent} />
        </Pressable>
        <Pressable
          onPress={() => setPicking(true)}
          accessibilityRole="button"
          accessibilityLabel={`Showing ${label}. Pick another day`}
          style={styles.dayLabel}>
          <View style={styles.dayTitle}>
            <AppText style={styles.bold}>{label}</AppText>
            <Ionicons name="calendar-outline" size={16} color={colors.textSecondary} />
          </View>
          {!isToday ? (
            <AppText variant="caption" tone="secondary">
              {fromDateKey(day).toLocaleDateString(undefined, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </AppText>
          ) : null}
        </Pressable>
        <Pressable
          onPress={() => void setDay(addDays(day, 1))}
          disabled={isToday}
          accessibilityRole="button"
          accessibilityLabel="Next day"
          accessibilityState={{ disabled: isToday }}
          hitSlop={12}
          style={styles.arrow}>
          <Ionicons
            name="chevron-forward"
            size={24}
            color={isToday ? colors.border : colors.accent}
          />
        </Pressable>
      </View>
      <View style={styles.totalsRow}>
        <AppText variant="caption" tone="secondary">
          {fmtKcal(totals.kcalIn)} eaten
          {totals.kcalOut > 0 ? ` · ${fmtKcal(totals.kcalOut)} burned` : ''}
        </AppText>
        {goal > 0 ? (
          <AppText
            variant="caption"
            style={[styles.bold, { color: remaining >= 0 ? colors.accent : colors.danger }]}>
            {remaining >= 0 ? `${fmtKcal(remaining)} left` : `${fmtKcal(-remaining)} over`}
          </AppText>
        ) : null}
        {!isToday ? (
          <Pressable
            onPress={() => void setDay(today)}
            accessibilityRole="button"
            accessibilityLabel="Back to today"
            hitSlop={8}>
            <AppText variant="caption" tone="accent" style={styles.bold}>
              Back to today
            </AppText>
          </Pressable>
        ) : null}
      </View>
      {picking ? (
        <DateTimePicker
          mode="date"
          value={fromDateKey(day)}
          maximumDate={fromDateKey(today)}
          onChange={onPicked}
        />
      ) : null}
    </View>
  );
}

export default function LogScreen() {
  const { colors } = useAppTheme();
  const loaded = useChatStore((s) => s.loaded);
  const messages = useChatStore((s) => s.messages);
  const thinkingFor = useChatStore((s) => s.thinkingFor);
  const send = useChatStore((s) => s.send);
  const load = useChatStore((s) => s.load);
  const syncToday = useChatStore((s) => s.syncToday);
  const day = useChatStore((s) => s.day);
  const currentDay = useChatStore((s) => s.currentDay);
  const isToday = day === currentDay;
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<ChatRow>>(null);

  useEffect(() => {
    if (!loaded) load().catch((err: unknown) => console.error('chat load failed', err));
  }, [loaded, load]);

  // After the day changes (or the "New day starts at" setting), move on from yesterday's chat.
  useFocusEffect(
    useCallback(() => {
      void syncToday();
    }, [syncToday]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void syncToday();
    });
    return () => sub.remove();
  }, [syncToday]);

  // Newest first for an inverted list (keeps the latest message pinned above the input).
  const rows = useMemo(() => buildChatRows(messages), [messages]);
  // The typing dots belong to the day whose message is being analysed.
  const thinkingHere = thinkingFor !== null && messages.some((m) => m.id === thinkingFor);

  const submit = (value = text) => {
    if (!value.trim()) return;
    setText('');
    void send(value);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      <DayHeader />
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        {loaded && messages.length === 0 ? (
          <View style={styles.empty}>
            <EmptyState
              icon="chatbubbles-outline"
              title={isToday ? 'Tell me what you ate' : 'Nothing logged on this day'}
              message={
                isToday
                  ? 'Type naturally — desi portions like katori, plate and roti are understood.'
                  : 'Anything you type here is logged to this day.'
              }
            />
            {isToday ? (
              <View style={styles.examples}>
                {EXAMPLES.map((e) => (
                  <Pressable
                    key={e}
                    onPress={() => submit(e)}
                    accessibilityRole="button"
                    accessibilityLabel={`Send example: ${e}`}
                    style={[
                      styles.chip,
                      { borderColor: colors.border, backgroundColor: colors.surface },
                    ]}>
                    <AppText variant="caption">{e}</AppText>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ) : (
          <FlatList
            ref={listRef}
            inverted
            data={rows}
            keyExtractor={(r) => r.key}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            ListHeaderComponent={thinkingHere ? <TypingIndicator /> : undefined}
            renderItem={({ item }) => <MessageItem m={item.m} />}
          />
        )}

        <View
          style={[
            styles.composer,
            { borderTopColor: colors.border, backgroundColor: colors.surface },
          ]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={
              isToday ? 'What did you eat or do?' : `Add to ${relativeDayLabel(day, currentDay)}…`
            }
            placeholderTextColor={colors.textSecondary}
            multiline
            maxLength={1000}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceAlt }]}
            accessibilityLabel="Message"
            accessibilityHint="Describe food, exercise, weight or water for the day shown above"
          />
          <Pressable
            onPress={() => submit()}
            disabled={!text.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={[
              styles.send,
              { backgroundColor: text.trim() ? colors.accent : colors.surfaceAlt },
            ]}>
            <Ionicons
              name="arrow-up"
              size={22}
              color={text.trim() ? colors.onAccent : colors.textSecondary}
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dayRow: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dayLabel: { flex: 1, alignItems: 'center', paddingVertical: spacing.xs },
  dayTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  totalsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingBottom: spacing.xs,
  },
  list: { padding: spacing.lg, gap: spacing.md },
  empty: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  examples: { gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignSelf: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 140,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSize.md,
  },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bold: { fontWeight: '600' },
});
