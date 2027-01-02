import { expect, it } from '@jest/globals';

import { parseDraft } from './use-reflection-draft';
import { EMPTY_FIELDS } from './weekly-reflection';

it('reads what was typed and never saved, whatever state it is in', () => {
  expect(parseDraft('{"fields":{"good":"歩いた"},"summary":"s"}')).toEqual({
    ...EMPTY_FIELDS,
    good: '歩いた',
  });
  expect(parseDraft('{"fields":{"good":1,"other":"x"}}')).toEqual(EMPTY_FIELDS);
  expect(parseDraft('{broken')).toEqual(EMPTY_FIELDS);
  expect(parseDraft(null)).toEqual(EMPTY_FIELDS);
});
