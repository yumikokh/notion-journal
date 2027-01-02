import { Image } from 'expo-image';
import { Images, Plus } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useSoftFill, useTheme } from '@/hooks/use-theme';

import type { DayPhoto } from '../day-photos';
import type { DayPhotos } from '../use-day-photos';

type DayPhotoStripProps = DayPhotos & {
  onPick: (photo: DayPhoto) => void;
  /** Any other photo, from the system's own picker. */
  onBrowse: () => void;
};

/** What was photographed on the day, to make one of them its cover. */
export function DayPhotoStrip({ photos, ask, addMore, onPick, onBrowse }: DayPhotoStripProps) {
  const theme = useTheme();
  if (ask) {
    return (
      <View style={[styles.ask, { backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.askText}>
          この日に撮った写真を、カバーの候補に出せます。
        </ThemedText>
        <PillButton size="small" variant="secondary" label="候補を出す" onPress={ask} />
      </View>
    );
  }
  if (photos.length === 0 && !addMore) return null;
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        この日に撮った写真
      </ThemedText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        // Runs on to the edges of the sheet.
        style={styles.strip}
        contentContainerStyle={styles.stripContent}>
        {photos.map((photo, i) => (
          <Pressable
            key={photo.uri}
            onPress={() => onPick(photo)}
            accessibilityRole="button"
            accessibilityLabel={`${photos.length}枚中${i + 1}枚目をカバーにする`}
            style={({ pressed }) => pressed && styles.pressed}>
            <Image
              source={photo.uri}
              style={[styles.tile, { backgroundColor: theme.backgroundElement }]}
              contentFit="cover"
              transition={120}
            />
          </Pressable>
        ))}
        {addMore && (
          <Tile label="候補を追加" onPress={addMore}>
            <Plus size={20} color={theme.textSecondary} strokeWidth={2} />
          </Tile>
        )}
        <Tile label="ほかの写真" onPress={onBrowse}>
          <Images size={20} color={theme.textSecondary} strokeWidth={2} />
        </Tile>
      </ScrollView>
    </View>
  );
}

function Tile({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  const softFill = useSoftFill();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.tile,
        styles.action,
        { backgroundColor: softFill },
        pressed && styles.pressed,
      ]}>
      {children}
      <ThemedText themeColor="textSecondary" style={styles.actionLabel}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingLeft: 16,
    paddingRight: 12,
    paddingVertical: 12,
    borderRadius: Radius.card,
    borderCurve: 'continuous',
  },
  askText: {
    flex: 1,
  },
  section: {
    gap: 8,
  },
  strip: {
    marginHorizontal: -Spacing.four,
  },
  stripContent: {
    paddingHorizontal: Spacing.four,
    gap: 8,
  },
  tile: {
    width: 84,
    height: 84,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  action: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.6,
  },
});
