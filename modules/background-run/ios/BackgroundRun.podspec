Pod::Spec.new do |s|
  s.name           = 'BackgroundRun'
  s.version        = '1.0.0'
  s.summary        = 'Runs JavaScript while the app is not open'
  s.license        = 'UNLICENSED'
  s.author         = 'Nikki'
  s.homepage       = 'https://github.com/yumikokh/notion-journal'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'BackgroundTasks'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
