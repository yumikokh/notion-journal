import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Modal, StyleSheet, TextInput, View } from 'react-native';

import { GlassIconButton } from '@/components/glass-icon-button';
import { PillButton } from '@/components/pill-button';
import { SheetKeyboardView } from '@/components/sheet-keyboard-view';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { FEELING_EMOJI } from '@/features/journal/feelings';
import type { DayPost } from '@/features/journal/use-day';
import { describeError } from '@/features/notion/describe-error';
import { reloadStoredDay } from '@/features/outbox/deliver';
import { openDeviceStore } from '@/features/storage/device-db';
import type { DeviceStore } from '@/features/storage/device-store';
import { useTheme } from '@/hooks/use-theme';

type Props = { date: string; post: DayPost; onClose: () => void };

/**
 * Correct or delete a post kept on this device. Posts in Notion are
 * corrected in Notion, so this never opens for them.
 */
export function PostEditor({ date, post, onClose }: Props) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [text, setText] = useState(post.text);
  const [busy, setBusy] = useState(false);

  const apply = async (change: (store: DeviceStore, id: string) => Promise<void>) => {
    if (!post.storedId) return;
    setBusy(true);
    try {
      const store = await openDeviceStore();
      await change(store, post.storedId);
      await reloadStoredDay(queryClient, store, date);
      onClose();
    } catch (error) {
      Alert.alert('保存できませんでした', describeError(error));
      setBusy(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert('この投稿を消しますか？', '消した投稿は元に戻せません。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '消す',
        style: 'destructive',
        onPress: () => void apply((store, id) => store.deletePost(date, id)),
      },
    ]);

  // A post needs something in it: a mood, or some text.
  const canSave = text !== post.text && (post.feeling !== null || text.trim() !== '');
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ThemedView style={styles.flex}>
        <SheetKeyboardView>
          <View style={styles.content}>
            <View style={styles.header}>
              <ThemedText type="smallBold" style={styles.flex}>
                {[post.time, post.feeling && FEELING_EMOJI[post.feeling]].filter(Boolean).join('  ')}
              </ThemedText>
              <GlassIconButton icon={X} label="閉じる" onPress={onClose} />
            </View>
            <TextInput
              autoFocus
              multiline
              textAlignVertical="top"
              value={text}
              onChangeText={setText}
              accessibilityLabel="投稿の本文"
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            />
            <View style={styles.actions}>
              <PillButton
                variant="secondary"
                destructive
                label="消す"
                disabled={busy}
                onPress={confirmDelete}
                style={styles.flex}
              />
              <PillButton
                label="保存"
                disabled={!canSave}
                busy={busy}
                onPress={() => void apply((store, id) => store.updatePost(id, text.trim()))}
                style={styles.flex}
              />
            </View>
          </View>
        </SheetKeyboardView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flexShrink: 1,
    minHeight: 120,
    padding: Spacing.three,
    paddingTop: Spacing.three,
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    fontSize: 16,
    lineHeight: 24,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
});
