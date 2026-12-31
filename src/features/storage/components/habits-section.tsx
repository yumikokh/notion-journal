import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { describeError } from '@/features/notion/describe-error';
import { useTheme } from '@/hooks/use-theme';

import { habitNameProblem } from '../habit-names';
import { useSaveDeviceHabits } from '../use-device-journal';
import { useDeviceHabits } from '../use-journal-home';

/** Choose what to track. In Notion this follows from the database's checkboxes. */
export function HabitsSection() {
  const theme = useTheme();
  const habits = useDeviceHabits();
  const save = useSaveDeviceHabits();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const add = (entered: string) => {
    const found = habitNameProblem(entered, habits);
    setProblem(found);
    if (found) return;
    save.mutate([...habits, entered.trim()]);
    setName('');
  };

  const message = problem ?? (save.error ? describeError(save.error) : null);
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        習慣
      </ThemedText>
      <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
        {habits.map((habit) => (
          <View key={habit} style={styles.row}>
            <ThemedText style={styles.flex}>{habit}</ThemedText>
            <Pressable
              onPress={() => save.mutate(habits.filter((other) => other !== habit))}
              accessibilityRole="button"
              accessibilityLabel={`${habit}を外す`}
              hitSlop={12}>
              <X size={18} color={theme.textSecondary} strokeWidth={2} />
            </Pressable>
          </View>
        ))}
        <View style={styles.row}>
          <TextInput
            value={name}
            onChangeText={(text) => {
              setName(text);
              setProblem(null);
            }}
            // The state can still be a keystroke behind here.
            onSubmitEditing={(event) => add(event.nativeEvent.text)}
            returnKeyType="done"
            placeholder="習慣を足す"
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel="新しい習慣の名前"
            style={[styles.input, { color: theme.text, backgroundColor: theme.background }]}
          />
          <Pressable
            onPress={() => add(name)}
            disabled={name.trim() === ''}
            accessibilityRole="button"
            hitSlop={8}
            style={{ opacity: name.trim() === '' ? 0.4 : 1 }}>
            <ThemedText type="smallBold">追加</ThemedText>
          </Pressable>
        </View>
        {message && (
          <ThemedText type="small" style={{ color: theme.danger }}>
            {message}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  section: {
    gap: Spacing.two,
  },
  card: {
    borderRadius: Radius.sm,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  input: {
    flex: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.sm,
    fontSize: 16,
  },
});
