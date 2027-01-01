import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { ChoiceChip } from '@/components/choice-chip';
import { ThemedText } from '@/components/themed-text';
import { TimeInline } from '@/components/time-inline';
import { Radius, Spacing } from '@/constants/theme';
import { useJournalFeatures } from '@/features/storage/use-journal-home';
import { useTheme } from '@/hooks/use-theme';

import { rescheduleFromCache } from '../reschedule-from-cache';
import {
  DEFAULT_REMINDER_SETTINGS,
  loadReminderSettings,
  saveReminderSettings,
  type ReminderSettings,
  type Weekday,
} from '../reminder-prefs';

/**
 * Settings UI for daily / weekly reminders.
 *
 * Every change is persisted immediately and triggers a reschedule, so the
 * "scheduled set" on the device always matches what the UI shows. This
 * mirrors how iOS Settings handles toggles — no save button.
 */
export function ReminderSection() {
  const theme = useTheme();
  const qc = useQueryClient();
  const hasReflections = useJournalFeatures().reflectionFields !== null;
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadReminderSettings().then((s) => {
      setSettings(s);
      setLoaded(true);
    });
  }, []);

  const update = (next: ReminderSettings) => {
    setSettings(next);
    void saveReminderSettings(next).then(() => rescheduleFromCache(qc));
  };

  if (!loaded) return null;

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
        リマインダー
      </ThemedText>

      {/* Daily reminder */}
      <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
        <View style={styles.row}>
          <ThemedText style={styles.cardTitle}>毎日のリマインダー</ThemedText>
          <Switch
            style={styles.switch}
            value={settings.dailyEnabled}
            onValueChange={(dailyEnabled) => update({ ...settings, dailyEnabled })}
          />
        </View>

        {settings.dailyEnabled && (
          <>
            <View style={styles.row}>
              <ThemedText themeColor="textSecondary">通知時刻</ThemedText>
              <TimeInline
                hhmm={settings.dailyTime}
                onChange={(dailyTime) => update({ ...settings, dailyTime })}
              />
            </View>

            <View style={styles.weekdayWrap}>
              <ThemedText themeColor="textSecondary" type="small">
                通知する曜日
              </ThemedText>
              <WeekdayPicker
                value={settings.dailyDays}
                onChange={(dailyDays) => update({ ...settings, dailyDays })}
              />
            </View>

            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <ThemedText>記録済みの日はスキップ</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  その日にもう書いていれば通知しません
                </ThemedText>
              </View>
              <Switch
                style={styles.switch}
                value={settings.skipIfRecorded}
                onValueChange={(skipIfRecorded) => update({ ...settings, skipIfRecorded })}
              />
            </View>
          </>
        )}
      </View>

      {/* Weekly reminder */}
      {hasReflections && (
        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.row}>
            <ThemedText style={styles.cardTitle}>ウィークリーふりかえり</ThemedText>
            <Switch
              style={styles.switch}
              value={settings.weeklyEnabled}
              onValueChange={(weeklyEnabled) => update({ ...settings, weeklyEnabled })}
            />
          </View>

          {settings.weeklyEnabled && (
            <>
              <View style={styles.row}>
                <ThemedText themeColor="textSecondary">通知時刻</ThemedText>
                <TimeInline
                  hhmm={settings.weeklyTime}
                  onChange={(weeklyTime) => update({ ...settings, weeklyTime })}
                />
              </View>
              <View style={styles.weekdayWrap}>
                <ThemedText themeColor="textSecondary" type="small">
                  通知する曜日
                </ThemedText>
                <WeekdayPicker
                  single
                  value={[settings.weeklyDay]}
                  onChange={(days) => {
                    const next = days[0] ?? settings.weeklyDay;
                    update({ ...settings, weeklyDay: next });
                  }}
                />
              </View>
            </>
          )}
        </View>
      )}
    </View>
  );
}

// ─── weekday picker ────────────────────────────────────────────────────

const WEEKDAYS: { value: Weekday; label: string }[] = [
  { value: 1, label: '月' },
  { value: 2, label: '火' },
  { value: 3, label: '水' },
  { value: 4, label: '木' },
  { value: 5, label: '金' },
  { value: 6, label: '土' },
  { value: 7, label: '日' },
];

function WeekdayPicker({
  value,
  onChange,
  single = false,
}: {
  value: readonly Weekday[];
  onChange: (next: Weekday[]) => void;
  /** When true, only one weekday can be selected (weekly reminder). */
  single?: boolean;
}) {
  const selected = new Set(value);

  const toggle = (day: Weekday) => {
    if (single) {
      onChange([day]);
      return;
    }
    const next = new Set(selected);
    if (next.has(day)) {
      // Disallow deselecting the last day — confusing UX (silently disables).
      if (next.size === 1) return;
      next.delete(day);
    } else {
      next.add(day);
    }
    onChange(Array.from(next).sort((a, b) => a - b) as Weekday[]);
  };

  return (
    <View style={styles.chipRow}>
      {WEEKDAYS.map(({ value: day, label }) => (
        <ChoiceChip
          key={day}
          label={label}
          role={single ? 'radio' : 'switch'}
          selected={selected.has(day)}
          onPress={() => toggle(day)}
          accessibilityLabel={`${label}曜日`}
          style={styles.chip}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // React Native pins switches to the top of their row.
  switch: {
    alignSelf: 'center',
  },
  section: {
    gap: Spacing.two,
  },
  sectionLabel: {
    textTransform: 'uppercase',
  },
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
  weekdayWrap: {
    gap: Spacing.two,
  },
  chipRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  // A circle each, so the whole week fits on one row.
  chip: {
    width: 38,
    minHeight: 38,
    borderRadius: 19,
    paddingHorizontal: 0,
  },
  cardTitle: {
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 24,
  },
});
