import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  ScrollView,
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
import { favouriteNames, norm, useFavouritesStore } from '@/features/favourites/favouritesStore';
import {
  deletePhoto,
  pickMealPhoto,
  PhotoPermissionError,
  type PhotoSource,
} from '@/features/photo/photos';
import { useDaySync } from '@/features/day/useDaySync';
import { fontSize, radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { relativeDayLabel } from '@/utils/date';
import { fmtKcal } from '@/utils/format';

const MAX_CHIPS = 4;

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

/** Favourites and frequent foods as one-tap chips; each adds an editable card to the chat. */
function QuickChips() {
  const { colors } = useAppTheme();
  const favourites = useFavouritesStore((s) => s.favourites);
  const recents = useFavouritesStore((s) => s.recents);
  const load = useFavouritesStore((s) => s.load);
  const logQuick = useChatStore((s) => s.logQuick);

  useFocusEffect(
    useCallback(() => {
      load().catch((err: unknown) => console.warn('chips load failed', err));
    }, [load]),
  );

  const starred = favouriteNames(favourites);
  const chips = [
    ...favourites.slice(0, MAX_CHIPS).map((f) => ({
      key: `f-${f.id}`,
      label: f.name,
      star: true,
      onPress: () =>
        void logQuick(
          { name: f.name, mealType: f.mealType, items: f.items, favouriteId: f.id },
          { save: false },
        ),
    })),
    ...recents
      .filter((r) => !starred.has(norm(r.name)))
      .map((r) => ({
        key: `r-${norm(r.name)}`,
        label: r.name,
        star: false,
        onPress: () =>
          void logQuick({ name: r.name, mealType: r.mealType, items: [r] }, { save: false }),
      })),
  ].slice(0, MAX_CHIPS * 2);
  if (chips.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.chipRow}
      style={[styles.chipBar, { borderTopColor: colors.border, backgroundColor: colors.surface }]}>
      {chips.map((c) => (
        <Pressable
          key={c.key}
          onPress={c.onPress}
          accessibilityRole="button"
          accessibilityLabel={`Add ${c.label}`}
          style={[
            styles.quickChip,
            { borderColor: colors.border, backgroundColor: colors.surfaceAlt },
          ]}>
          {c.star ? <Ionicons name="star" size={12} color={colors.accent} /> : null}
          <AppText variant="caption" numberOfLines={1}>
            {c.label}
          </AppText>
        </Pressable>
      ))}
    </ScrollView>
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
  /** A photo chosen but not sent yet (shown above the input, can be removed). */
  const [photo, setPhoto] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const listRef = useRef<FlatList<ChatRow>>(null);

  useDaySync();

  // Newest first for an inverted list (keeps the latest message pinned above the input).
  // Discarded/deleted turns are hidden so the chat only shows what counts.
  const visible = useMemo(() => visibleMessages(messages), [messages]);
  const rows = useMemo(() => buildChatRows(visible), [visible]);
  // The typing dots belong to the day whose message is being analysed.
  const thinkingHere = thinkingFor !== null && visible.some((m) => m.id === thinkingFor);

  const canSend = !!text.trim() || !!photo;

  const submit = (value = text) => {
    if (!value.trim() && !photo) return;
    setText('');
    setPhoto(null);
    void send(value, photo);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const takeOrPick = async (source: PhotoSource) => {
    setPicking(true);
    try {
      const uri = await pickMealPhoto(source);
      if (uri) {
        deletePhoto(photo); // replacing an unsent photo
        setPhoto(uri);
      }
    } catch (err) {
      Alert.alert(
        'Could not add the photo',
        err instanceof PhotoPermissionError || err instanceof Error ? err.message : String(err),
      );
    } finally {
      setPicking(false);
    }
  };

  const addPhoto = () =>
    Alert.alert(
      'Add a photo of your meal',
      'The AI estimates what it sees. Add a note if you like.',
      [
        { text: 'Take photo', onPress: () => void takeOrPick('camera') },
        { text: 'Choose from gallery', onPress: () => void takeOrPick('library') },
        { text: 'Cancel', style: 'cancel' },
      ],
    );

  const removePhoto = () => {
    deletePhoto(photo);
    setPhoto(null);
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
                <Pressable
                  onPress={addPhoto}
                  accessibilityRole="button"
                  style={[
                    styles.chip,
                    styles.photoChip,
                    { borderColor: colors.accent, backgroundColor: colors.surface },
                  ]}>
                  <Ionicons name="camera-outline" size={16} color={colors.accent} />
                  <AppText variant="caption" tone="accent">
                    Snap a photo of your plate
                  </AppText>
                </Pressable>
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

        {!photo && !text ? <QuickChips /> : null}
        {photo ? (
          <View
            style={[
              styles.preview,
              { borderTopColor: colors.border, backgroundColor: colors.surface },
            ]}>
            <Image source={{ uri: photo }} style={styles.previewImg} contentFit="cover" />
            <AppText variant="caption" tone="secondary" style={styles.flex}>
              Add a note (e.g. “half plate, no raita”) or just send.
            </AppText>
            <Pressable
              onPress={removePhoto}
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
              hitSlop={12}>
              <Ionicons name="close-circle" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>
        ) : null}
        <View
          style={[
            styles.composer,
            { borderTopColor: colors.border, backgroundColor: colors.surface },
          ]}>
          <Pressable
            onPress={addPhoto}
            disabled={picking}
            accessibilityRole="button"
            accessibilityLabel="Add a photo of your meal"
            style={styles.camera}>
            {picking ? (
              <ActivityIndicator color={colors.accent} />
            ) : (
              <Ionicons name="camera-outline" size={26} color={colors.accent} />
            )}
          </Pressable>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={
              photo
                ? 'Optional note about the photo'
                : isToday
                  ? 'What did you eat or do?'
                  : `Add to ${relativeDayLabel(day, currentDay)}…`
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
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={[styles.send, { backgroundColor: canSend ? colors.accent : colors.surfaceAlt }]}>
            <Ionicons
              name="arrow-up"
              size={22}
              color={canSend ? colors.onAccent : colors.textSecondary}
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
  chipBar: { flexGrow: 0, borderTopWidth: StyleSheet.hairlineWidth },
  chipRow: { gap: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    maxWidth: 200,
  },
  camera: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  previewImg: { width: 56, height: 56, borderRadius: radius.md },
  photoChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex: { flex: 1 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bold: { fontWeight: '600' },
});
