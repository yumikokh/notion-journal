import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { GlassSheet } from '@/components/glass-sheet';
import { PillButton } from '@/components/pill-button';
import { Spacing } from '@/constants/theme';

type WheelSheetProps = {
  visible: boolean;
  title: string;
  /** Confirm button label, e.g. この週へ. */
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  /** Wheel column(s) — layout is the caller's business. */
  children: ReactNode;
};

/**
 * The one bottom-sheet picker shell shared by every "jump to ..." UI
 * (weeks on Reflect, months on the journal list) so they stay identical.
 */
export function WheelSheet({
  visible,
  title,
  confirmLabel,
  onConfirm,
  onClose,
  children,
}: WheelSheetProps) {
  return (
    <GlassSheet visible={visible} title={title} onClose={onClose}>
      {children}
      <PillButton
        onGlass
        label={confirmLabel}
        onPress={() => {
          // The jump lands behind the sheet while it animates out.
          onConfirm();
          onClose();
        }}
        style={styles.confirm}
      />
    </GlassSheet>
  );
}

const styles = StyleSheet.create({
  confirm: {
    marginHorizontal: Spacing.four,
  },
});
