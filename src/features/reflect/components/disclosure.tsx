import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/** A row that shows more when it is tapped. */
export function Disclosure({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View>
      <Pressable
        onPress={() => setOpen((prev) => !prev)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.summary, { opacity: pressed ? 0.7 : 1 }]}>
        <View style={styles.text}>{summary}</View>
        <Chevron size={18} color={theme.textSecondary} strokeWidth={2} />
      </Pressable>
      {open && children}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingVertical: 12,
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
