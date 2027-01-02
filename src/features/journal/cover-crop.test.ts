import { describe, expect, it } from '@jest/globals';

import {
  beforeTurning,
  computeCropRect,
  coverBaseScale,
  placeBehindBox,
  turnedSize,
  withRoomForCalendar,
} from './cover-crop';

describe('coverBaseScale', () => {
  it('covers the frame with the smaller image dimension', () => {
    // 4000x3000 landscape into a 320x180 frame: width-limited side is
    // height (180/3000 = 0.06 > 320/4000 = 0.08? no — max wins).
    expect(coverBaseScale(4000, 3000, 320, 180)).toBeCloseTo(0.08);
    // Tall portrait: width must stretch to cover.
    expect(coverBaseScale(1000, 4000, 320, 180)).toBeCloseTo(0.32);
  });
});

describe('computeCropRect', () => {
  const frame = { frameWidth: 320, frameHeight: 180 };

  it('crops the full 16:9 band at zoom 1 with no offset', () => {
    const rect = computeCropRect({
      imageWidth: 3200,
      imageHeight: 1800,
      ...frame,
      zoomScale: 1,
      offsetX: 0,
      offsetY: 0,
    });
    expect(rect).toEqual({ originX: 0, originY: 0, width: 3200, height: 1800 });
  });

  it('offsets select the panned area (a 4:3 photo panned down)', () => {
    // 4000x3000 → base scale 0.1 (width fits 400pt? frame 320 → 0.08; height
    // 180/3000=0.06 → cover = 0.08). Displayed 320x240, offsetY up to 60.
    const rect = computeCropRect({
      imageWidth: 4000,
      imageHeight: 3000,
      ...frame,
      zoomScale: 1,
      offsetX: 0,
      offsetY: 60,
    });
    expect(rect.originY).toBe(750); // 60 / 0.08
    expect(rect.height).toBe(2250); // 180 / 0.08
    expect(rect.originY + rect.height).toBeLessThanOrEqual(3000);
  });

  it('zooming narrows the crop to the visible viewport', () => {
    const rect = computeCropRect({
      imageWidth: 3200,
      imageHeight: 1800,
      ...frame,
      zoomScale: 2,
      offsetX: 320,
      offsetY: 180,
    });
    // scale = 0.1 * 2 = 0.2 → viewport 1600x900 at (1600, 900)
    expect(rect).toEqual({ originX: 1600, originY: 900, width: 1600, height: 900 });
  });

  it('clamps rounding overflow at the image edges', () => {
    const rect = computeCropRect({
      imageWidth: 1013,
      imageHeight: 570,
      ...frame,
      zoomScale: 1,
      offsetX: 9999,
      offsetY: 9999,
    });
    expect(rect.originX + rect.width).toBeLessThanOrEqual(1013);
    expect(rect.originY + rect.height).toBeLessThanOrEqual(570);
    expect(rect.originX).toBeGreaterThanOrEqual(0);
    expect(rect.originY).toBeGreaterThanOrEqual(0);
  });
});

describe('withRoomForCalendar', () => {
  const middle = (rect: { originY: number; height: number }) => rect.originY + rect.height / 2;

  it('saves a whole portrait photo when its middle is chosen', () => {
    const band = { originX: 0, originY: 1152, width: 3024, height: 1728 };
    expect(withRoomForCalendar(band, 4032)).toEqual({ ...band, originY: 0, height: 4032 });
  });

  it('keeps the chosen band in the middle, where Notion shows it', () => {
    // Near the top: only as much below as there is above.
    const band = { originX: 0, originY: 200, width: 3200, height: 1800 };
    const saved = withRoomForCalendar(band, 4800);
    expect(saved).toEqual({ ...band, originY: 0, height: 2200 });
    expect(middle(saved)).toBe(middle(band));
  });

  it('gets no taller than a calendar cell', () => {
    const band = { originX: 0, originY: 2000, width: 1600, height: 900 };
    const saved = withRoomForCalendar(band, 5000);
    expect(saved.height).toBe(1600 * 1.4);
    expect(middle(saved)).toBe(middle(band));
  });

  it('leaves a band alone that has no room around it', () => {
    const atTheTop = { originX: 100, originY: 0, width: 1600, height: 900 };
    expect(withRoomForCalendar(atTheTop, 3000)).toEqual(atTheTop);
    const panorama = { originX: 900, originY: 0, width: 1600, height: 900 };
    expect(withRoomForCalendar(panorama, 900)).toEqual(panorama);
  });

  it('stays inside the photo when rounding', () => {
    const saved = withRoomForCalendar({ originX: 0, originY: 1, width: 1013, height: 569 }, 571);
    expect(saved.originY).toBeGreaterThanOrEqual(0);
    expect(saved.originY + saved.height).toBeLessThanOrEqual(571);
  });
});

describe('placeBehindBox', () => {
  it('centers the saved part in the box and fills it', () => {
    const place = placeBehindBox(
      { originX: 1000, originY: 0, width: 2000, height: 2000 },
      { width: 100, height: 140 },
    );
    // The height decides: 140 / 2000. The center (2000, 1000) lands on (50, 70).
    expect(place.scale).toBeCloseTo(0.07);
    expect(place.left).toBeCloseTo(50 - 140);
    expect(place.top).toBeCloseTo(0);
  });
});

describe('turning', () => {
  const photo = { width: 4000, height: 3000 };

  it('swaps the sides with every quarter turn', () => {
    expect(turnedSize(photo, 0)).toEqual(photo);
    expect(turnedSize(photo, 1)).toEqual({ width: 3000, height: 4000 });
    expect(turnedSize(photo, 2)).toEqual(photo);
  });

  it('finds the chosen part in the photo as it was taken', () => {
    // The top left corner of what the user sees, 300 wide and 100 high.
    const corner = { originX: 0, originY: 0, width: 300, height: 100 };
    expect(beforeTurning(corner, 0, photo)).toEqual(corner);
    // Turned left, the top left corner was the top right one.
    expect(beforeTurning(corner, 1, photo)).toEqual({
      originX: 3900,
      originY: 0,
      width: 100,
      height: 300,
    });
    expect(beforeTurning(corner, 2, photo)).toEqual({
      originX: 3700,
      originY: 2900,
      width: 300,
      height: 100,
    });
    expect(beforeTurning(corner, 3, photo)).toEqual({
      originX: 0,
      originY: 2700,
      width: 100,
      height: 300,
    });
  });

  it('keeps the whole photo whole', () => {
    for (const turns of [1, 2, 3]) {
      const whole = { originX: 0, originY: 0, ...turnedSize(photo, turns) };
      expect(beforeTurning(whole, turns, photo)).toEqual({ originX: 0, originY: 0, ...photo });
    }
  });
});
