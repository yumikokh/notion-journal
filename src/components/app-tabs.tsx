import { NativeTabs } from 'expo-router/unstable-native-tabs';
import type { SFSymbol } from 'expo-symbols';

import { useJournalFeatures } from '@/features/storage/use-journal-home';
import { useTheme } from '@/hooks/use-theme';
import { useTodayKey } from '@/hooks/use-today-key';

/**
 * Bottom tab bar: 今日 / カレンダー / ふりかえり / 設定 / 検索 — the system tab
 * bar (genuine Liquid Glass), centered as UIKit lays it out. It sets 検索
 * apart and turns it into the search field. ふりかえり is only there for
 * people who have a database for it. 今日 wears the date, as it does in Tanzaku.
 */
export default function AppTabs() {
  const colors = useTheme();
  const hasReflections = useJournalFeatures().reflectionFields !== null;
  // There is a symbol for every day of a month.
  const today = `${Number(useTodayKey().slice(8))}.calendar` as SFSymbol;

  return (
    <NativeTabs
      minimizeBehavior="onScrollDown"
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      // Selected icon+label follow the palette accent (default is iOS blue).
      // The unselected (default) colors are declared too, but iOS 26's
      // liquid-glass tab bar currently ignores them and keeps its own
      // monochrome — kept for when the system honors them again.
      tintColor={colors.accent}
      iconColor={{ default: colors.textSecondary, selected: colors.accent }}
      labelStyle={{
        default: { color: colors.textSecondary },
        selected: { color: colors.accent },
      }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={today} />
        <NativeTabs.Trigger.Label>今日</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="calendar">
        <NativeTabs.Trigger.Icon sf="calendar" />
        <NativeTabs.Trigger.Label>カレンダー</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="reflect" hidden={!hasReflections}>
        <NativeTabs.Trigger.Icon sf="bubble.left.and.bubble.right.fill" />
        <NativeTabs.Trigger.Label>ふりかえり</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon sf="gearshape.fill" />
        <NativeTabs.Trigger.Label>設定</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="(search)" role="search">
        <NativeTabs.Trigger.Label>検索</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
