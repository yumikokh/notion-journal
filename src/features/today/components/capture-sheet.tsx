/* eslint-disable react-hooks/immutability --
   Reanimated shared values are mutated via `.value` by design; the rule
   can't tell them apart from React state. */
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as ImagePicker from 'expo-image-picker';
import { ArrowUp, Camera, Check, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  FadeInDown,
  FadeOut,
  runOnJS,
  useAnimatedKeyboard,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import {
  CoverCropModal,
  type CropSource,
} from '@/features/journal/components/cover-crop-modal';
import { FeelingPicker } from '@/features/journal/components/feeling-picker';
import { HabitChecks } from '@/features/journal/components/habit-checks';
import type { CropRect } from '@/features/journal/cover-crop';
import { FEELINGS, type Feeling, type HabitKey } from '@/features/journal/draft';
import { useMonthEntries } from '@/features/journal/use-month-entries';
import { useTodayEntry } from '@/features/journal/use-today-entry';
import { useUploadCover } from '@/features/journal/use-upload-cover';
import { sheetBottomPadding } from '@/features/today/capture-sheet-layout';
import { formatTimeLabel } from '@/features/today/today-log';
import { useAppendLog } from '@/features/today/use-append-log';
import { toggledHabits, useQuickState } from '@/features/today/use-quick-state';
import { useTheme } from '@/hooks/use-theme';
import { toDateKey } from '@/lib/date';
import { isSupabaseEnvConfigured } from '@/lib/env';
import { invokeNotionTodaySave, type NotionSelectColor } from '@/lib/supabase';

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'];
const EMPTY_HABITS = {
  output: false,
  book: false,
  design: false,
  english: false,
  exercise: false,
} as const;

const glassOk = isLiquidGlassAvailable();

/** Slide distance to assume before the sheet has reported its height. */
const SLIDE_FALLBACK = 420;

const PRESENT_SPRING = { damping: 26, stiffness: 260, mass: 1 };

type CaptureSheetProps = {
  visible: boolean;
  onClose: () => void;
  feelingColors?: Partial<Record<Feeling, NotionSelectColor | null>>;
};

/**
 * The きろく sheet — the compact composer (feeling / habits / cover shortcut
 * / quick log) over the calendar. Full-day editing lives in the DayDrawer,
 * opened from a calendar cell; this sheet stays single-purpose.
 *
 * Built by hand (not a native sheet) so the keyboard can be part of the
 * design: all motion runs on the UI thread via Reanimated, and
 * `useAnimatedKeyboard` tracks the real keyboard frame every frame. The
 * sheet's bottom padding is `max(keyboard, home-indicator inset)`, which
 * both rides the keyboard with zero lag and keeps the sheet's surface
 * extending BEHIND the keyboard — so the rounded corners of the iOS 26
 * keyboard reveal sheet background, not the dimmed screen behind it.
 */
export function CaptureSheet({ visible, onClose, feelingColors }: CaptureSheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useAnimatedKeyboard();
  const insetBottom = insets.bottom;

  const presented = useSharedValue(0); // 0 = offscreen, 1 = presented

  // Measured once, only to size the slide-in distance.
  const [slideH, setSlideH] = useState(0);

  useEffect(() => {
    if (!visible) return;
    presented.value = withSpring(1, PRESENT_SPRING);
  }, [visible, presented]);

  const close = useCallback(() => {
    Keyboard.dismiss();
    presented.value = withTiming(0, { duration: 200 }, (finished) => {
      if (finished) runOnJS(onClose)();
    });
  }, [presented, onClose]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: presented.value }));
  const slideDistance = (slideH || SLIDE_FALLBACK) + 80;
  const sheetStyle = useAnimatedStyle(() => ({
    paddingBottom: sheetBottomPadding(keyboard.height.value, insetBottom),
    // Adding the keyboard to the slide distance keeps the sheet fully
    // offscreen at progress 0 even while the keyboard is already rising.
    transform: [
      { translateY: (1 - presented.value) * (slideDistance + keyboard.height.value) },
    ],
  }));

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={close}>
      <View style={styles.flexEnd}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable style={styles.flex} accessibilityLabel="きろくを閉じる" onPress={close} />
        </Animated.View>
        <Animated.View
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            setSlideH((prev) => (prev === 0 ? h : prev));
          }}
          style={[styles.sheet, { backgroundColor: theme.background }, sheetStyle]}>
          <Composer feelingColors={feelingColors} onRequestClose={close} />
        </Animated.View>
      </View>
    </Modal>
  );
}

