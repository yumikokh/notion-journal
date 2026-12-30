const { withPodfile } = require('expo/config-plugins');

const ANCHOR = 'post_install do |installer|\n';
const TAG = '# with-pod-deployment-target';

/**
 * Some pods still declare a minimum iOS below what current Xcode can build
 * (15.0 as of Xcode 27), which fails the whole build. Raise those to the
 * app's own minimum; pods that already ask for more keep their value.
 */
const SNIPPET = `    ${TAG}
    app_target = Gem::Version.new(podfile_properties['ios.deploymentTarget'] || '16.4')
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |config|
        current = config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        next if current && Gem::Version.new(current) >= app_target
        config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = app_target.to_s
      end
    end
`;

function raisePodTargets(podfile) {
  if (podfile.includes(TAG)) return podfile;
  if (!podfile.includes(ANCHOR)) throw new Error('post_install not found in the Podfile');
  return podfile.replace(ANCHOR, () => ANCHOR + SNIPPET);
}

module.exports = (config) =>
  withPodfile(config, (result) => {
    result.modResults.contents = raisePodTargets(result.modResults.contents);
    return result;
  });
