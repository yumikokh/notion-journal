import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { coverImageSource } from '@/features/journal/cover-image';
import { weekdayOf } from '@/lib/date';

import type { WeekPhoto } from '../week-facts';

/** Rows of three, or of two where a photo would be left alone in the last one. */
export function photoRows<T>(photos: T[]): T[][] {
  if (photos.length === 0) return [];
  const columns = photos.length === 2 || photos.length === 4 ? 2 : 3;
  return [photos.slice(0, columns), ...photoRows(photos.slice(columns))];
}

/** The covers of the week, each with what was written that day. */
export function WeekPhotos({ photos }: { photos: WeekPhoto[] }) {
  return (
    <View style={styles.rows}>
      {photoRows(photos).map((row) => (
        <View key={row[0].date} style={styles.row}>
          {row.map(({ date, url, caption }) => (
            <View key={date} style={styles.photo}>
              <Image
                source={coverImageSource(url)}
                contentFit="cover"
                transition={150}
                accessibilityLabel={`${weekdayOf(date)}曜の写真`}
                style={[styles.image, row.length === 1 && styles.alone]}
              />
              <ThemedText style={styles.caption} themeColor="textSecondary" numberOfLines={2}>
                {weekdayOf(date)}　{caption}
              </ThemedText>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  photo: {
    flex: 1,
    gap: 6,
  },
  image: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
  },
  // At full width, the shape covers are cropped to; any taller and the photo
  // pushes the rest of the week off the screen.
  alone: {
    aspectRatio: 16 / 9,
  },
  caption: {
    fontSize: 13,
    lineHeight: 19,
  },
});
