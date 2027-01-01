import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRootNavigationState, useRouter } from 'expo-router';
import { BlurView } from 'expo-blur';
import { LayoutList, Plus, RotateCw, SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Switch,
  TextInput,
  View,
  useColorScheme,
  type ViewToken,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChoiceChip } from '@/components/choice-chip';
import {
  GLASS_BUTTON_SIZE,
  GlassIconGroup,
  GlassTextButton,
} from '@/components/glass-icon-button';
import { GlassSheet } from '@/components/glass-sheet';
import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, Radius, Spacing } from '@/constants/theme';
import { buildMonthWeeks, type MonthCell } from '@/features/journal/build-month-grid';
import {
  DEFAULT_PREFS,
  MAX_MODES,
  activeViewMode,
  addMode,
  loadCalendarPrefs,
  removeMode,
  renameMode,
  saveCalendarPrefs,
  type CalendarPrefs,
  type CalendarViewMode,
} from '@/features/journal/calendar-prefs';
import { DayDrawer } from '@/features/journal/components/day-drawer';
import {
  MonthSection,
  monthSectionHeight,
} from '@/features/journal/components/month-section';
import {
  COVER_TOGGLE_ICON,
  DIARY_TOGGLE_ICON,
  habitIcon,
} from '@/features/journal/habit-icons';
import { useHabits } from '@/features/storage/use-journal-home';
import { useSoftFill, useTheme } from '@/hooks/use-theme';
import { useTodayKey } from '@/hooks/use-today-key';
import { parseDateKey } from '@/lib/date';
import { queryKeys } from '@/lib/query-keys';

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'];
/** Cell height relative to width — taller than square so photos read well. */
const CELL_HEIGHT_RATIO = 1.4;
/**
 * Vertical space the floating glass chrome (header bar + weekday strip)
 * occupies over the list. The list gets a spacer of this height so content
 * rests below the chrome, then slides beneath it while scrolling — which
 * is what makes the glass actually refract.
 */
const HEADER_BAR_HEIGHT = GLASS_BUTTON_SIZE;
const WEEKDAY_STRIP_HEIGHT = 22;
/** Chrome content below the top safe-area inset (the panel bleeds to y=0). */
const CHROME_CONTENT_HEIGHT =
  Spacing.one + HEADER_BAR_HEIGHT + Spacing.one + WEEKDAY_STRIP_HEIGHT + Spacing.two;
const FLOATING_CHROME_HEIGHT = CHROME_CONTENT_HEIGHT + Spacing.two;
/** How far the continuous calendar reaches (months before/after today). */
const MONTHS_BACK = 24;
const MONTHS_FORWARD = 1;

type MonthItem = {
  key: string; // YYYY-MM
  year: number;
  month: number; // 0-indexed
  weeks: MonthCell[][];
};

/**
 * Continuous vertically-scrolling calendar: months stack seamlessly in a
 * FlatList (oldest at the top, tomorrow's month at the bottom), opening on
 * the current month. Every month section fetches its own entries lazily as
 * it enters the render window, so scrolling through years stays cheap.
 */
