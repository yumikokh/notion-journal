import { AppRegistry } from 'react-native';

import { onBackgroundRun } from '@/lib/background-run';

import { syncAutoSummary } from './sync';

// The empty screen of plugins/with-background-start.js.
AppRegistry.registerComponent('background', () => () => null);

onBackgroundRun(syncAutoSummary);
