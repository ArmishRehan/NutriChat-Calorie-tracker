import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import type { ChatMessage } from '@/db/chatRepo';
import { useChatStore } from '@/features/chat/chatStore';
import { MessageItem } from '@/features/chat/MessageItem';
import { TypingIndicator } from '@/features/chat/TypingIndicator';
import { fontSize, radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { fromDateKey, toDateKey } from '@/utils/date';
import { fmtKcal } from '@/utils/format';

type Row =
  { kind: 'day'; key: string; date: string } | { kind: 'msg'; key: string; m: ChatMessage };

function dayLabel(date: string): string {
  const today = toDateKey();
  if (date === today) return 'Today';
  const d = fromDateKey(date);
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (date === toDateKey(y)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

const EXAMPLES = [
  '2 roti, 1 katori daal mash and salad for lunch',
  'half plate chicken biryani and raita',
  'walked 40 minutes briskly',
  'weight 72.4',
];

function TodayBar() {
  const { colors } = useAppTheme();
  const today = useChatStore((s) => s.today);
  const targets = useChatStore((s) => s.targets);
  const goal = targets?.kcal ?? 0;
  const remaining = goal - today.kcalIn + today.kcalOut;
  return (
    <View
      style={[
        styles.todayBar,
        { backgroundColor: colors.surface, borderBottomColor: colors.border },
      ]}>
      <AppText variant="caption" tone="secondary">
        Today
      </AppText>
      <AppText style={styles.bold}>
        {fmtKcal(today.kcalIn)} eaten
        {today.kcalOut > 0 ? ` · ${fmtKcal(today.kcalOut)} burned` : ''}
      </AppText>
      {goal > 0 ? (
        <AppText style={[styles.bold, { color: remaining >= 0 ? colors.accent : colors.danger }]}>
          {remaining >= 0 ? `${fmtKcal(remaining)} left` : `${fmtKcal(-remaining)} over`}
        </AppText>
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
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<Row>>(null);

  useEffect(() => {
    if (!loaded) load().catch((err: unknown) => console.error('chat load failed', err));
  }, [loaded, load]);

  // Newest first for an inverted list (keeps the latest message pinned above the input).
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    let lastDate: string | null = null;
    for (const m of messages) {
      if (m.date !== lastDate) {
        out.push({ kind: 'day', key: `day-${m.date}-${m.id}`, date: m.date });
        lastDate = m.date;
      }
      out.push({ kind: 'msg', key: `m-${m.id}`, m });
    }
    return out.reverse();
  }, [messages]);

  const submit = (value = text) => {
    if (!value.trim()) return;
    setText('');
    void send(value);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      <TodayBar />
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        {loaded && messages.length === 0 ? (
          <View style={styles.empty}>
            <EmptyState
              icon="chatbubbles-outline"
              title="Tell me what you ate"
              message="Type naturally — desi portions like katori, plate and roti are understood."
            />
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
            ListHeaderComponent={thinkingFor !== null ? <TypingIndicator /> : undefined}
            renderItem={({ item }) =>
              item.kind === 'day' ? (
                <AppText variant="caption" tone="secondary" style={styles.day}>
                  {dayLabel(item.date)}
                </AppText>
              ) : (
                <MessageItem m={item.m} />
              )
            }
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
            placeholder="What did you eat or do?"
            placeholderTextColor={colors.textSecondary}
            multiline
            maxLength={1000}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceAlt }]}
            accessibilityLabel="Message"
            accessibilityHint="Describe food, exercise, weight or water"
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
  todayBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  list: { padding: spacing.lg, gap: spacing.md },
  day: { textAlign: 'center', marginVertical: spacing.sm },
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
