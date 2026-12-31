import { ChevronDown, ChevronUp, CircleCheck, CloudUpload } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { MarkdownView } from '@/components/markdown-view';
import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useJournalHome } from '@/features/storage/use-journal-home';
import { useTheme } from '@/hooks/use-theme';

import { REFLECTION_FIELD_COLORS } from '../field-colors';
import { REFLECTION_FIELD_KEYS, splitBody, type WeeklyReflection } from '../weekly-reflection';
import { FieldLabel } from './field-label';

type Props = {
  reflection: WeeklyReflection;
  /** The last save is still only on this device. */
  unsent: boolean;
  onEdit: () => void;
};

/**
 * A saved reflection, read back from Notion. It looks the same whoever wrote
 * it: by hand here, from an AI draft, or straight into Notion.
 */
export function SavedReflection({ reflection, unsent, onEdit }: Props) {
  const theme = useTheme();
  const [restOpen, setRestOpen] = useState(false);
  const { summary, rest } = splitBody(reflection.bodyMarkdown);
  const inNotion = useJournalHome() === 'notion';
  const pageId = inNotion ? reflection.notionPageId : null;
  const Chevron = restOpen ? ChevronUp : ChevronDown;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        {unsent ? (
          <CloudUpload size={18} color={theme.textSecondary} strokeWidth={2} />
        ) : (
          <CircleCheck size={18} color={REFLECTION_FIELD_COLORS.good} strokeWidth={2} />
        )}
        <ThemedText type="smallBold" style={styles.flex}>
          {unsent ? '未送信（つながると送ります）' : '保存済み'}
        </ThemedText>
        <Pressable
          onPress={onEdit}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="ふりかえりを編集"
          style={[styles.edit, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="small">編集</ThemedText>
        </Pressable>
      </View>

      {summary !== '' && (
        <View style={styles.field}>
          <ThemedText type="smallBold">サマリー</ThemedText>
          <MarkdownView>{summary}</MarkdownView>
        </View>
      )}

      {REFLECTION_FIELD_KEYS.filter((key) => reflection[key].trim() !== '').map((key) => (
        <View key={key} style={styles.field}>
          <FieldLabel field={key} />
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText selectable>{reflection[key]}</ThemedText>
          </View>
        </View>
      ))}

      {rest !== '' && (
        <View style={styles.field}>
          <Pressable
            onPress={() => setRestOpen((prev) => !prev)}
            accessibilityRole="button"
            accessibilityState={{ expanded: restOpen }}
            style={[styles.restHeader, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="smallBold">ページの本文</ThemedText>
            <Chevron size={18} color={theme.textSecondary} />
          </Pressable>
          {restOpen && <MarkdownView>{rest}</MarkdownView>}
        </View>
      )}

      {pageId && (
        <PillButton
          variant="outlined"
          label="Notion で開く"
          onPress={() =>
            void Linking.openURL(`https://www.notion.so/${pageId.replace(/-/g, '')}`)
          }
          style={styles.open}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 20,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  edit: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
  field: {
    gap: 8,
  },
  card: {
    minHeight: 72,
    padding: 16,
    borderRadius: Radius.sm,
  },
  restHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.sm,
  },
  open: {
    alignSelf: 'center',
  },
});
