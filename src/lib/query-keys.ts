/** Every query key in one place, so writers and readers can't drift apart. */
export const queryKeys = {
  day: (date: string) => ['journal', 'day', date] as const,
  month: (yearMonth: string) => ['journal', 'month', yearMonth] as const,
  allMonths: ['journal', 'month'] as const,
  range: ['journal', 'range'] as const,
  /** `scope` is the day or week the tasks are asked about for. */
  doneTasks: (scope: string, taskIds: string[]) => ['journal', 'tasks', scope, taskIds] as const,
  bodies: (weekStart: string, pageIds: string[]) =>
    ['journal', 'bodies', weekStart, pageIds] as const,
  allBodies: ['journal', 'bodies'] as const,
  deviceHabits: ['journal', 'device-habits'] as const,
  reflection: (weekStart: string) => ['reflection', 'week', weekStart] as const,
  /** Not kept between launches: these two are on the device already. */
  weekDigest: (weekStart: string) => ['digest', weekStart] as const,
  reflectionDraft: (weekStart: string) => ['reflection-draft', weekStart] as const,
  /** Not kept between launches: the texts have a database of their own. */
  search: ['search'] as const,
  searchTexts: (home: string) => ['search', 'texts', home] as const,
  searchRefresh: (home: string) => ['search', 'refresh', home] as const,
  searchFound: (home: string, words: string[]) => ['search', 'found', home, words] as const,
  /** Not kept between launches: the photos themselves stay in the library. */
  dayPhotos: (date: string) => ['photos', 'day', date] as const,
  dataSources: ['notion', 'data-sources'] as const,
  sharedPages: ['notion', 'shared-pages'] as const,
};
