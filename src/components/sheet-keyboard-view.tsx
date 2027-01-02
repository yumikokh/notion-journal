import { useState, type PropsWithChildren } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * Fills a page sheet and keeps its bottom edge above the keyboard.
 *
 * KeyboardAvoidingView compares its own frame with the keyboard's position on
 * the screen, but a page sheet starts below the top of the screen. Without
 * that gap as an offset, the same height stays hidden under the keyboard.
 */
export function SheetKeyboardView({ children }: PropsWithChildren) {
  const window = useWindowDimensions();
  const [sheetHeight, setSheetHeight] = useState(window.height);

  return (
    <View
      testID="sheet"
      style={styles.flex}
      onLayout={(event) => setSheetHeight(event.nativeEvent.layout.height)}>
      <SafeAreaView style={styles.flex} edges={['bottom']}>
        <KeyboardAvoidingView
          testID="sheet-keyboard"
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Math.max(window.height - sheetHeight, 0)}>
          {children}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
});
