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
  withRoomForCalendar,
  type CropRect,
} from '@/features/journal/cover-crop';
import { CELL_HEIGHT_RATIO, COVER_SHADE } from '@/features/journal/day-cell-layout';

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
  onConfirm: (rect: CropRect) => void;
};

/**
 * Cover cropper with a fixed 16:9 frame: the frame is a ScrollView viewport
 * and the photo (rendered at cover-fit for zoom 1) pans/pinches natively
 * inside it. What is around the frame stays in sight, because the calendar
 * uses some of it: see `withRoomForCalendar`.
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

function CropContent({
  date,
  source,
  busy,
  onCancel,
  onConfirm,
}: Props & { source: CropSource }) {
  const { width: windowWidth } = useWindowDimensions();

  const frameWidth = windowWidth - Spacing.four * 2;
  const frameHeight = Math.round(frameWidth / CROP_ASPECT);

  // Image size in display points at zoom 1 (cover fit — no letterboxing,
  // so every scroll/zoom position is a valid full-bleed crop).
  const baseScale = coverBaseScale(source.width, source.height, frameWidth, frameHeight);
  const displaySize = useMemo(
    () => ({ width: source.width * baseScale, height: source.height * baseScale }),
    [source, baseScale],
  );
  // From the middle, the calendar gets the most of the photo.
  const start = useMemo(
    () => ({
      x: (displaySize.width - frameWidth) / 2,
      y: (displaySize.height - frameHeight) / 2,
    }),
    [displaySize, frameWidth, frameHeight],
  );

  const [viewport, setViewport] = useState({ zoomScale: 1, offsetX: start.x, offsetY: start.y });
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
    setViewport({
      zoomScale: nativeEvent.zoomScale,
      offsetX: nativeEvent.contentOffset.x,
      offsetY: nativeEvent.contentOffset.y,
    });
  const saved = withRoomForCalendar(
    computeCropRect({
      imageWidth: source.width,
      imageHeight: source.height,
      frameWidth,
      frameHeight,
      ...viewport,
    }),
    source.height,
  );
  const inCell = placeBehindBox(saved, CELL);

  // A photo that is only in iCloud takes a while.
  const [loaded, setLoaded] = useState(false);
  const failed = () =>
    Alert.alert('写真を読み込めませんでした', '通信を確かめるか、別の写真で試してください。', [
      { text: 'OK', onPress: onCancel },
    ]);

  const [confirmed, setConfirmed] = useState(false);
  const handleConfirm = () => {
    if (confirmed || busy) return;
    setConfirmed(true);
    onConfirm(saved);
  };

  const working = busy || confirmed;

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="smallBold" style={styles.title}>
          カバーにする範囲を選ぶ
        </ThemedText>
        <ThemedText type="small" style={styles.hint}>
          ドラッグとピンチで、枠に入れるところを決めます
        </ThemedText>

        <View style={styles.frameWrap}>
          <View style={{ width: frameWidth, height: frameHeight }}>
            {!loaded && <ActivityIndicator color="#ffffff" style={StyleSheet.absoluteFill} />}
            <ScrollView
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
              {/* React Native's own never finishes loading a `ph://` photo. */}
              <Image
                source={source.uri}
                onLoad={() => setLoaded(true)}
                onError={failed}
                style={{ width: displaySize.width, height: displaySize.height }}
              />
            </ScrollView>
            <View pointerEvents="none" style={styles.shade} />
            <View pointerEvents="none" style={styles.frame} />
          </View>
        </View>

        <View style={styles.calendar}>
          <View style={styles.cell}>
            <Image
              source={source.uri}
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
              ]}
            />
            <View style={styles.cellShade} />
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
            label="この範囲にする"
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
  cellShade: {
    ...StyleSheet.absoluteFill,
    experimental_backgroundImage: COVER_SHADE,
  },
  cellDate: {
    position: 'absolute',
    top: 4,
    left: 7,
    color: '#ffffff',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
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
