const { withAppDelegate, withInfoPlist } = require('expo/config-plugins');

/**
 * iOS 27 stops apps built with its SDK at launch unless they use the
 * scene-based life cycle. Expo does so from SDK 58; this brings the same
 * arrangement to SDK 56 (modeled on SDK 58's ExpoAppSceneDelegate).
 *
 * DELETE this plugin when upgrading to SDK 58 or later.
 */

const START = /#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\([\s\S]*?\)\n#endif\n/;

const SCENE_DELEGATE = `
// Added by plugins/with-scene-delegate.js
@objc(SceneDelegate)
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  private var appDelegate: AppDelegate? {
    UIApplication.shared.delegate as? AppDelegate
  }

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene, let appDelegate else { return }
    let window = UIWindow(windowScene: windowScene)
    self.window = window
    // Expo modules look for the window here.
    appDelegate.window = window

    // A link that starts the app arrives here instead of in the launch
    // options, which is where React Native's getInitialURL() reads it.
    let url = connectionOptions.urlContexts.first?.url
    appDelegate.reactNativeFactory?.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: url.map { [UIApplication.LaunchOptionsKey.url: $0] })
    if let url { open(url) }
    connectionOptions.userActivities.forEach { self.scene(scene, continue: $0) }
  }

  func sceneDidDisconnect(_ scene: UIScene) {
    window = nil
  }

  // UIKit no longer tells the app delegate about the events below, but Expo
  // modules listen for them there.

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    URLContexts.forEach { open($0.url) }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = appDelegate?.application(
      UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
  }

  func sceneDidBecomeActive(_ scene: UIScene) {
    appDelegate?.applicationDidBecomeActive(UIApplication.shared)
  }

  func sceneWillResignActive(_ scene: UIScene) {
    appDelegate?.applicationWillResignActive(UIApplication.shared)
  }

  func sceneWillEnterForeground(_ scene: UIScene) {
    appDelegate?.applicationWillEnterForeground(UIApplication.shared)
  }

  func sceneDidEnterBackground(_ scene: UIScene) {
    appDelegate?.applicationDidEnterBackground(UIApplication.shared)
  }

  private func open(_ url: URL) {
    _ = appDelegate?.application(UIApplication.shared, open: url, options: [:])
  }
}
`;

function adoptScenes(source) {
  if (source.includes('class SceneDelegate')) return source;
  if (!START.test(source)) {
    throw new Error('with-scene-delegate: the AppDelegate template changed; is this plugin still needed?');
  }
  return (
    source.replace(START, '    // SceneDelegate creates the window and starts React Native.\n') +
    SCENE_DELEGATE
  );
}

module.exports = (config) => {
  config = withAppDelegate(config, (result) => {
    result.modResults.contents = adoptScenes(result.modResults.contents);
    return result;
  });
  return withInfoPlist(config, (result) => {
    result.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: 'SceneDelegate',
          },
        ],
      },
    };
    return result;
  });
};
