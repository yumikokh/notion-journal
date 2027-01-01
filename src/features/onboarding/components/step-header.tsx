import { ChevronLeft } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { GlassIconButton } from '@/components/glass-icon-button';
import { ThemedText } from '@/components/themed-text';

type StepHeaderProps = { title: string; description?: string; onBack?: () => void };

export function StepHeader({ title, description, onBack }: StepHeaderProps) {
  return (
    <View style={styles.header}>
      {onBack && (
        <GlassIconButton icon={ChevronLeft} label="戻る" onPress={onBack} style={styles.back} />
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
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    lineHeight: 40,
    fontWeight: '700',
  },
});
