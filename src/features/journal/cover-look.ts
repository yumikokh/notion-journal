import { PLAIN_LOOK, type PhotoLook } from '@/lib/photo-look';

/** The ready-made looks for a cover, as the user picks them. */
export const COVER_FILTERS = [
  { key: 'plain', label: 'そのまま', look: {} },
  {
    key: 'soft',
    label: 'ふんわり',
    look: { light: 0.35, contrast: 0.96, saturation: 0.92, fade: 0.05 },
  },
  { key: 'vivid', label: 'あざやか', look: { light: 0.05, contrast: 1.08, saturation: 1.3 } },
  { key: 'warm', label: 'あたたか', look: { light: 0.08, saturation: 1.05, warmth: 0.05 } },
  { key: 'mono', label: '白黒', look: { contrast: 1.06, saturation: 0 } },
] as const satisfies readonly { key: string; label: string; look: Partial<PhotoLook> }[];

export type CoverFilterKey = (typeof COVER_FILTERS)[number]['key'];

/** How far the slider goes, to both sides of the photo as it is. */
export const MAX_LIGHT = 0.8;
/** The middle of the slider is hard to hit, and means "as it is". */
const MIDDLE = 0.04;

/** `light` is what the slider says; it comes on top of the filter's own. */
export function coverLook(filter: CoverFilterKey, light: number): PhotoLook {
  const { look } = COVER_FILTERS.find(({ key }) => key === filter) ?? COVER_FILTERS[0];
  const base: PhotoLook = { ...PLAIN_LOOK, ...look };
  return { ...base, light: base.light + (Math.abs(light) < MIDDLE ? 0 : light) };
}
