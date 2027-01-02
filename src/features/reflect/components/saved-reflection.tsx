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
        <PillButton
          size="small"
          variant="secondary"
          label="編集"
          accessibilityLabel="ふりかえりを編集"
          onPress={onEdit}
        />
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
          size="small"
          variant="plain"
          accessibilityRole="link"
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
  field: {
    gap: 8,
  },
  card: {
    padding: 16,
    borderRadius: Radius.card,
    borderCurve: 'continuous',
  },
  restHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    minHeight: 48,
    borderRadius: Radius.card,
    borderCurve: 'continuous',
  },
  open: {
    alignSelf: 'center',
  },
});
