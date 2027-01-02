import { formatTimeLabel } from './post';
import type { DayPost } from '@/features/journal/use-day';
import type { CalendarEvent } from '@/lib/supabase';

export type TimelineItem =
  | { kind: 'post'; id: string; post: DayPost }
  | { kind: 'event'; id: string; time: string; title: string };

const ALL_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Interleave posts and calendar events by time. Posts keep the order they
 * have on the page (it is the order they were written in); each event goes
 * in front of the first post that is later than it. All-day events lead.
 */
export function buildTimeline(posts: DayPost[], events: CalendarEvent[]): TimelineItem[] {
  const waiting = events
    .map((event, index) => ({
      kind: 'event' as const,
      id: `event-${index}-${event.start}`,
      time: ALL_DAY.test(event.start) ? '終日' : formatTimeLabel(new Date(event.start)),
      title: event.summary.trim() || '(無題)',
      sortKey: ALL_DAY.test(event.start) ? '' : formatTimeLabel(new Date(event.start)),
    }))
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  const items: TimelineItem[] = [];
  const pushEventsUntil = (time: string | null) => {
    while (waiting.length > 0 && (time === null || waiting[0].sortKey <= time)) {
      const { sortKey: _, ...item } = waiting.shift()!;
      items.push(item);
    }
  };
  for (const post of posts) {
    // Posts added after the fact have no clock time to compare with.
    if (post.time.includes(':')) pushEventsUntil(post.time);
    else pushEventsUntil(null);
    items.push({ kind: 'post', id: post.id, post });
  }
  pushEventsUntil(null);
  return items;
}
