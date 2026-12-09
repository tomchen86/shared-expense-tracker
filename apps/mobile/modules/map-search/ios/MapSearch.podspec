Pod::Spec.new do |s|
  s.name           = 'MapSearch'
  s.version        = '0.0.0'
  s.summary        = 'Searches Apple Maps for places by name, without the phone\'s location'
  s.description    = s.summary
  s.license        = 'UNLICENSED'
  s.author         = 'tomchen86'
  s.homepage       = 'https://github.com/tomchen86/shared-expense-tracker'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MapKit'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
