import { useQueryClient } from '@tanstack/react-query';
import { Image as CoverImage } from 'expo-image';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import type { MonthEntry, TodayEntrySnapshot } from '@/features/notion/types';
import { useTheme } from '@/hooks/use-theme';
import { queryKeys } from '@/lib/query-keys';

import type { CropRect } from '../cover-crop';
import { coverImageSource } from '../cover-image';
import { useRemoveCover, useSetCover } from '../use-cover';
import { CoverCropModal, type CropSource } from './cover-crop-modal';
import { describeError } from '@/features/notion/describe-error';

/** Pick, crop and upload the day's cover photo. */
export function useCoverPicker(date: string) {
  const setCover = useSetCover(date);
  const [source, setSource] = useState<CropSource | null>(null);
  const [cropping, setCropping] = useState(false);

  const pick = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      // The 16:9 crop happens in our own CoverCropModal — the OS editor
      // only offers a square crop box.
      allowsEditing: false,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset) setSource({ uri: asset.uri, width: asset.width, height: asset.height });
  };

  const upload = async (rect: CropRect) => {
    if (!source) return;
    setCropping(true);
    try {
      const cropped = await manipulateAsync(source.uri, [{ crop: rect }], {
        compress: 0.8,
        format: SaveFormat.JPEG,
        base64: true,
      });
      if (!cropped.base64) throw new Error('crop produced no data');
      setCover.mutate({ base64: cropped.base64, uri: cropped.uri });
    } catch {
      Alert.alert('写真を読み込めませんでした', '別の写真で試してください。');
    } finally {
      setCropping(false);
      setSource(null);
    }
  };

  return {
    pick: () => void pick(),
    uploading: setCover.isPending,
    /** The photo being uploaded, to show in place right away. */
    uploadingUri: setCover.isPending ? setCover.variables.uri : null,
    error: setCover.error,
    modal: (
      <CoverCropModal
        source={source}
        busy={cropping}
        onCancel={() => setSource(null)}
        onConfirm={upload}
      />
    ),
  };
}

type DayCoverProps = {
  entry: TodayEntrySnapshot;
  picker: ReturnType<typeof useCoverPicker>;
};

/** The day's photo; tap to change it. Nothing when there is none. */
export function DayCover({ entry, picker }: DayCoverProps) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const removeCover = useRemoveCover(entry.date);
  // Until the day itself has loaded, use the calendar's copy (already
  // downloaded) so the photo is there instantly.
  const fromCalendar = queryClient
    .getQueryData<MonthEntry[]>(queryKeys.month(entry.date.slice(0, 7)))
    ?.find((e) => e.date === entry.date);
  const uri =
    picker.uploadingUri ??
    (entry.notionPageId ? entry.coverUrl : (fromCalendar?.coverUrl ?? null));
  const error = picker.error ?? removeCover.error;

  const confirmRemove = () => {
    const pageId = entry.notionPageId;
    if (!pageId) return;
    Alert.alert('カバー写真を削除', 'Notion ページのカバーを外します。よろしいですか？', [
      { text: 'キャンセル', style: 'cancel' },
      { text: '削除', style: 'destructive', onPress: () => removeCover.mutate(pageId) },
    ]);
  };

  return (
    <>
      {error && (
        <ThemedText type="small" style={{ color: theme.danger }} selectable>
          写真を保存できませんでした: {describeError(error)}
        </ThemedText>
      )}
      {uri && (
        <Pressable
          onPress={picker.pick}
          disabled={picker.uploading}
          accessibilityRole="button"
          accessibilityLabel="カバー写真を変更"
          style={styles.wrap}>
          <CoverImage
            source={coverImageSource(uri)}
            style={styles.image}
            contentFit="cover"
            transition={150}
          />
          {picker.uploading ? (
            <View style={[styles.badge, styles.uploading]}>
              <ActivityIndicator size="small" color="#ffffff" />
            </View>
          ) : (
            <Pressable
              onPress={confirmRemove}
              disabled={removeCover.isPending}
              accessibilityRole="button"
              accessibilityLabel="カバー写真を削除"
              hitSlop={8}
              style={({ pressed }) => [styles.badge, { opacity: pressed ? 0.7 : 1 }]}>
              <Trash2 size={16} color="#ffffff" strokeWidth={2} />
            </Pressable>
          )}
        </Pressable>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#00000010',
  },
  badge: {
    position: 'absolute',
    top: Spacing.two,
    left: Spacing.two,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  uploading: {
    left: undefined,
    right: Spacing.two,
  },
});
