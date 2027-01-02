import { DatePicker, Host } from '@expo/ui/swift-ui';
import { datePickerStyle } from '@expo/ui/swift-ui/modifiers';

const TIME_RE = /^(\d{1,2}):(\d{2})$/;

function hhmmToDate(hhmm: string): Date {
  const m = TIME_RE.exec(hhmm);
  const h = m ? Number(m[1]) : 0;
  const min = m ? Number(m[2]) : 0;
  const d = new Date();
  d.setHours(h, min, 0, 0);
  return d;
}

function dateToHhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

type TimeInlineProps = {
  /** "HH:MM" */
  hhmm: string;
  onChange: (next: string) => void;
};

/**
 * Time picker for the end of a settings row.
 *
 * We bypass `@expo/ui/community/datetime-picker`'s wrapper because it
 * pins `matchContents={{ vertical: true }}` on its `Host`, which leaves
 * horizontal sizing to flexbox and collapses the picker to zero width
 * inside a `space-between` row — taps then have no hit target. By driving
 * `Host` directly we can match both axes to the SwiftUI compact button
 * so the tap area is exactly the rendered chip.
 *
 * A picker created below the visible part of a scroll view counts as being
 * under the home indicator; without `ignoreSafeArea` it would be drawn above
 * its row, and stay there.
 */
export function TimeInline({ hhmm, onChange }: TimeInlineProps) {
  return (
    <Host matchContents ignoreSafeArea="all">
      <DatePicker
        selection={hhmmToDate(hhmm)}
        displayedComponents={['hourAndMinute']}
        onDateChange={(d: Date) => onChange(dateToHhmm(d))}
        modifiers={[datePickerStyle('compact')]}
      />
    </Host>
  );
}
