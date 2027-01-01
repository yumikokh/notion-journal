import { Check, ChevronDown, ChevronRight, CircleCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import type { DayTask } from '@/features/notion/tasks-api';
import { useTheme } from '@/hooks/use-theme';

/** What got done that day, as plain check-marked lines. Read only. */
export function DoneTaskList({ tasks }: { tasks: DayTask[] }) {
  const theme = useTheme();
  return (
    <View style={styles.list}>
      {tasks.map((task) => (
        <View key={task.id} style={styles.task}>
          <Check size={16} color={theme.text} strokeWidth={2} style={styles.check} />
          <ThemedText style={styles.taskTitle}>{task.title}</ThemedText>
        </View>
      ))}
    </View>
  );
}

/** Collapsed "今日やったこと N件" bar that opens into the list. */
export function DoneTasksBar({ tasks }: { tasks: DayTask[] }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  if (tasks.length === 0) return null;
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <View style={[styles.bar, { backgroundColor: theme.backgroundElement }]}>
      <Pressable
        onPress={() => setOpen((prev) => !prev)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        hitSlop={6}
        style={styles.barHeader}>
        <CircleCheck size={16} color={theme.text} strokeWidth={2} />
        <ThemedText type="small" style={styles.barTitle}>
          今日やったこと {tasks.length}件
        </ThemedText>
        <Chevron size={18} color={theme.textSecondary} strokeWidth={2} />
      </Pressable>
      {open && <DoneTaskList tasks={tasks} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 9,
  },
  barHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  barTitle: {
    flex: 1,
  },
  list: {
    gap: 6,
  },
  task: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  check: {
    marginTop: 3,
  },
  taskTitle: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
  },
});
