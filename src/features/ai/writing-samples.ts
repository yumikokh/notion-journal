/**
 * What the same day reads like in each style. Written by hand, so the
 * settings can show it without asking an AI.
 */

import type { Length, Tone, WritingStyle } from './writing-style';

const SAMPLES: Record<Tone, Record<Length | 'usual', string>> = {
  plain: {
    short: '駅前のパン屋で、最後の1個のクリームパンを買えてうれしかった。',
    usual:
      '駅前のパン屋で、最後の1個のクリームパンを買えてうれしかった。雨だったので、家で本を読んだ。',
    long: '駅前のパン屋に寄ったら、クリームパンが最後の1個だった。買えてうれしかった。そのあと雨が降ってきたので、出かけるのをやめて家で本を読んだ。ミオから電話があり、来月会うことになった。久しぶりなので楽しみだ。',
  },
  polite: {
    short: '駅前のパン屋で、最後の1個のクリームパンを買えてうれしかったです。',
    usual:
      '駅前のパン屋で、最後の1個のクリームパンを買えてうれしかったです。雨だったので、家で本を読みました。',
    long: '駅前のパン屋に寄ったら、クリームパンが最後の1個でした。買えてうれしかったです。そのあと雨が降ってきたので、出かけるのをやめて家で本を読みました。ミオから電話があり、来月会うことになりました。久しぶりなので楽しみです。',
  },
  casual: {
    short: '駅前のパン屋で、最後の1個のクリームパン買えた。うれしい！',
    usual:
      '駅前のパン屋で、最後の1個のクリームパン買えてうれしかったな。雨だったから、家で本を読んでたよ。',
    long: '駅前のパン屋に寄ったら、クリームパンが最後の1個だったんだよね。買えてうれしかった！そのあと雨が降ってきたから、出かけるのはやめて家で本を読んでたよ。ミオから電話があって、来月会うことになった。久しぶりだから楽しみだな。',
  },
};

export function sampleDay({ tone, length }: WritingStyle): string {
  return SAMPLES[tone ?? 'plain'][length ?? 'usual'];
}
