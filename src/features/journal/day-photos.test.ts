import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { findDayPhotos } from './day-photos';

type Photo = { id: string; time: number; width: number | null; subtypes: string[] };
let mockLibrary: Photo[] = [];

/** Filters like the real one: by milliseconds since 1970. */
jest.mock('expo-media-library', () => {
  class Query {
    private from = -Infinity;
    private to = Infinity;
    eq = () => this;
    gte = (_: string, time: number) => ((this.from = time), this);
    lt = (_: string, time: number) => ((this.to = time), this);
    orderBy = () => this;
    limit = () => this;
    exeForMetadata = async () =>
      mockLibrary
        .filter(({ time }) => time >= this.from && time < this.to)
        .map(({ id, width }) => ({ id, width, height: 3000 }));
  }
  class Asset {
    private photo: Photo | undefined;
    constructor(id: string) {
      this.photo = mockLibrary.find((photo) => photo.id === id);
    }
    getMediaSubtypes = async () => this.photo?.subtypes;
  }
  return {
    Query,
    Asset,
    AssetField: { MEDIA_TYPE: 'mediaType', CREATION_TIME: 'creationTime' },
    MediaType: { IMAGE: 'image' },
    MediaSubtype: { SCREENSHOT: 'screenshot' },
  };
});

const photo = (id: string, time: Date, more: Partial<Photo> = {}): Photo => ({
  id: `ph://${id}`,
  time: time.getTime(),
  width: 4000,
  subtypes: [],
  ...more,
});

beforeEach(() => {
  mockLibrary = [
    photo('night before', new Date(2026, 4, 6, 23, 59, 59)),
    photo('midnight', new Date(2026, 4, 7, 0, 0, 0)),
    photo('screenshot', new Date(2026, 4, 7, 9), { subtypes: ['screenshot'] }),
    photo('live', new Date(2026, 4, 7, 12), { subtypes: ['livePhoto', 'hdr'] }),
    photo('broken', new Date(2026, 4, 7, 13), { width: null }),
    photo('last', new Date(2026, 4, 7, 23, 59, 59)),
    photo('next day', new Date(2026, 4, 8, 0, 0, 0)),
  ];
});

describe('findDayPhotos', () => {
  it('finds what was taken on the day, by the clock of the phone', async () => {
    const found = await findDayPhotos('2026-05-07');
    expect(found.map(({ uri }) => uri)).toEqual(['ph://midnight', 'ph://live', 'ph://last']);
    expect(found[0]).toEqual({ uri: 'ph://midnight', width: 4000, height: 3000 });
  });

  it('finds nothing on a day without photos', async () => {
    expect(await findDayPhotos('2026-05-20')).toEqual([]);
  });
});
