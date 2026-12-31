Pod::Spec.new do |s|
  s.name           = 'OnDeviceAi'
  s.version        = '1.0.0'
  s.summary        = "Text generation with Apple's on-device model"
  s.license        = 'UNLICENSED'
  s.author         = 'Nikki'
  s.homepage       = 'https://github.com/yumikokh/notion-journal'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # iOS 26 and later only; the app still has to launch on older versions.
  s.weak_frameworks = 'FoundationModels'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
