import { expect, it, jest } from '@jest/globals';
import { Dimensions, Text } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { SheetKeyboardView } from './sheet-keyboard-view';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

it('makes up for the gap between the top of the screen and the sheet', () => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      <SheetKeyboardView>
        <Text>body</Text>
      </SheetKeyboardView>,
    );
  });
  const find = (testID: string) => renderer.root.findAll((node) => node.props.testID === testID)[0];
  expect(find('sheet-keyboard').props.keyboardVerticalOffset).toBe(0);

  const height = Dimensions.get('window').height - 62;
  act(() => find('sheet').props.onLayout({ nativeEvent: { layout: { height } } }));
  expect(find('sheet-keyboard').props.keyboardVerticalOffset).toBe(62);
});
