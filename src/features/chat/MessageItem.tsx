import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BAD_KEY_TEXT, NO_KEY_TEXT } from '@/ai/errors';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import type { ChatMessage } from '@/db/chatRepo';
import { useChatStore } from '@/features/chat/chatStore';
import { NO_KEY_ERROR } from '@/features/chat/queuePolicy';
import { toFavouriteItem } from '@/db/favouritesRepo';
import { openFavouriteEditor } from '@/features/favourites/favouritesStore';
import { LogCard } from '@/features/log/LogCard';
import { radius, spacing } from '@/theme/colors';
import { useAppTheme } from '@/theme/useAppTheme';
import { plainDashes } from '@/utils/format';

function UserStatus({ m }: { m: ChatMessage }) {
  const { colors } = useAppTheme();
  const retry = useChatStore((s) => s.retry);
  const addManualCard = useChatStore((s) => s.addManualCard);
  const removeMessage = useChatStore((s) => s.removeMessage);
  const thinking = useChatStore((s) => s.thinkingFor === m.id);

  if (m.status === 'sent' || thinking) return null;

  if (m.status === 'pending' && m.error === NO_KEY_ERROR) {
    // Waiting for a key: calm card, sent automatically once the AI is connected.
    return (
      <View
        style={[styles.noKey, { backgroundColor: colors.surface }]}
        accessibilityLiveRegion="polite">
        <View style={styles.noKeyTop}>
          <AppText variant="caption" tone="secondary" style={styles.shrink}>
            {NO_KEY_TEXT}
          </AppText>
          <Pressable
            onPress={() => void removeMessage(m.id)}
            accessibilityRole="button"
            accessibilityLabel="Remove this message"
            hitSlop={8}>
            <Ionicons name="close" size={16} color={colors.textSecondary} />
          </Pressable>
        </View>
        <View style={styles.noKeyActions}>
          <View style={styles.flex}>
            <Button
              label="Enter manually"
              variant="secondary"
              size="small"
              onPress={() => void addManualCard(m.id)}
            />
          </View>
          <View style={styles.flex}>
            <Button label="Connect AI" size="small" onPress={() => router.push('/connect-ai')} />
          </View>
        </View>
      </View>
    );
  }

  if (m.status === 'pending') {
    if (!m.error) return null;
    return (
      <View style={styles.status} accessibilityLiveRegion="polite">
        <Ionicons name="cloud-offline-outline" size={14} color={colors.textSecondary} />
        <AppText variant="caption" tone="secondary" style={styles.shrink}>
          Pending · {m.error}
        </AppText>
        <Pressable onPress={() => void removeMessage(m.id)} accessibilityRole="button" hitSlop={8}>
          <AppText variant="caption" tone="accent" style={styles.bold}>
            Remove
          </AppText>
        </Pressable>
      </View>
    );
  }

  // failed
  const malformed = m.error?.startsWith('malformed:');
  const text = malformed ? m.error!.slice('malformed:'.length) : (m.error ?? 'Failed');
  // Older messages may still carry the previous, technical wording.
  const keyProblem = text === BAD_KEY_TEXT || /API key/i.test(text);
  return (
    <View style={styles.failedBox} accessibilityRole="alert">
      {keyProblem ? (
        <Pressable
          onPress={() => router.navigate({ pathname: '/settings', params: { focus: 'ai' } })}
          accessibilityRole="button"
          hitSlop={8}>
          <AppText variant="caption" tone="danger" style={styles.underline}>
            {BAD_KEY_TEXT}
          </AppText>
        </Pressable>
      ) : (
        <AppText variant="caption" tone="danger">
          {text}
        </AppText>
      )}
      <View style={styles.statusActions}>
        <Pressable onPress={() => void retry(m.id)} accessibilityRole="button" hitSlop={8}>
          <AppText variant="caption" tone="accent" style={styles.bold}>
            Retry
          </AppText>
        </Pressable>
        <Pressable onPress={() => void addManualCard(m.id)} accessibilityRole="button" hitSlop={8}>
          <AppText variant="caption" tone="accent" style={styles.bold}>
            Enter manually
          </AppText>
        </Pressable>
        <Pressable onPress={() => void removeMessage(m.id)} accessibilityRole="button" hitSlop={8}>
          <AppText variant="caption" tone="accent" style={styles.bold}>
            Remove
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

function MessageItemInner({ m }: { m: ChatMessage }) {
  const { colors } = useAppTheme();
  const updateCard = useChatStore((s) => s.updateCard);
  const saveCard = useChatStore((s) => s.saveCard);
  const discardCard = useChatStore((s) => s.discardCard);
  const unsaveCard = useChatStore((s) => s.unsaveCard);
  const deleteSavedCard = useChatStore((s) => s.deleteSavedCard);

  if (m.role === 'user') {
    return (
      <View style={styles.userWrap}>
        <View style={[styles.bubble, styles.userBubble, { backgroundColor: colors.accentSoft }]}>
          {m.photoUri ? (
            <Image
              source={{ uri: m.photoUri }}
              style={styles.photo}
              contentFit="cover"
              accessibilityLabel="Photo of the meal"
            />
          ) : null}
          {m.text ? <AppText>{m.text}</AppText> : null}
        </View>
        <UserStatus m={m} />
      </View>
    );
  }

  // When the reply carries a card, the card is the answer: skip the AI's "Logged a …" summary
  // and only keep a follow-up question if it asked one. Plain answers still show their text.
  const hasCard = !!(m.payload && m.cardState);
  const bubbleText = hasCard ? (m.payload?.ai.clarifying_question ?? null) : m.text;

  return (
    <View style={styles.assistantWrap}>
      {bubbleText ? (
        <View
          style={[
            styles.bubble,
            { backgroundColor: colors.surface, borderColor: colors.border },
            styles.assistantBubble,
          ]}>
          <AppText>{plainDashes(bubbleText)}</AppText>
        </View>
      ) : null}
      {m.payload && m.cardState ? (
        <LogCard
          card={m.payload.card}
          state={m.cardState}
          onChange={(card) => updateCard(m.id, card)}
          onSave={() => saveCard(m.id)}
          onDiscard={() => void discardCard(m.id)}
          onEditSaved={() => void unsaveCard(m.id)}
          onDeleteSaved={() => void deleteSavedCard(m.id)}
          onFavourite={() => {
            const c = m.payload?.card;
            if (!c) return;
            openFavouriteEditor(
              {
                name: c.foods.length === 1 ? (c.foods[0]?.name ?? '') : '',
                mealType: c.mealType,
                items: c.foods.map(toFavouriteItem),
              },
              router.push,
            );
          }}
        />
      ) : null}
      {m.payload &&
      m.payload.usedModel !== 'manual' &&
      m.payload.usedModel !== 'favourite' &&
      m.cardState === 'draft' ? (
        <AppText variant="caption" tone="secondary">
          Estimated by {m.payload.usedModel}
          {m.payload.latencyMs ? ` in ${(m.payload.latencyMs / 1000).toFixed(1)} s` : ''} · tap an
          item to edit
        </AppText>
      ) : null}
    </View>
  );
}

export const MessageItem = memo(MessageItemInner);

const styles = StyleSheet.create({
  userWrap: { alignItems: 'flex-end', gap: spacing.xs },
  assistantWrap: { alignItems: 'stretch', gap: spacing.sm },
  bubble: {
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    maxWidth: '85%',
  },
  userBubble: { borderBottomRightRadius: radius.sm, gap: spacing.sm },
  photo: { width: 220, height: 165, borderRadius: radius.md },
  assistantBubble: {
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: radius.sm,
  },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  failedBox: { alignItems: 'flex-end', gap: spacing.xs, maxWidth: '85%' },
  statusActions: { flexDirection: 'row', gap: spacing.lg },
  bold: { fontWeight: '600' },
  shrink: { flexShrink: 1 },
  flex: { flex: 1 },
  underline: { textDecorationLine: 'underline' },
  noKey: {
    alignSelf: 'stretch',
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  noKeyTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  noKeyActions: { flexDirection: 'row', gap: spacing.sm },
});
