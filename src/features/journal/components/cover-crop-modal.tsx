import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import {
  computeCropRect,
  coverBaseScale,
  placeBehindBox,
  turnedSize,
  withRoomForCalendar,
} from '@/features/journal/cover-crop';
import {
  CELL_HEIGHT_RATIO,
  SHADOW_ROOM,
  TEXT_OVER_PHOTO,
} from '@/features/journal/day-cell-layout';
import type { CoverEdit } from '@/features/journal/render-cover';
import { useCoverLook } from '@/features/journal/use-cover-look';
import type { PhotoRef } from '@/lib/photo-look';

import { CoverLookControls } from './cover-look-controls';

const MAX_ZOOM = 5;
/** What the day's page shows of a cover; Notion shows the same width of it. */
const CROP_ASPECT = 16 / 9;
/** A day of the calendar, to show what it makes of the photo. */
const CELL = { width: 76, height: Math.round(76 * CELL_HEIGHT_RATIO) };
/** Reaches past the screen on every side of the frame. */
const SHADE = 1000;

export type CropSource = {
  uri: string;
  width: number;
  height: number;
};

type Props = {
  /** Date key (YYYY-MM-DD) of the day the cover is for. */
  date: string;
  /** Image awaiting a crop; `null` hides the modal. */
  source: CropSource | null;
  /** True while the caller is rendering the cropped image. */
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (edit: CoverEdit) => void;
};

/**
 * Cover cropper with a fixed 16:9 frame: the frame is a ScrollView viewport
 * and the photo (rendered at cover-fit for zoom 1) pans/pinches natively
 * inside it. What is around the frame stays in sight, because the calendar
 * uses some of it: see `withRoomForCalendar`. The photo can be turned, and
 * its look changed, in the same place.
 */
export function CoverCropModal({ date, source, busy = false, onCancel, onConfirm }: Props) {
  return (
    <Modal
      visible={source !== null}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onCancel}>
      {source && (
        // Opened from a sheet, the modal has no insets until it has slid in, and
        // only a provider of its own notices when it gets them.
        <SafeAreaProvider>
          <CropContent
            date={date}
            source={source}
            busy={busy}
            onCancel={onCancel}
            onConfirm={onConfirm}
          />
        </SafeAreaProvider>
      )}
    </Modal>
  );
}

