import { ChevronLeft } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

type StepHeaderProps = { title: string; description?: string; onBack?: () => void };

export function StepHeader({ title, description, onBack }: StepHeaderProps) {
  const theme = useTheme();
  return (
    <View style={styles.header}>
      {onBack && (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="戻る"
          hitSlop={12}
          style={styles.back}>
          <ChevronLeft size={24} color={theme.text} strokeWidth={2} />
        </Pressable>
      )}
      <ThemedText style={styles.title}>{title}</ThemedText>
      {description && <ThemedText themeColor="textSecondary">{description}</ThemedText>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 8,
  },
  back: {
    alignSelf: 'flex-start',
    marginLeft: -6,
  },
  title: {
    fontSize: 28,
    lineHeight: 40,
    fontWeight: '700',
  },
});
