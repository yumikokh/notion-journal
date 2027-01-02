import { useMemo, useState } from 'react';
import { FlatList, Modal, StyleSheet, View } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { addDays, parseDateKey, toDateKey } from '@/lib/date';

import { DayPage } from './day-page';

/** How far the days can be swiped from the one that was opened. */
const DAYS_EACH_WAY = 366;

type DayDrawerProps = {
  /** Date key (YYYY-MM-DD) of the day to open. `null` closes the drawer. */
  date: string | null;
  onClose: () => void;
};

/** One day from the calendar, as an iOS page sheet. Swiping sideways turns to the next. */
export function DayDrawer({ date, onClose }: DayDrawerProps) {
  return (
    <Modal
      visible={date !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      {/* A link may open another day while the sheet is up. */}
      {date !== null && <DayPager key={date} start={date} onClose={onClose} />}
    </Modal>
  );
}

function DayPager({ start, onClose }: { start: string; onClose: () => void }) {
  const days = useMemo(() => {
    const first = addDays(parseDateKey(start), -DAYS_EACH_WAY);
    return Array.from({ length: DAYS_EACH_WAY * 2 + 1 }, (_, i) => toDateKey(addDays(first, i)));
  }, [start]);
  const [current, setCurrent] = useState(start);
  const [width, setWidth] = useState(0);
  const [drafting, setDrafting] = useState(false);

  return (
    <ThemedView
      style={styles.flex}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {width > 0 && (
        <FlatList
          horizontal
          pagingEnabled
          data={days}
          extraData={current}
          keyExtractor={(date) => date}
          initialScrollIndex={DAYS_EACH_WAY}
          getItemLayout={(_, index) => ({ index, length: width, offset: width * index })}
          // The day itself, and the ones a swipe brings in.
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          windowSize={3}
          // A page far enough away is gone, with what was being written on it.
          scrollEnabled={!drafting}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={({ nativeEvent }) =>
            setCurrent(days[Math.round(nativeEvent.contentOffset.x / width)] ?? start)
          }
          renderItem={({ item }) => (
            <View style={{ width }} accessibilityElementsHidden={item !== current}>
              <DayPage
                date={item}
                active={item === current}
                onDraftChange={setDrafting}
                onClose={onClose}
              />
            </View>
          )}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
});
