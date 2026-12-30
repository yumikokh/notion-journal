import type { ReflectionFieldKey } from './weekly-reflection';

/** Label color of each reflection field; white text sits on all of them. */
export const REFLECTION_FIELD_COLORS: Record<ReflectionFieldKey, string> = {
  good: '#22A06B',
  problem: '#D05545',
  tryNext: '#3C87F7',
  nextGoal: '#8A6DD6',
};
