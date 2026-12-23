Pod::Spec.new do |s|
  s.name           = 'SystemLocales'
  s.version        = '0.0.0'
  s.summary        = 'The language selected for the app, the one the system\'s settings show'
  s.description    = s.summary
  s.license        = 'UNLICENSED'
  s.author         = 'tomchen86'
  s.homepage       = 'https://github.com/tomchen86/shared-expense-tracker'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
