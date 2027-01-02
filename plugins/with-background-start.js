const { withAppDelegate } = require('expo/config-plugins');

/**
 * With scenes (see with-scene-delegate.js), React Native starts when a screen
 * appears. iOS launches the app without one for background work, so
 * modules/background-run needs another way to get JavaScript going.
 *
 * It goes through startReactNative() like a normal launch, because that is
 * where expo-updates picks the bundle; it needs a window to exist for that.
 * "background" is registered in index.ts and draws nothing. When the user
 * opens the app later, the scene adds the real screen to the same runtime.
 */

const FACTORY = '    reactNativeFactory = factory\n';
const TAG = '// Added by plugins/with-background-start.js';

const START = `
${TAG}
extension AppDelegate {
  func startWithoutScreen() {
    guard window == nil else { return }
    let window = UIWindow(frame: UIScreen.main.bounds)
    self.window = window
    reactNativeFactory?.startReactNative(withModuleName: "background", in: window, launchOptions: nil)
  }
}
`;

function addBackgroundStart(source) {
  if (source.includes(TAG)) return source;
  if (!source.includes(FACTORY)) {
    throw new Error('with-background-start: the AppDelegate template changed');
  }
  return (
    `internal import BackgroundRun\n${source}`.replace(
      FACTORY,
      () =>
        `${FACTORY}    BackgroundRunner.shared.startJavaScript = { [weak self] in self?.startWithoutScreen() }\n`,
    ) + START
  );
}

module.exports = (config) =>
  withAppDelegate(config, (result) => {
    result.modResults.contents = addBackgroundStart(result.modResults.contents);
    return result;
  });
