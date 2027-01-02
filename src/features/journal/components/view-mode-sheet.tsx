import { Pencil, Plus, Smile, SquareCheck, Trash2, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ChoiceChip } from '@/components/choice-chip';
import { GlassSheet } from '@/components/glass-sheet';
import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import {
  MAX_MODES,
  activeViewMode,
  addMode,
  defaultLabel,
  removeMode,
  renameMode,
  toggleHabit,
  type CalendarPrefs,
  type CalendarViewMode,
} from '@/features/journal/calendar-prefs';
import {
  COVER_TOGGLE_ICON,
  DIARY_TOGGLE_ICON,
  habitIcon,
} from '@/features/journal/habit-icons';
import type { HabitDef } from '@/features/notion/mapping-config';
import { useSoftFill, useTheme } from '@/hooks/use-theme';

import { ViewModePreview } from './view-mode-preview';

type ViewModeSheetProps = {
  visible: boolean;
  onClose: () => void;
  prefs: CalendarPrefs;
  onChange: (mutate: (prefs: CalendarPrefs) => CalendarPrefs) => void;
  /** The habits this user tracks. */
  habits: HabitDef[];
  scheme: 'light' | 'dark';
};

/**
 * What a day in the calendar looks like. The modes are shown as small days
 * to pick from; below is what the picked one is made of. Everything applies
 * at once, to the small day as well as the calendar behind.
 */
export function ViewModeSheet({
  visible,
  onClose,
  prefs,
  onChange,
  habits,
  scheme,
}: ViewModeSheetProps) {
  const theme = useTheme();
  const softFill = useSoftFill();
  const { modes, activeMode } = prefs;
  const active = activeViewMode(prefs);
  const habitKeys = habits.map(({ key }) => key);

  const shownHabits = (mode: CalendarViewMode) =>
    habits
      .filter(({ key }) => mode.habits === 'all' || mode.habits.includes(key))
      .map(({ name }) => name);
  const change = (part: (mode: CalendarViewMode) => Partial<CalendarViewMode>) =>
    onChange((prev) => ({
      ...prev,
      modes: prev.modes.map((mode, i) =>
        i === prev.activeMode ? { ...mode, ...part(mode) } : mode,
      ),
    }));
  const rename = (label: string) => onChange((prev) => renameMode(prev, prev.activeMode, label));
  const confirmRemoval = () =>
    Alert.alert(`「${active.label}」を削除`, '日記の内容は消えません。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => onChange((prev) => removeMode(prev, prev.activeMode)),
      },
    ]);

  return (
    <GlassSheet
      visible={visible}
      title="カレンダーの表示"
      onClose={onClose}
      contentStyle={styles.sheet}>
      <View accessibilityRole="radiogroup" style={styles.row}>
        {modes.map((mode, i) => (
          <ModeCard
            key={i}
            label={mode.label}
            selected={i === activeMode}
            onPress={() => onChange((prev) => ({ ...prev, activeMode: i }))}>
            <ViewModePreview mode={mode} habits={shownHabits(mode)} scheme={scheme} />
          </ModeCard>
        ))}
        {modes.length < MAX_MODES && (
          <ModeCard
            label="追加"
            accessibilityLabel="表示モードを追加"
            onPress={() => onChange(addMode)}>
            <View style={[styles.add, { backgroundColor: softFill }]}>
              <Plus size={22} color={theme.textSecondary} strokeWidth={2} />
            </View>
          </ModeCard>
        )}
      </View>

      <View style={[styles.divider, { backgroundColor: softFill }]} />

      <View style={styles.nameRow}>
        <TextInput
          // A field of its own for each mode: its text is selected when it is tapped.
          key={activeMode}
          value={active.label}
          onChangeText={rename}
          onEndEditing={() => active.label.trim() === '' && rename(defaultLabel(activeMode))}
          selectTextOnFocus
          maxLength={12}
          returnKeyType="done"
          accessibilityLabel="モード名"
          style={[styles.name, { color: theme.text }]}
        />
        <Pencil size={14} color={theme.textSecondary} strokeWidth={2} />
        <View style={styles.flex} />
        {modes.length > 1 && (
          <PillButton
            size="small"
            variant="plain"
            destructive
            icon={Trash2}
            label="削除"
            accessibilityLabel={`「${active.label}」を削除`}
            onPress={confirmRemoval}
            style={styles.remove}
          />
        )}
      </View>

      <View style={styles.row}>
        <PartTile
          icon={COVER_TOGGLE_ICON}
          label="写真"
          on={active.showCover}
          onPress={() => change((mode) => ({ showCover: !mode.showCover }))}
        />
        <PartTile
          icon={DIARY_TOGGLE_ICON}
          label="日記"
          on={active.showDiary}
          onPress={() => change((mode) => ({ showDiary: !mode.showDiary }))}
        />
        <PartTile
          icon={Smile}
          label="気分"
          on={active.showMark}
          onPress={() => change((mode) => ({ showMark: !mode.showMark }))}
        />
        {habits.length > 0 && (
          <PartTile
            icon={SquareCheck}
            label="習慣"
            on={active.habits.length > 0}
            onPress={() => change((mode) => ({ habits: mode.habits.length > 0 ? [] : 'all' }))}
          />
        )}
      </View>

      {active.habits.length > 0 && habits.length > 1 && (
        <View style={styles.habits}>
          {habits.map(({ key, name }) => (
            <ChoiceChip
              key={key}
              role="switch"
              icon={habitIcon(name)}
              label={name}
              accessibilityLabel={`${name}をカレンダーに表示`}
              selected={active.habits === 'all' || active.habits.includes(key)}
              onPress={() =>
                change((mode) => ({ habits: toggleHabit(mode.habits, key, habitKeys) }))
              }
            />
          ))}
        </View>
      )}
    </GlassSheet>
  );
}