export function CalendarScreen() {
  const theme = useTheme();
  const softFill = useSoftFill();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const queryClient = useQueryClient();
  const todayKey = useTodayKey();
  const habits = useHabits();

  const thisMonth = todayKey.slice(0, 7);
  const months = useMemo<MonthItem[]>(() => {
    const today = parseDateKey(`${thisMonth}-01`);
    const list: MonthItem[] = [];
    for (let offset = -MONTHS_BACK; offset <= MONTHS_FORWARD; offset++) {
      const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
      list.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        year: d.getFullYear(),
        month: d.getMonth(),
        weeks: buildMonthWeeks(d.getFullYear(), d.getMonth()),
      });
    }
    return list;
  }, [thisMonth]);
  const currentMonthIndex = MONTHS_BACK;

  // Cells are sized off the measured list width (screen minus our own
  // horizontal padding). Floor to avoid sub-pixel rounding pushing the
  // 7th column past the container on iOS.
  const [gridWidth, setGridWidth] = useState(0);
  const cellWidth = gridWidth > 0 ? Math.floor(gridWidth / 7) : 0;
  const cellHeight = Math.round(cellWidth * CELL_HEIGHT_RATIO);

  const [prefs, setPrefs] = useState<CalendarPrefs>(DEFAULT_PREFS);
  useEffect(() => {
    loadCalendarPrefs().then(setPrefs);
  }, []);

  // View-mode sheet visibility (switch + customize the display modes).
  const [modeSheetOpen, setModeSheetOpen] = useState(false);
  const viewMode = activeViewMode(prefs);

  const [drawerDate, setDrawerDate] = useState<string | null>(null);

  const insets = useSafeAreaInsets();

  // Header label follows the topmost visible month while scrolling.
  const [visibleIndex, setVisibleIndex] = useState(currentMonthIndex);
  const visibleMonth = months[visibleIndex] ?? months[currentMonthIndex];

  const listRef = useRef<FlatList<MonthItem>>(null);

  const openDay = useCallback((dateKey: string) => {
    setDrawerDate(dateKey);
  }, []);
  const closeDrawer = useCallback(() => setDrawerDate(null), []);

  const scrollToMonth = useCallback(
    (year: number, month: number, animated: boolean) => {
      const key = `${year}-${String(month + 1).padStart(2, '0')}`;
      const index = months.findIndex((m) => m.key === key);
      if (index >= 0) {
        listRef.current?.scrollToIndex({
          index,
          animated,
          viewOffset: FLOATING_CHROME_HEIGHT,
        });
      }
    },
    [months],
  );
  const scrollToToday = useCallback(() => {
    listRef.current?.scrollToIndex({
      index: currentMonthIndex,
      animated: true,
      viewOffset: FLOATING_CHROME_HEIGHT,
    });
  }, [currentMonthIndex]);

  // Jump to the current month once the list has laid out. `initialScrollIndex`
  // can't express the floating-chrome viewOffset, and the `contentOffset`
  // prop is unreliable under FlatList virtualization — an explicit one-shot
  // scroll on layout is.
  const didInitScroll = useRef(false);
  const initialScrollToToday = useCallback(() => {
    if (didInitScroll.current) return;
    didInitScroll.current = true;
    listRef.current?.scrollToIndex({
      index: currentMonthIndex,
      animated: false,
      viewOffset: FLOATING_CHROME_HEIGHT,
    });
  }, [currentMonthIndex]);

  // Deep link from a tapped reminder notification: `/calendar?date=YYYY-MM-DD`.
  // The URL is the external system here — when the param changes we mirror
  // it into local state (scroll position + drawer date) and then clear the
  // param so navigating back to the calendar tab doesn't re-trigger it.
  const params = useLocalSearchParams<{ date?: string | string[] }>();
  const router = useRouter();
  // A cold-start deep link delivers the param before the root navigator has
  // mounted; touching the router then throws. Wait for the nav-state key.
  const navReady = Boolean(useRootNavigationState()?.key);
  useEffect(() => {
    if (!navReady) return;
    const raw = Array.isArray(params.date) ? params.date[0] : params.date;
    if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return;
    const [yearStr, monthStr] = raw.split('-');
    scrollToMonth(Number(yearStr), Number(monthStr) - 1, false);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing URL param into local UI state on change is exactly the subscription pattern.
    setDrawerDate(raw);
    router.setParams({ date: undefined });
  }, [navReady, params.date, router, scrollToMonth]);

  const updatePrefs = useCallback((mutate: (prev: CalendarPrefs) => CalendarPrefs) => {
    setPrefs((prev) => {
      const next = mutate(prev);
      saveCalendarPrefs(next).catch(() => {});
      return next;
    });
  }, []);

  const setActiveMode = useCallback(
    (index: number) => updatePrefs((prev) => ({ ...prev, activeMode: index })),
    [updatePrefs],
  );
  /** Edit the currently-selected mode's contents (persisted immediately). */
  const updateActiveMode = useCallback(
    (mutate: (mode: CalendarViewMode) => CalendarViewMode) =>
      updatePrefs((prev) => ({
        ...prev,
        modes: prev.modes.map((m, i) => (i === prev.activeMode ? mutate(m) : m)),
      })),
    [updatePrefs],
  );
  const toggleHabitInMode = useCallback(
    (name: string) =>
      updateActiveMode((mode) => {
        // Tapping a single habit while "all" narrows the overlay to just it;
        // otherwise toggle it in the explicit list.
        if (mode.habits === 'all') return { ...mode, habits: [name] };
        return {
          ...mode,
          habits: mode.habits.includes(name)
            ? mode.habits.filter((k) => k !== name)
            : [...mode.habits, name],
        };
      }),
    [updateActiveMode],
  );

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      // Refetch every mounted month at once (each section owns its query).
      await queryClient.invalidateQueries({ queryKey: queryKeys.allMonths });
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  // Precomputed per-month heights let getItemLayout answer synchronously,
  // which the initial contentOffset (jump straight to the current month)
  // requires. Offsets include the chrome spacer (the list's header view
  // that keeps content below the floating glass header at rest).
  const itemLayouts = useMemo(() => {
    let offset = FLOATING_CHROME_HEIGHT;
    return months.map((m) => {
      const length = monthSectionHeight(m.weeks.length, cellHeight);
      const layout = { length, offset };
      offset += length;
      return layout;
    });
  }, [months, cellHeight]);
  const getItemLayout = useCallback(
    (_: ArrayLike<MonthItem> | null | undefined, index: number) => ({
      index,
      ...itemLayouts[index],
    }),
    [itemLayouts],
  );

  // FlatList requires the viewability pairs to keep the same identity across
  // renders — a lazy useState initializer gives us that without touching a
  // ref during render (setVisibleIndex is stable, so the closure stays valid).
  const [viewabilityConfigCallbackPairs] = useState(() => [
    {
      viewabilityConfig: { itemVisiblePercentThreshold: 25 },
      onViewableItemsChanged: ({ viewableItems }: { viewableItems: ViewToken[] }) => {
        const first = viewableItems.find((v) => v.isViewable && typeof v.index === 'number');
        if (first && first.index !== null) setVisibleIndex(first.index);
      },
    },
  ]);

  const renderMonth = useCallback(
    ({ item }: { item: MonthItem }) => (
      <MonthSection
        year={item.year}
        month={item.month}
        weeks={item.weeks}
        cellWidth={cellWidth}
        cellHeight={cellHeight}
        mode={viewMode}
        todayKey={todayKey}
        scheme={scheme}
        onDayPress={openDay}
      />
    ),
    [cellWidth, cellHeight, viewMode, todayKey, scheme, openDay],
  );

  return (
    <ThemedView style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View
          style={styles.listContainer}
          onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
          {cellWidth > 0 && (
            <FlatList
              ref={listRef}
              data={months}
              keyExtractor={(m) => m.key}
              renderItem={renderMonth}
              getItemLayout={getItemLayout}
              onLayout={initialScrollToToday}
              viewabilityConfigCallbackPairs={viewabilityConfigCallbackPairs}
              initialNumToRender={3}
              maxToRenderPerBatch={3}
              windowSize={7}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: BottomTabInset + Spacing.four }}
              ListHeaderComponent={
                // Rest position for content below the floating glass chrome;
                // scrolling slides months underneath it.
                <View style={{ height: FLOATING_CHROME_HEIGHT }} />
              }
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  progressViewOffset={FLOATING_CHROME_HEIGHT}
                  tintColor={theme.textSecondary}
                />
              }
            />
          )}
        </View>

        {/* Floating chrome: ONE frosted band bleeding edge-to-edge from the
            very top of the screen — a blur with a wash of the background
            color over it, and a gradient skirt below so its lower edge
            melts into the calendar instead of cutting it. */}
        <View style={[styles.chromePanel, { paddingTop: insets.top + Spacing.one }]}>
          <BlurView intensity={36} tint={scheme} style={StyleSheet.absoluteFill} />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: `${theme.background}B3` },
            ]}
          />
          <View style={styles.chromeHeaderRow}>
            <ThemedText type="subtitle">
              {visibleMonth.year}年{visibleMonth.month + 1}月
            </ThemedText>
            <View style={styles.headerActions}>
              {visibleIndex !== currentMonthIndex && (
                <GlassTextButton
                  label="今日"
                  accessibilityLabel="今日へ移動"
                  onPress={scrollToToday}
                />
              )}
              <GlassIconGroup
                actions={[
                  {
                    icon: LayoutList,
                    label: '日記の一覧',
                    onPress: () => router.push('/journal-list'),
                  },
                  {
                    icon: SlidersHorizontal,
                    label: '表示モードを切り替え',
                    onPress: () => setModeSheetOpen(true),
                  },
                  {
                    icon: RotateCw,
                    label: '最新のデータに更新',
                    onPress: onRefresh,
                    busy: refreshing,
                  },
                ]}
              />
            </View>
          </View>
          <View style={styles.chromeWeekdayRow}>
            {WEEKDAY_LABELS.map((label, i) => (
              <ThemedText
                key={label}
                type="small"
                themeColor="textSecondary"
                style={[
                  styles.weekdayLabel,
                  i === 0 && { color: theme.holiday },
                  i === 6 && { color: theme.saturday },
                ]}>
                {label}
              </ThemedText>
            ))}
          </View>
        </View>

      </SafeAreaView>

      {/* View-mode sheet: switching a mode applies immediately, so the
          calendar behind the sheet live-previews the change. */}
      <GlassSheet
        visible={modeSheetOpen}
        title="カレンダーの表示モード"
        onClose={() => setModeSheetOpen(false)}
        contentStyle={styles.sheet}>
        <View accessibilityRole="radiogroup" style={styles.chipRow}>
          {prefs.modes.map((m, i) => (
            <ChoiceChip
              key={i}
              label={m.label}
              selected={i === prefs.activeMode}
              onPress={() => setActiveMode(i)}
            />
          ))}
          {prefs.modes.length < MAX_MODES && (
            <PillButton
              size="small"
              variant="plain"
              icon={Plus}
              label="追加"
              accessibilityLabel="表示モードを追加"
              onPress={() => updatePrefs(addMode)}
            />
          )}
        </View>

        <View style={styles.settingRow}>
          <ThemedText>モード名</ThemedText>
          <TextInput
            value={viewMode.label}
            onChangeText={(text) => updatePrefs((prev) => renameMode(prev, prev.activeMode, text))}
            placeholder="モード名"
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel="モード名"
            style={[
              styles.modeNameInput,
              { color: theme.text, backgroundColor: softFill },
            ]}
          />
        </View>

        <ThemedText type="small" themeColor="textSecondary">
          このモードで表示するもの
        </ThemedText>

        <View style={styles.settingRow}>
          <View style={styles.settingLabel}>
            <COVER_TOGGLE_ICON size={16} color={theme.textSecondary} strokeWidth={1.8} />
            <ThemedText>写真</ThemedText>
          </View>
          <Switch
            style={styles.switch}
            value={viewMode.showCover}
            onValueChange={(v) => updateActiveMode((m) => ({ ...m, showCover: v }))}
          />
        </View>
        <View style={styles.settingRow}>
          <View style={styles.settingLabel}>
            <DIARY_TOGGLE_ICON size={16} color={theme.textSecondary} strokeWidth={1.8} />
            <ThemedText>日記テキスト</ThemedText>
          </View>
          <Switch
            style={styles.switch}
            value={viewMode.showDiary}
            onValueChange={(v) => updateActiveMode((m) => ({ ...m, showDiary: v }))}
          />
        </View>
        <View style={styles.settingRow}>
          <ThemedText>気分</ThemedText>
          <Switch
            style={styles.switch}
            value={viewMode.showMark}
            onValueChange={(v) => updateActiveMode((m) => ({ ...m, showMark: v }))}
          />
        </View>

        {habits.length > 0 && (
          <>
            <ThemedText>習慣</ThemedText>
            <View style={styles.chipRow}>
              <ChoiceChip
                role="switch"
                label="すべて"
                selected={viewMode.habits === 'all'}
                onPress={() =>
                  updateActiveMode((m) => ({ ...m, habits: m.habits === 'all' ? [] : 'all' }))
                }
              />
              {habits.map(({ key, name }) => (
                <ChoiceChip
                  key={key}
                  role="switch"
                  icon={habitIcon(name)}
                  label={name}
                  accessibilityLabel={`${name} をカレンダーに表示`}
                  selected={viewMode.habits === 'all' || viewMode.habits.includes(key)}
                  onPress={() => toggleHabitInMode(key)}
                />
              ))}
            </View>
          </>
        )}

        {prefs.modes.length > 1 && (
          <PillButton
            size="small"
            variant="plain"
            destructive
            label="このモードを削除"
            onPress={() => updatePrefs((prev) => removeMode(prev, prev.activeMode))}
          />
        )}
      </GlassSheet>

      <DayDrawer date={drawerDate} onClose={closeDrawer} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  // React Native pins switches to the top of their row.
  switch: {
    alignSelf: 'center',
  },
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    // Slimmer than ScreenContainer's default so calendar cells get the width.
    paddingHorizontal: Spacing.two,
  },
  chromePanel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
    gap: Spacing.one,
  },
  chromeHeaderRow: {
    height: HEADER_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chromeWeekdayRow: {
    // Bleed back out so the labels line up with the calendar columns below
    // (grid sits at Spacing.two from the screen edge; panel pads three).
    marginHorizontal: -(Spacing.three - Spacing.two),
    height: WEEKDAY_STRIP_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  statusText: {
    textAlign: 'center',
    paddingVertical: Spacing.two,
  },
  sheet: {
    paddingHorizontal: Spacing.four,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  modeNameInput: {
    minWidth: 160,
    paddingHorizontal: Spacing.three,
    minHeight: 40,
    borderRadius: Radius.field,
    borderCurve: 'continuous',
    fontSize: 16,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    fontWeight: '600',
  },
  listContainer: {
    flex: 1,
  },
});
