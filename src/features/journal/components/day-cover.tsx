import { useQueryClient } from '@tanstack/react-query';
import { Image as CoverImage } from 'expo-image';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { GlassIconButton } from '@/components/glass-icon-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import type { MonthEntry, TodayEntrySnapshot } from '@/features/notion/types';
import { useTheme } from '@/hooks/use-theme';
import { useTodayKey } from '@/hooks/use-today-key';
import { queryKeys } from '@/lib/query-keys';

import type { CropRect } from '../cover-crop';
import { coverImageSource } from '../cover-image';
import { useRemoveCover, useSetCover } from '../use-cover';
import { useDayPhotos } from '../use-day-photos';
import { CoverCropModal, type CropSource } from './cover-crop-modal';
import { DayPhotoStrip } from './day-photo-strip';
import { describeError } from '@/features/notion/describe-error';

/** Enough for Notion on a large screen; a tall photo at full size is too much to send. */
const MAX_COVER_WIDTH = 2048;

/** Pick, crop and upload the day's cover photo: one taken that day, or any other. */
export function useCoverPicker(date: string) {
  const setCover = useSetCover(date);
  const [source, setSource] = useState<CropSource | null>(null);
  const [cropping, setCropping] = useState(false);
  const suggestions = useDayPhotos(date);

  // The system's picker shows every photo without the app having access to them.
  const browse = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      // Our own CoverCropModal does the cropping — the OS editor only
      // offers a square crop box.
      allowsEditing: false,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset) setSource({ uri: asset.uri, width: asset.width, height: asset.height });
  };

  const upload = async (rect: CropRect) => {
    if (!source) return;
    setCropping(true);
    try {
      const resize =
        rect.width > MAX_COVER_WIDTH ? [{ resize: { width: MAX_COVER_WIDTH } }] : [];
      const cropped = await manipulateAsync(source.uri, [{ crop: rect }, ...resize], {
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
    browse: () => void browse(),
    choose: setSource,
    suggestions,
    uploading: setCover.isPending,
    /** The photo being uploaded, to show in place right away. */
    uploadingUri: setCover.isPending ? setCover.variables.uri : null,
    error: setCover.error,
    modal: (
      <CoverCropModal
        date={date}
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
  /** False until it is known whether the day has a photo. */
  loaded: boolean;
  picker: ReturnType<typeof useCoverPicker>;
};

/**
 * The day's photo, or the ones taken that day to pick it from. Tapping the
 * photo brings those back to change it.
 */
export function DayCover({ entry, loaded, picker }: DayCoverProps) {
  const theme = useTheme();
  const isFuture = entry.date > useTodayKey();
  const queryClient = useQueryClient();
  const removeCover = useRemoveCover(entry.date);
  const [changing, setChanging] = useState(false);
  // Until the day itself has loaded, use the calendar's copy (already
  // downloaded) so the photo is there instantly.
  const fromCalendar = queryClient
    .getQueryData<MonthEntry[]>(queryKeys.month(entry.date.slice(0, 7)))
    ?.find((e) => e.date === entry.date);
  const uri =
    picker.uploadingUri ??
    (entry.notionPageId ? entry.coverUrl : (fromCalendar?.coverUrl ?? null));
  const error = picker.error ?? removeCover.error;
  const { suggestions } = picker;
  const change = () => {
    if (suggestions.photos.length === 0) return picker.browse();
    setChanging(!changing);
  };

  const confirmRemove = () => {
    const pageId = entry.notionPageId;
    if (!pageId) return;
    Alert.alert('カバー写真を削除', 'この日の写真を外します。よろしいですか？', [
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
        <View>
          <Pressable
            onPress={change}
            disabled={picker.uploading}
            accessibilityRole="button"
            accessibilityLabel="カバー写真を変更">
            <CoverImage
              source={coverImageSource(uri)}
              style={styles.image}
              contentFit="cover"
              transition={150}
            />
          </Pressable>
          <GlassIconButton
            onDark
            icon={Trash2}
            label="カバー写真を削除"
            busy={picker.uploading || removeCover.isPending}
            onPress={confirmRemove}
            style={styles.remove}
          />
        </View>
      )}
      {(uri === null ? loaded && !isFuture : changing) && !picker.uploading && (
        <DayPhotoStrip
          {...suggestions}
          onPick={(photo) => {
            setChanging(false);
            picker.choose(photo);
          }}
          onBrowse={() => {
            setChanging(false);
            picker.browse();
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  image: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#00000010',
  },
  remove: {
    position: 'absolute',
    top: Spacing.two,
    left: Spacing.two,
  },
});
