import { CalendarDays } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FeelingEmoji } from '@/features/journal/components/feeling-emoji';
import type { DayPost } from '@/features/journal/use-day';
import { outbox } from '@/features/outbox/instance';
import type { PostOperation } from '@/features/outbox/outbox';
import { peekJournalHome } from '@/features/storage/home';
import { useTheme } from '@/hooks/use-theme';

import type { TimelineItem } from '../timeline';
import { PostEditor } from './post-editor';

/** Posts and calendar events of one day, oldest first. */
export function Timeline({ date, items }: { date: string; items: TimelineItem[] }) {
  const [editing, setEditing] = useState<DayPost | null>(null);
  return (
    <View>
      {items.map((item) =>
        item.kind === 'post' ? (
          <PostRow key={item.id} post={item.post} onEdit={() => setEditing(item.post)} />
        ) : (
          <EventRow key={item.id} time={item.time} title={item.title} />
        ),
      )}
      {editing && <PostEditor date={date} post={editing} onClose={() => setEditing(null)} />}
    </View>
  );
}

function askAboutUnsent(operation: PostOperation) {
  const onDevice = peekJournalHome() === 'device';
  Alert.alert(
    onDevice ? 'まだ日記に保存できていません' : 'まだNotionに届いていません',
    onDevice
      ? '書いた内容は残っています。もう一度お試しください。'
      : '端末には保存されています。電波が戻ると自動で送ります。',
    [
      { text: onDevice ? 'もう一度保存する' : 'いま送る', onPress: () => void outbox.flush({ retryAll: true }) },
      {
        text: 'この投稿を消す',
        style: 'destructive',
        onPress: () => void outbox.discard(operation.id),
      },
      { text: '閉じる', style: 'cancel' },
    ],
  );
}

function PostRow({ post, onEdit }: { post: DayPost; onEdit: () => void }) {
  const unsent = post.pending?.error ? post.pending : null;
  const editable = post.storedId !== undefined;
  return (
    <Pressable
      disabled={!unsent && !editable}
      onPress={() => (unsent ? askAboutUnsent(unsent) : onEdit())}
      accessibilityRole={unsent || editable ? 'button' : 'text'}
      accessibilityHint={
        unsent ? 'もう一度送る・消すを選べます' : editable ? '書き直す・消すを選べます' : undefined
      }
      style={styles.post}>
      <View style={styles.time}>
        <ThemedText
          style={[styles.timeText, unsent && styles.unsentText]}
          themeColor="textSecondary"
          numberOfLines={1}>
          {unsent ? '未送信' : post.time}
        </ThemedText>
      </View>
      <View style={styles.postBody}>
        {post.feeling && <FeelingEmoji feeling={post.feeling} lineHeight={24} />}
        {post.text !== '' && (
          <ThemedText
            selectable={!unsent && !editable}
            themeColor={unsent ? 'textSecondary' : 'text'}
            style={styles.postText}>
            {post.text}
          </ThemedText>
        )}
      </View>
    </Pressable>
  );
}

function EventRow({ time, title }: { time: string; title: string }) {
  const theme = useTheme();
  return (
    <View accessible accessibilityLabel={`予定 ${time} ${title}`} style={styles.event}>
      <View style={styles.time}>
        <ThemedText style={styles.timeText} themeColor="textSecondary" numberOfLines={1}>
          {time}
        </ThemedText>
      </View>
      <CalendarDays size={14} color={theme.textSecondary} strokeWidth={2} />
      <ThemedText type="small" themeColor="textSecondary" style={styles.eventTitle} numberOfLines={2}>
        {title}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  post: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 10,
  },
  postBody: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  postText: {
    flex: 1,
  },
  time: {
    width: 44,
    height: 20,
    justifyContent: 'center',
  },
  timeText: {
    fontSize: 13,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  unsentText: {
    fontWeight: '700',
  },
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  eventTitle: {
    flex: 1,
  },
});
