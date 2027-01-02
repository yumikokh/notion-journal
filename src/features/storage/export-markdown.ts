import { postsToText } from '@/features/today/post';
import {
  REFLECTION_FIELD_KEYS,
  REFLECTION_FIELD_LABELS,
} from '@/features/reflect/weekly-reflection';

import type { DeviceStore } from './device-store';
import { readDeviceJournal } from './move-to-notion';

/** The whole on-device journal as one readable Markdown text (photos not included). */
export async function journalToMarkdown(device: DeviceStore): Promise<string> {
  const { days, reflections } = await readDeviceJournal(device);
  const parts = ['# Nikki', '## 日記'];
  for (const day of days) {
    parts.push(`### ${[day.date, day.feeling].filter(Boolean).join(' ')}`);
    if (day.diary.trim() !== '') parts.push(day.diary.trim());
    const habits = Object.keys(day.habits).filter((key) => day.habits[key]);
    if (habits.length > 0) parts.push(`習慣: ${habits.join('、')}`);
    const posts = await device.readPosts(day.date);
    if (posts.length > 0) {
      parts.push(posts.map((post) => `- ${postsToText([post]).replace(/\n/g, '\n  ')}`).join('\n'));
    }
  }
  if (reflections.length > 0) parts.push('## ふりかえり');
  for (const reflection of reflections) {
    parts.push(`### ${reflection.weekStart} 〜 ${reflection.weekEnd}`);
    if (reflection.bodyMarkdown.trim() !== '') parts.push(reflection.bodyMarkdown.trim());
    for (const key of REFLECTION_FIELD_KEYS) {
      if (reflection[key].trim() === '') continue;
      parts.push(`**${REFLECTION_FIELD_LABELS[key]}**\n\n${reflection[key].trim()}`);
    }
  }
  return `${parts.join('\n\n')}\n`;
}
