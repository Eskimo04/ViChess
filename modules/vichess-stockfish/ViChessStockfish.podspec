Pod::Spec.new do |s|
  s.name           = 'ViChessStockfish'
  s.version        = '1.0.0'
  s.summary        = 'Stockfish chess engine embedded in ViChess'
  s.description    = 'Runs the Stockfish UCI engine (GPL-3.0) inside the app process, with the NNUE network bundled for offline analysis.'
  s.license        = { :type => 'GPL-3.0-or-later' }
  s.author         = 'ViChess contributors'
  s.homepage       = 'https://github.com/official-stockfish/Stockfish'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/official-stockfish/Stockfish.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = 'ios/**/*.{h,m,mm,swift}', 'cpp/*.{h,cpp}', 'cpp/stockfish/**/*.{h,cpp}'
  s.public_header_files = 'ios/VCStockfishBridge.h'
  s.resources = ['nnue-assets/nnue/*.nnue']

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++17',
    'CLANG_CXX_LIBRARY' => 'libc++',
    # Stockfish is only fast with full optimisation, even in Debug builds.
    'GCC_OPTIMIZATION_LEVEL' => '3',
    # Stockfish has headers named memory.h, thread.h, types.h ... header maps
    # would let them shadow system headers, so only relative includes are used.
    'USE_HEADERMAP' => 'NO',
    'OTHER_CPLUSPLUSFLAGS' => '$(inherited) -include "$(PODS_TARGET_SRCROOT)/cpp/vichess_config.h" -fconstexpr-steps=500000000 -funroll-loops -Wno-shorten-64-to-32 -Wno-comma',
    'GCC_WARN_INHIBIT_ALL_WARNINGS' => 'YES',
  }
end
