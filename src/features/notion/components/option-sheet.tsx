import { Check, X } from 'lucide-react-native';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeError } from '../describe-error';

export type SheetOption = {
  key: string;
  label: string;
  note?: string;
  selected?: boolean;
};

type OptionListProps = {
  options: SheetOption[];
  loading: boolean;
  error: Error | null;
  /** Said when there is nothing to choose from. */
  emptyText: string;
  disabled?: boolean;
  onSelect: (key: string) => void;
};

/** Tappable rows for something fetched from Notion, with its waiting states. */
export function OptionList({
  options,
  loading,
  error,
  emptyText,
  disabled = false,
  onSelect,
}: OptionListProps) {
  const theme = useTheme();
  if (loading) return <ActivityIndicator color={theme.textSecondary} style={styles.loading} />;
  if (error && options.length === 0) {
    return (
      <ThemedText type="small" style={{ color: theme.danger }} selectable>
        Notionから読み込めませんでした: {describeError(error)}
      </ThemedText>
    );
  }
  if (options.length === 0) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {emptyText}
      </ThemedText>
    );
  }
  return (
    <View style={styles.list}>
      {options.map((option) => (
        <Pressable
          key={option.key}
          onPress={() => onSelect(option.key)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityState={{ selected: option.selected, disabled }}
          style={({ pressed }) => [
            styles.option,
            { backgroundColor: theme.backgroundElement, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
          ]}>
          <View style={styles.optionText}>
            <ThemedText>{option.label}</ThemedText>
            {option.note && (
              <ThemedText type="small" themeColor="textSecondary">
                {option.note}
              </ThemedText>
            )}
          </View>
          {option.selected && <Check size={18} color={theme.accent} strokeWidth={2.2} />}
        </Pressable>
      ))}
    </View>
  );
}

type OptionSheetProps = OptionListProps & {
  title: string;
  onClose: () => void;
  onRefresh?: () => void;
};

/** The same list as a page sheet; mounted only while choosing. */
export function OptionSheet({ title, onClose, onRefresh, ...list }: OptionSheetProps) {
  const theme = useTheme();
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom']}>
          <View style={[styles.topBar, { borderBottomColor: theme.backgroundElement }]}>
            <ThemedText type="subtitle" style={styles.flex} numberOfLines={1}>
              {title}
            </ThemedText>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="閉じる"
              hitSlop={12}>
              <X size={20} color={theme.textSecondary} strokeWidth={2} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.content}
            refreshControl={
              onRefresh && (
                <RefreshControl
                  refreshing={false}
                  onRefresh={onRefresh}
                  tintColor={theme.textSecondary}
                />
              )
            }>
            <OptionList {...list} />
          </ScrollView>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  loading: {
    paddingVertical: Spacing.four,
  },
  list: {
    gap: Spacing.two,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.sm,
  },
  optionText: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    borderBottomWidth: 1,
  },
  content: {
    padding: Spacing.four,
  },
});
