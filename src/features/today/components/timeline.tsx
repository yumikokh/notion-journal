import { CalendarDays } from 'lucide-react-native';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FeelingChip } from '@/features/journal/components/feeling-chip';
import type { DayPost } from '@/features/journal/use-day';
import { outbox } from '@/features/outbox/instance';
import type { PostOperation } from '@/features/outbox/outbox';
import { useTheme } from '@/hooks/use-theme';

import type { TimelineItem } from '../timeline';

/** Posts and calendar events of one day, oldest first. */
export function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <View>
      {items.map((item) =>
        item.kind === 'post' ? (
          <PostRow key={item.id} post={item.post} />
        ) : (
          <EventRow key={item.id} time={item.time} title={item.title} />
        ),
      )}
    </View>
  );
}

function askAboutUnsent(operation: PostOperation) {
  Alert.alert(
    'まだNotionに届いていません',
    '端末には保存されています。電波が戻ると自動で送ります。',
    [
      { text: 'いま送る', onPress: () => void outbox.flush({ retryAll: true }) },
      {
        text: 'この投稿を消す',
        style: 'destructive',
        onPress: () => void outbox.discard(operation.id),
      },
      { text: '閉じる', style: 'cancel' },
    ],
  );
}

function PostRow({ post }: { post: DayPost }) {
  const unsent = post.pending?.error ? post.pending : null;
  return (
    <Pressable
      disabled={!unsent}
      onPress={() => unsent && askAboutUnsent(unsent)}
      accessibilityRole={unsent ? 'button' : 'text'}
      accessibilityHint={unsent ? 'もう一度送る・消すを選べます' : undefined}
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
        {post.feeling && <FeelingChip feeling={post.feeling} />}
        {post.text !== '' && (
          <ThemedText selectable={!unsent} themeColor={unsent ? 'textSecondary' : 'text'}>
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
    gap: 4,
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
