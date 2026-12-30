/**
 * A local stand-in for Notion, to run the app without an account.
 *
 *   npm run mock:notion
 *   EXPO_PUBLIC_NOTION_API_BASE=http://localhost:4010/v1 npx expo start
 *
 * Connect with the token `secret-ok`. Data lives in memory only.
 * POST /__mock/offline and /__mock/online take the "connection" down and up;
 * GET /__mock/state shows what has been written.
 */

import { createServer } from 'node:http';

import { FakeNotion } from '../src/testing/fake-notion.ts';

const PORT = Number(process.env.MOCK_NOTION_PORT ?? 4010);
const notion = new FakeNotion();
let offline = false;

const text = (content) => ({ rich_text: [{ text: { content } }] });
const day = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const tasks = notion.addSource('Tasks', {
  Task: { type: 'title' },
  Status: {
    type: 'status',
    status: {
      options: ['Ready', 'In Progress', 'Done', 'Stale'].map((name) => ({ id: name, name })),
      groups: [
        { name: 'To-do', option_ids: ['Ready'] },
        { name: 'In progress', option_ids: ['In Progress'] },
        { name: 'Complete', option_ids: ['Done', 'Stale'] },
      ],
    },
  },
});
const moods = [
  ['(^^)', 'pink'],
  ['(˙-˙)', 'yellow'],
  ['(- -)', 'gray'],
  ['(TT)', 'blue'],
  ['(`A´)', 'brown'],
].map(([name, color]) => ({ name, color }));
const dailySchema = {
  Title: { type: 'title' },
  Date: { type: 'date' },
  Feeling: { type: 'select', select: { options: moods } },
  Diary: { type: 'rich_text' },
  Output: { type: 'checkbox' },
  Book: { type: 'checkbox' },
  English: { type: 'checkbox' },
  Exercise: { type: 'checkbox' },
  Tasks: { type: 'relation', relation: { data_source_id: tasks } },
};
const daily = notion.addSource('2026/Daily', dailySchema);
notion.addSource('Reflection', {
  Name: { type: 'title' },
  Date: { type: 'date' },
  Type: { type: 'select', select: { options: [{ name: 'Weekly' }, { name: 'Monthly' }] } },
  よかったこと: { type: 'rich_text' },
  よくなかったこと: { type: 'rich_text' },
  トライできること: { type: 'rich_text' },
  次の具体目標: { type: 'rich_text' },
});
notion.addPage(null, {}, { title: 'くらし' });

const task = (title, status) =>
  notion.addPage(tasks, { Status: { status: { name: status } } }, { title });
const done = [task('カレンダーの余白を直す', 'Done'), task('請求書を送る', 'Done')];
const open = task('撮影の下見', 'In Progress');

for (let offset = -20; offset <= 0; offset++) {
  if (offset % 6 === -5) continue; // a few days without an entry
  const mood = moods[Math.abs(offset * 7) % moods.length];
  const isToday = offset === 0;
  notion.addPage(
    daily,
    {
      Date: { date: { start: day(offset) } },
      Feeling: { select: mood },
      Diary: isToday ? text('') : text('朝はゆっくり。午後に作業が進んで、夜は散歩した。'),
      Output: { checkbox: offset % 2 === 0 },
      Exercise: { checkbox: offset % 3 === 0 },
      Tasks: { relation: offset > -3 ? [...done, open].map((id) => ({ id })) : [] },
    },
    {
      title: day(offset),
      body: isToday
        ? ['**00:12** (- -) まだ起きてる']
        : [
            '**09:40** (˙-˙) コーヒー飲んだ',
            '**15:20** (^^) いいところまで進んだ<br />このまま続けたい',
            '',
            '## メモ',
            'Notionに直接書いた自由な文章。',
          ],
    },
  );
}

createServer((req, res) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const path = (req.url ?? '/').replace(/^\/v1/, '');
    const send = (status, json) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(json));
    };
    if (path === '/__mock/offline' || path === '/__mock/online') {
      offline = path.endsWith('offline');
      return send(200, { offline });
    }
    if (path === '/__mock/state') {
      return send(200, { pages: [...notion.pages.values()], writes: notion.writes() });
    }
    if (offline) return req.socket.destroy();
    const isJson = req.headers['content-type']?.includes('application/json');
    const reply = notion.handle({
      method: req.method ?? 'GET',
      path,
      body: isJson ? JSON.parse(Buffer.concat(chunks).toString() || '{}') : null,
      token: (req.headers.authorization ?? '').replace('Bearer ', ''),
    });
    console.log(`${req.method} ${path} → ${reply.status}`);
    send(reply.status, reply.json);
  });
}).listen(PORT, () => console.log(`mock Notion on http://localhost:${PORT}/v1 (token: secret-ok)`));
