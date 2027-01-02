import { Stack } from 'expo-router';
import { useDeferredValue, useState } from 'react';

import { SearchResults } from '../components/search-results';

/** The search tab. The field is the system's own. */
export function SearchScreen() {
  const [query, setQuery] = useState('');
  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: '日記の本文を検索',
            // Left to itself, iOS 27 wants to put the field in the tab bar and
            // then shows none at all.
            placement: 'stacked',
            hideWhenScrolling: false,
            // The title makes room while typing.
            hideNavigationBar: true,
            obscureBackground: false,
            onChangeText: (event) => setQuery(event.nativeEvent.text),
            onCancelButtonPress: () => setQuery(''),
          },
        }}
      />
      {/* Typing comes first; the results follow when there is time. */}
      <SearchResults query={useDeferredValue(query)} />
    </>
  );
}
