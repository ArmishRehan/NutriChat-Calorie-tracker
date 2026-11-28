import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useRef, useState } from 'react';
import {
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
import { UndoBar } from '@/components/UndoBar';
import { buildChatRows, visibleMessages, type ChatRow } from '@/features/chat/chatRows';
import { useChatStore } from '@/features/chat/chatStore';
import { MessageItem } from '@/features/chat/MessageItem';
import { TypingIndicator } from '@/features/chat/TypingIndicator';
import { DaySwitcher } from '@/features/day/DaySwitcher';
import { useDaySync } from '@/features/day/useDaySync';
import { fontSize, radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { relativeDayLabel } from '@/utils/date';
import { fmtKcal } from '@/utils/format';

const EXAMPLES = [
  '2 roti, 1 katori daal mash and salad for lunch',
  'half plate chicken biryani and raita',
  'walked 40 minutes briskly',
  'weight 72.4',
];

/** The shared day switcher plus that day's totals. */
function DayHeader() {
  const { colors } = useAppTheme();
  const totals = useChatStore((s) => s.totals);
  const targets = useChatStore((s) => s.targets);
  const goal = targets?.kcal ?? 0;
  const remaining = goal - totals.kcalIn + totals.kcalOut;
  return (
    <View
      style={[
        styles.header,
        { backgroundColor: colors.surface, borderBottomColor: colors.border },
      ]}>
      <DaySwitcher />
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
      </View>
    </View>
  );
}

export default function LogScreen() {
  const { colors } = useAppTheme();
  const loaded = useChatStore((s) => s.loaded);
  const messages = useChatStore((s) => s.messages);
  const thinkingFor = useChatStore((s) => s.thinkingFor);
  const send = useChatStore((s) => s.send);
  const lastRemoved = useChatStore((s) => s.lastRemoved);
  const undoRemove = useChatStore((s) => s.undoRemove);
  const clearLastRemoved = useChatStore((s) => s.clearLastRemoved);
  const day = useChatStore((s) => s.day);
  const currentDay = useChatStore((s) => s.currentDay);
  const isToday = day === currentDay;
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<ChatRow>>(null);

  useDaySync();

  // Newest first for an inverted list (keeps the latest message pinned above the input).
  // Discarded/deleted turns are hidden so the chat only shows what counts.
  const visible = useMemo(() => visibleMessages(messages), [messages]);
  const rows = useMemo(() => buildChatRows(visible), [visible]);
  // The typing dots belong to the day whose message is being analysed.
  const thinkingHere = thinkingFor !== null && visible.some((m) => m.id === thinkingFor);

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
        {loaded && visible.length === 0 ? (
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
        {lastRemoved ? (
          <UndoBar
            token={lastRemoved.id}
            message={lastRemoved.wasSaved ? 'Entry deleted' : 'Discarded'}
            onUndo={() => void undoRemove()}
            onDismiss={clearLastRemoved}
          />
        ) : null}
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
