import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { describeError } from '@/features/notion/describe-error';
import { useTheme } from '@/hooks/use-theme';

import { useExportJournal } from '../use-device-journal';

/** In Settings while the journal is only on this device. */
export function DeviceSection() {
  const theme = useTheme();
  const router = useRouter();
  const exportJournal = useExportJournal();
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        日記の置き場所
      </ThemedText>
      <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
        <View style={styles.text}>
          <ThemedText>このiPhone</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            アプリを消すと、記録も消えます。iPhoneのバックアップがオンなら、機種変更のときに引き継げます。
          </ThemedText>
        </View>
        <PillButton label="Notionへ移す" onPress={() => router.push('/move-to-notion')} />
        <PillButton
          variant="secondary"
          label="ファイルに書き出す"
          busy={exportJournal.isPending}
          onPress={() => exportJournal.mutate()}
        />
        {exportJournal.error && (
          <ThemedText type="small" style={{ color: theme.danger }} selectable>
            書き出せませんでした: {describeError(exportJournal.error)}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  card: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  text: {
    gap: Spacing.one,
  },
});
