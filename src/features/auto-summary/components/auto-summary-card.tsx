import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TimeInline } from '@/components/time-inline';
import { Radius, Spacing } from '@/constants/theme';
import { formatTimeLabel } from '@/features/today/post';
import { useTheme } from '@/hooks/use-theme';
import { formatDayHeading, parseDateKey } from '@/lib/date';
import { useStoredValue } from '@/lib/stored-value';

import { isAboutPreviousDay } from '../due-days';
import { lastSummary, loadSummaryLog } from '../log';
import { summaryProblem } from '../problem';
import { loadAutoSummarySettings, type AutoSummarySettings } from '../settings';
import { changeAutoSummary } from '../sync';

/** Turns the daily summary on, and says honestly when to expect it. */
export function AutoSummaryCard() {
  const theme = useTheme();
  const [settings, setSettings] = useState<AutoSummarySettings | null>(null);
  const [inBackground, setInBackground] = useState(true);
  const [last, setLast] = useState<ReturnType<typeof lastSummary>>(null);
  const problem = useStoredValue(summaryProblem);

  // The tab stays mounted, and a summary may have been written since.
  useFocusEffect(
    useCallback(() => {
      void loadAutoSummarySettings().then((stored) => {
        setSettings(stored);
        if (stored.enabled) void changeAutoSummary({}).then(setInBackground);
      });
      void loadSummaryLog().then((log) => setLast(lastSummary(log)));
    }, []),
  );

  if (!settings) return null;

  const change = (next: Partial<Pick<AutoSummarySettings, 'enabled' | 'time'>>) => {
    setSettings({ ...settings, ...next });
    void changeAutoSummary(next).then(setInBackground);
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.row}>
        <ThemedText style={styles.title}>毎日自動でまとめる</ThemedText>
        <Switch
          style={styles.switch}
          value={settings.enabled}
          onValueChange={(enabled) => change({ enabled })}
          accessibilityLabel="毎日自動でまとめる"
        />
      </View>

      {settings.enabled && (
        <>
          <View style={styles.row}>
            <ThemedText themeColor="textSecondary">まとめる時刻</ThemedText>
            <TimeInline hhmm={settings.time} onChange={(time) => change({ time })} />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {isAboutPreviousDay(settings.time) ? '前の日' : 'その日'}
            に書いたことからDIARYを作ります。自分で書いたDIARYは変えません。
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {inBackground
              ? 'この時刻を過ぎてから、iPhoneの手が空いたときに動きます。夜の充電中か、次にNikkiを開いたときになることもあります。'
              : 'iPhoneの設定で「アプリのバックグラウンド更新」がオフなので、この時刻を過ぎて次にNikkiを開いたときにまとめます。'}
          </ThemedText>
          {problem && (
            <ThemedText type="small" style={{ color: theme.danger }} selectable>
              自動でまとめられませんでした: {problem}
            </ThemedText>
          )}
          {last && (
            <ThemedText type="small" themeColor="textSecondary">
              最後のまとめ: {formatDayHeading(parseDateKey(last.date))}のDIARY（
              {formatWrittenAt(new Date(last.writtenAt))}）
            </ThemedText>
          )}
        </>
      )}
    </View>
  );
}

function formatWrittenAt(date: Date): string {
  return `${date.getMonth() + 1}月${date.getDate()}日 ${formatTimeLabel(date)}`;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  // React Native pins switches to the top of their row.
  switch: {
    alignSelf: 'center',
  },
  title: {
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 24,
  },
});