type ModeCardProps = {
  label: string;
  accessibilityLabel?: string;
  /** Absent for a card that isn't a choice. */
  selected?: boolean;
  onPress: () => void;
  children: ReactNode;
};

function ModeCard({
  label,
  accessibilityLabel = label,
  selected,
  onPress,
  children,
}: ModeCardProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={selected === undefined ? 'button' : 'radio'}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.ring, { borderColor: selected ? theme.text : 'transparent' }]}>
        {children}
      </View>
      <ThemedText
        type={selected ? 'smallBold' : 'small'}
        themeColor={selected ? 'text' : 'textSecondary'}
        numberOfLines={1}
        style={styles.cardLabel}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

type PartTileProps = { icon: LucideIcon; label: string; on: boolean; onPress: () => void };

/** One thing a day can show, as a switch in the manner of Control Center. */
function PartTile({ icon: Icon, label, on, onPress }: PartTileProps) {
  const theme = useTheme();
  const softFill = useSoftFill();
  const color = on ? theme.background : theme.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      // 写真 and 習慣 are also names of modes.
      accessibilityLabel={`${label}をカレンダーに表示`}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: on ? theme.text : softFill, opacity: pressed ? 0.7 : 1 },
      ]}>
      <Icon size={20} color={color} strokeWidth={2} />
      <ThemedText type="smallBold" style={{ color }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  sheet: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  card: {
    flex: 1,
    maxWidth: 92,
    gap: 6,
  },
  ring: {
    padding: 3,
    borderWidth: 2,
    borderRadius: 18,
    borderCurve: 'continuous',
  },
  add: {
    aspectRatio: 0.8,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLabel: {
    textAlign: 'center',
  },
  divider: {
    height: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 34,
  },
  name: {
    fontSize: 17,
    fontWeight: '600',
    minHeight: 34,
    flexShrink: 1,
  },
  remove: {
    // Its words line up with the edge of the tiles.
    marginRight: -14,
  },
  tile: {
    flex: 1,
    height: 68,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  habits: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
});