function Composer({
  feelingColors,
  onRequestClose,
}: {
  feelingColors?: Partial<Record<Feeling, NotionSelectColor | null>>;
  onRequestClose: () => void;
}) {
  const theme = useTheme();
  const envOk = isSupabaseEnvConfigured();

  // Recomputed every render so the sheet targets the new day after midnight.
  const today = new Date();
  const todayKey = toDateKey(today);
  const dateLabel = `${today.getMonth() + 1}/${today.getDate()} (${WEEKDAY_LABELS[today.getDay()]})`;

  const entry = useTodayEntry(todayKey, { enabled: envOk });
  const appendLog = useAppendLog(todayKey);
  const quickState = useQuickState(todayKey);
  const uploadCover = useUploadCover();

  // Fall back to colors learned from this month if the caller has none.
  const currentEntries = useMonthEntries(todayKey.slice(0, 7), { enabled: envOk });
  const colorMap = useMemo(() => {
    if (feelingColors) return feelingColors;
    const m: Partial<Record<Feeling, NotionSelectColor | null>> = {};
    currentEntries.data?.forEach((e) => {
      if (!e.feeling || !FEELINGS.includes(e.feeling as Feeling)) return;
      const key = e.feeling as Feeling;
      if (!(key in m)) m[key] = e.feelingColor;
    });
    return m;
  }, [feelingColors, currentEntries.data]);

  const [text, setText] = useState('');
  const inputRef = useRef<TextInput>(null);
  const [lastSent, setLastSent] = useState<{ time: string; text: string } | null>(null);

  // The send confirmation is a transient glass toast, not a layout row —
  // it floats, then leaves on its own.
  useEffect(() => {
    if (!lastSent) return;
    const timer = setTimeout(() => setLastSent(null), 2200);
    return () => clearTimeout(timer);
  }, [lastSent]);

  // Capture-first: focus as soon as the sheet mounts, so the keyboard rides
  // up together with the sheet's own slide-in — not after it.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const send = useCallback(() => {
    const trimmed = text.trim();
    if (trimmed.length === 0) return;
    const timeLabel = formatTimeLabel(new Date());
    appendLog.mutate({ timeLabel, text: trimmed });
    setLastSent({ time: timeLabel, text: trimmed });
    setText('');
  }, [text, appendLog]);

  const setFeeling = useCallback(
    (feeling: Feeling | null) => {
      quickState.setFeeling.mutate({
        feeling,
        notionPageId: entry.data?.notionPageId ?? null,
      });
    },
    [quickState.setFeeling, entry.data?.notionPageId],
  );

  const toggleHabit = useCallback(
    (key: HabitKey) => {
      quickState.toggleHabit.mutate({
        habits: toggledHabits(entry.data?.habits ?? EMPTY_HABITS, key),
        notionPageId: entry.data?.notionPageId ?? null,
      });
    },
    [quickState.toggleHabit, entry.data],
  );

  // Cover photo shortcut: pick → 16:9 crop → (create page if needed) → upload.
  const [cropSource, setCropSource] = useState<CropSource | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const pickCover = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      quality: 0.7,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setCropSource({ uri: asset.uri, width: asset.width, height: asset.height });
  }, []);
  const handleCropConfirm = useCallback(
    async (rect: CropRect) => {
      if (!cropSource) return;
      setCoverBusy(true);
      try {
        const { manipulateAsync, SaveFormat } = await import('expo-image-manipulator');
        const cropped = await manipulateAsync(cropSource.uri, [{ crop: rect }], {
          compress: 0.8,
          format: SaveFormat.JPEG,
          base64: true,
        });
        if (!cropped.base64) throw new Error('crop produced no data');
        let pageId = entry.data?.notionPageId ?? null;
        if (!pageId) {
          const created = await invokeNotionTodaySave({ notionPageId: null, date: todayKey });
          pageId = created.notionPageId;
        }
        await uploadCover.mutateAsync({
          notionPageId: pageId,
          date: todayKey,
          base64: cropped.base64,
          mimeType: 'image/jpeg',
          filename: 'cover.jpg',
          uri: cropped.uri,
        });
      } finally {
        setCoverBusy(false);
        setCropSource(null);
      }
    },
    [cropSource, entry.data?.notionPageId, todayKey, uploadCover],
  );

  const canSend = text.trim().length > 0 && envOk && !appendLog.isPending;
  const hasCover = Boolean(entry.data?.coverUrl);

  return (
    <View style={styles.composer}>
      <View style={styles.header}>
        <View style={styles.titleGroup}>
          <ThemedText type="subtitle">今日</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {dateLabel}
          </ThemedText>
        </View>
        {/* Glass actions, matching the calendar chrome above the sheet. */}
        <View style={styles.headerActions}>
          <GlassView
            glassEffectStyle="regular"
            isInteractive
            style={[
              styles.coverGlass,
              !glassOk && {
                backgroundColor: hasCover ? theme.accentSoft : theme.backgroundElement,
              },
            ]}>
            <Pressable
              onPress={pickCover}
              disabled={!envOk || coverBusy}
              accessibilityRole="button"
              accessibilityLabel="今日のカバー写真を選ぶ"
              style={styles.coverBtnInner}>
              {coverBusy ? (
                <ActivityIndicator size="small" color={theme.accent} />
              ) : (
                <>
                  <Camera
                    size={15}
                    color={hasCover ? theme.accent : theme.textSecondary}
                    strokeWidth={1.8}
                  />
                  {hasCover && <Check size={13} color={theme.accent} strokeWidth={2.5} />}
                </>
              )}
            </Pressable>
          </GlassView>
          <GlassView
            glassEffectStyle="regular"
            isInteractive
            style={[
              styles.closeGlass,
              !glassOk && { backgroundColor: theme.backgroundElement },
            ]}>
            <Pressable
              onPress={onRequestClose}
              accessibilityRole="button"
              accessibilityLabel="閉じる"
              hitSlop={8}
              style={styles.glassBtnInner}>
              <X size={16} color={theme.textSecondary} strokeWidth={2} />
            </Pressable>
          </GlassView>
        </View>
      </View>

      <FeelingPicker
        value={(entry.data?.feeling as Feeling | null) ?? null}
        onChange={setFeeling}
        colorMap={colorMap}
      />
      <HabitChecks value={entry.data?.habits ?? EMPTY_HABITS} onToggle={toggleHabit} />

      {/* Errors persist inline until resolved; success is transient. */}
      {appendLog.error && (
        <View style={styles.feedbackLine}>
          <ThemedText type="small" style={{ color: theme.danger }} numberOfLines={1}>
            送れませんでした: {appendLog.error.message}
          </ThemedText>
        </View>
      )}

      <View style={styles.inputRow}>
        {/* Send confirmation: a glass capsule floating above the input for a
            moment — feedback without claiming a layout row. */}
        {lastSent && !appendLog.error && (
          <View pointerEvents="none" style={styles.toastWrap}>
            <Animated.View
              entering={FadeInDown.duration(180)}
              exiting={FadeOut.duration(220)}>
              <GlassView
                glassEffectStyle="regular"
                style={[
                  styles.toastGlass,
                  !glassOk && { backgroundColor: theme.backgroundElement },
                ]}>
                <View style={styles.toastInner}>
                  <Check size={13} color={theme.accent} strokeWidth={2.5} />
                  <ThemedText type="small" themeColor="textSecondary">
                    {lastSent.time} きろくしました
                  </ThemedText>
                </View>
              </GlassView>
            </Animated.View>
          </View>
        )}
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={setText}
          multiline
          placeholder="今の気持ちを、そのまま。"
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
        />
        <Pressable
          onPress={send}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="ログを送る"
          style={({ pressed }) => [
            styles.sendBtn,
            {
              backgroundColor: canSend ? theme.accent : theme.backgroundSelected,
              opacity: pressed ? 0.7 : 1,
            },
          ]}>
          {appendLog.isPending ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <ArrowUp size={18} color="#ffffff" strokeWidth={2.5} />
          )}
        </Pressable>
      </View>

      <CoverCropModal
        source={cropSource}
        busy={coverBusy}
        onCancel={() => setCropSource(null)}
        onConfirm={handleCropConfirm}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  flexEnd: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  composer: {
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  coverGlass: {
    height: 32,
    borderRadius: 16,
  },
  coverBtnInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: Spacing.three,
  },
  closeGlass: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  glassBtnInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  feedbackLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    height: 16,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  toastWrap: {
    position: 'absolute',
    bottom: '100%',
    left: 0,
    right: 0,
    alignItems: 'center',
    marginBottom: Spacing.two,
    zIndex: 2,
  },
  toastGlass: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  toastInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    height: 32,
    paddingHorizontal: Spacing.three,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two + 3,
    paddingBottom: Spacing.two + 3,
    fontSize: 16,
    lineHeight: 21,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
