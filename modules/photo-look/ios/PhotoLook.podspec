Pod::Spec.new do |s|
  s.name           = 'PhotoLook'
  s.version        = '1.0.0'
  s.summary        = 'Brightness and colors of a photo'
  s.license        = 'UNLICENSED'
  s.author         = 'Nikki'
  s.homepage       = 'https://github.com/yumikokh/notion-journal'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreImage'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
