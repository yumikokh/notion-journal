import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Liquid glass needs iOS 26+; older systems get solid-color fallbacks. */
const glassOk = isLiquidGlassAvailable();

/** Further than any of these sheets is tall, so they start out of sight. */
const TRAVEL = 680;

type GlassSheetProps = {
  visible: boolean;
  title: string;
  onClose: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * A panel of glass floating above the bottom edge, over a screen that stays
 * visible behind it. For quick choices; anything longer gets a page sheet.
 *
 * RN's Modal animates its whole content — with `slide` the dim overlay rises
 * together with the sheet — so this animates by hand: the overlay fades and
 * the panel slides. The panel never fades, because glass inside a
 * see-through view stops rendering.
 */
export function GlassSheet({ visible, title, onClose, contentStyle, children }: GlassSheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // Lazy useState (not useRef.current) keeps the lint's ref rules happy.
  const [anim] = useState(() => new Animated.Value(0));
  // Keep the modal mounted while the exit animation plays.
  const [rendered, setRendered] = useState(visible);

  useEffect(() => {
    if (visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing mount state with the controlled `visible` prop is the subscription pattern.
      setRendered(true);
      Animated.spring(anim, {
        toValue: 1,
        stiffness: 260,
        damping: 30,
        mass: 0.9,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(
        // Opened again meanwhile: this exit was cut short.
        ({ finished }) => finished && setRendered(false),
      );
    }
  }, [visible, anim]);

  if (!rendered) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View
        style={[
          styles.overlay,
          {
            opacity: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 1],
              extrapolate: 'clamp',
            }),
          },
        ]}>
        <Pressable
          style={styles.flex}
          accessibilityRole="button"
          accessibilityLabel={`${title}を閉じる`}
          onPress={onClose}
        />
      </Animated.View>
      <KeyboardAvoidingView style={styles.flex} behavior="padding" pointerEvents="box-none">
        <View
          style={[styles.container, { paddingBottom: Math.max(insets.bottom, Spacing.two) }]}
          pointerEvents="box-none">
          <Animated.View
            style={{
              transform: [
                {
                  translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [TRAVEL, 0] }),
                },
              ],
            }}>
            <GlassView
              glassEffectStyle="regular"
              style={[styles.panel, !glassOk && { backgroundColor: theme.background }]}>
              <View style={[styles.content, contentStyle]}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.title}>
                  {title}
                </ThemedText>
                {children}
              </View>
            </GlassView>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    // Strong enough that the panel clearly floats in front.
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  container: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.two,
  },
  panel: {
    borderRadius: 34,
    borderCurve: 'continuous',
  },
  content: {
    paddingTop: 20,
    paddingBottom: Spacing.four,
    gap: Spacing.three,
  },
  title: {
    textAlign: 'center',
  },
});
