import { Host, Slider } from '@expo/ui/swift-ui';
import { accessibilityLabel, disabled, tint } from '@expo/ui/swift-ui/modifiers';
import { Image } from 'expo-image';
import { RotateCcwSquare, Sun, SunDim } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { GlassIconButton } from '@/components/glass-icon-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { COVER_FILTERS, MAX_LIGHT } from '@/features/journal/cover-look';
import type { useCoverLook } from '@/features/journal/use-cover-look';
import { canChangeLook } from '@/lib/photo-look';

const ICON_COLOR = 'rgba(255,255,255,0.7)';

type Props = {
  /** Quarter turns to the left. */
  turns: number;
  onTurn: () => void;
  look: ReturnType<typeof useCoverLook>;
};

/** What can be done to a cover besides cropping it. For a dark ground. */
export function CoverLookControls({ turns, onTurn, look }: Props) {
  const { filter, setFilter, light, setLight, samples, enabled } = look;
  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <GlassIconButton onDark icon={RotateCcwSquare} label="左に90度回す" onPress={onTurn} />
        {canChangeLook && (
          <>
            <SunDim size={18} color={ICON_COLOR} />
            <Host
              style={styles.slider}
              matchContents={{ vertical: true }}
              colorScheme="dark"
              ignoreSafeArea="all">
              <Slider
                value={light}
                min={-MAX_LIGHT}
                max={MAX_LIGHT}
                onValueChange={setLight}
                modifiers={[accessibilityLabel('明るさ'), tint('#ffffff'), disabled(!enabled)]}
              />
            </Host>
            <Sun size={20} color={ICON_COLOR} />
          </>
        )}
      </View>
      {canChangeLook && (
        <View style={styles.filters}>
          {COVER_FILTERS.map(({ key, label }) => {
            const selected = key === filter;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                disabled={!enabled}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: !enabled }}
                accessibilityLabel={label}
                style={({ pressed }) => [styles.filter, pressed && { opacity: 0.7 }]}>
                <View style={[styles.sampleFrame, selected && styles.selected]}>
                  <Image
                    source={samples[key]}
                    style={[styles.sample, { transform: [{ rotate: `${-90 * turns}deg` }] }]}
                    contentFit="cover"
                  />
                </View>
                <ThemedText style={[styles.label, selected && styles.selectedLabel]}>
                  {label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  slider: {
    flex: 1,
  },
  filters: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  filter: {
    alignItems: 'center',
    gap: 4,
  },
  sampleFrame: {
    padding: 2,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  selected: {
    borderColor: '#ffffff',
  },
  sample: {
    width: 52,
    height: 52,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  label: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 11,
    lineHeight: 14,
  },
  selectedLabel: {
    color: '#ffffff',
    fontWeight: '600',
  },
});