function CropContent({ date, source, busy, onCancel, onConfirm }: Props & { source: CropSource }) {
  const { width: windowWidth } = useWindowDimensions();

  const frameWidth = windowWidth - Spacing.four * 2;
  const frameHeight = Math.round(frameWidth / CROP_ASPECT);

  /** Quarter turns to the left. */
  const [turns, setTurns] = useState(0);
  const photo = turnedSize(source, turns);

  // Image size in display points at zoom 1 (cover fit — no letterboxing,
  // so every scroll/zoom position is a valid full-bleed crop).
  const baseScale = coverBaseScale(photo.width, photo.height, frameWidth, frameHeight);
  const displaySize = useMemo(
    () => ({ width: photo.width * baseScale, height: photo.height * baseScale }),
    [photo.width, photo.height, baseScale],
  );
  // From the middle, the calendar gets the most of the photo.
  const start = useMemo(
    () => ({
      x: (displaySize.width - frameWidth) / 2,
      y: (displaySize.height - frameHeight) / 2,
    }),
    [displaySize, frameWidth, frameHeight],
  );

  /** Where the user has moved the photo to, since it was last turned. */
  const [moved, setMoved] = useState<Viewport | null>(null);
  const viewport = moved ?? { zoomScale: 1, offsetX: start.x, offsetY: start.y };
  const turn = () => {
    setTurns((turns + 1) % 4);
    setMoved(null);
  };
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
    setMoved({
      zoomScale: nativeEvent.zoomScale,
      offsetX: nativeEvent.contentOffset.x,
      offsetY: nativeEvent.contentOffset.y,
    });
  const saved = withRoomForCalendar(
    computeCropRect({
      imageWidth: photo.width,
      imageHeight: photo.height,
      frameWidth,
      frameHeight,
      ...viewport,
    }),
    photo.height,
  );
  const inCell = placeBehindBox(saved, CELL);

  // A photo that is only in iCloud takes a while.
  const [loaded, setLoaded] = useState(false);
  const failed = () =>
    Alert.alert('写真を読み込めませんでした', '通信を確かめるか、別の写真で試してください。', [
      { text: 'OK', onPress: onCancel },
    ]);
  const look = useCoverLook(source.uri, loaded);

  const [confirmed, setConfirmed] = useState(false);
  const handleConfirm = () => {
    if (confirmed || busy) return;
    setConfirmed(true);
    onConfirm({ rect: saved, turns, look: look.look });
  };

  const working = busy || confirmed;

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="smallBold" style={styles.title}>
          カバーを整える
        </ThemedText>
        <ThemedText type="small" style={styles.hint}>
          ドラッグとピンチで、枠に入れるところを決めます
        </ThemedText>

        <View style={styles.frameWrap}>
          <View style={{ width: frameWidth, height: frameHeight }}>
            {!loaded && <ActivityIndicator color="#ffffff" style={StyleSheet.absoluteFill} />}
            <ScrollView
              // Turned, it is another photo to find a place in.
              key={turns}
              style={styles.scroll}
              contentContainerStyle={displaySize}
              contentOffset={start}
              minimumZoomScale={1}
              maximumZoomScale={MAX_ZOOM}
              bouncesZoom
              bounces={false}
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              onScroll={onScroll}
              scrollEventThrottle={16}
              // Both axes scroll freely inside the fixed viewport.
              directionalLockEnabled={false}>
              <TurnedPhoto
                uri={source.uri}
                preview={look.preview}
                turns={turns}
                size={displaySize}
                onLoad={() => setLoaded(true)}
                onError={failed}
              />
            </ScrollView>
            <View pointerEvents="none" style={styles.shade} />
            <View pointerEvents="none" style={styles.frame} />
          </View>
        </View>

        <CoverLookControls turns={turns} onTurn={turn} look={look} />

        <View style={styles.calendar}>
          <View style={styles.cell}>
            <View
              style={[
                displaySize,
                styles.cellPhoto,
                {
                  transform: [
                    { translateX: inCell.left },
                    { translateY: inCell.top },
                    { scale: inCell.scale / baseScale },
                  ],
                },
              ]}>
              <TurnedPhoto
                uri={source.uri}
                preview={look.preview}
                turns={turns}
                size={displaySize}
              />
            </View>
            <ThemedText style={styles.cellDate}>{Number(date.slice(8))}</ThemedText>
          </View>
          <View style={styles.calendarText}>
            <ThemedText type="smallBold" style={styles.calendarTitle}>
              カレンダーでの見え方
            </ThemedText>
            <ThemedText type="small" style={styles.calendarHint}>
              縦長なので、枠の上下の写真も使います
            </ThemedText>
          </View>
        </View>

        <View style={styles.actions}>
          <PillButton
            onDark
            variant="secondary"
            label="キャンセル"
            disabled={working}
            onPress={onCancel}
            style={styles.action}
          />
          <PillButton
            onDark
            label="カバーにする"
            disabled={!loaded}
            busy={working}
            onPress={handleConfirm}
            style={styles.action}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

type Viewport = { zoomScale: number; offsetX: number; offsetY: number };

/** `size` is what the photo takes up once it is turned. */
function TurnedPhoto({
  uri,
  preview,
  turns,
  size,
  onLoad,
  onError,
}: {
  uri: string;
  /** The photo with the chosen look, once there is one. */
  preview: PhotoRef | null;
  turns: number;
  size: { width: number; height: number };
  onLoad?: () => void;
  onError?: () => void;
}) {
  const unturned = turnedSize(size, turns);
  return (
    <View style={size}>
      <View
        style={[
          unturned,
          {
            position: 'absolute',
            left: (size.width - unturned.width) / 2,
            top: (size.height - unturned.height) / 2,
            transform: [{ rotate: `${-90 * turns}deg` }],
          },
        ]}>
        {/* React Native's own never finishes loading a `ph://` photo. */}
        <Image source={uri} onLoad={onLoad} onError={onError} style={StyleSheet.absoluteFill} />
        {/* Not in the same view: a load of the photo that is still under way
            there would end up on top of this. */}
        {preview && <Image source={preview} style={StyleSheet.absoluteFill} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    // The cropper reads best on a dark stage regardless of theme.
    backgroundColor: '#111111',
  },
  safeArea: {
    flex: 1,
  },
  title: {
    color: '#ffffff',
    textAlign: 'center',
    marginTop: Spacing.three,
  },
  hint: {
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    marginTop: Spacing.one,
  },
  frameWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.three,
    overflow: 'hidden',
  },
  scroll: {
    flex: 1,
    overflow: 'visible',
  },
  // A border this wide leaves only the frame clear.
  shade: {
    position: 'absolute',
    top: -SHADE,
    left: -SHADE,
    right: -SHADE,
    bottom: -SHADE,
    borderWidth: SHADE,
    borderRadius: SHADE + Radius.md,
    borderColor: 'rgba(17,17,17,0.62)',
  },
  frame: {
    ...StyleSheet.absoluteFill,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  calendar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  cell: {
    ...CELL,
    borderRadius: 10,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  cellPhoto: {
    position: 'absolute',
    top: 0,
    left: 0,
    transformOrigin: 'top left',
  },
  cellDate: {
    position: 'absolute',
    top: 4,
    left: 7,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    ...TEXT_OVER_PHOTO,
    ...SHADOW_ROOM,
  },
  calendarText: {
    flex: 1,
    gap: 2,
  },
  calendarTitle: {
    color: '#ffffff',
  },
  calendarHint: {
    color: 'rgba(255,255,255,0.6)',
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
  },
  action: {
    flex: 1,
  },
});
