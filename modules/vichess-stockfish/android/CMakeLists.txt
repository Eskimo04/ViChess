cmake_minimum_required(VERSION 3.22.1)
project(vichess_stockfish CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(NOT DEFINED VICHESS_NATIVE_ROOT)
  set(VICHESS_NATIVE_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/..")
endif()

set(SF_DIR "${VICHESS_NATIVE_ROOT}/cpp/stockfish")

file(GLOB_RECURSE SF_SOURCES CONFIGURE_DEPENDS "${SF_DIR}/*.cpp")

add_library(vichess_stockfish SHARED
  ${SF_SOURCES}
  "${VICHESS_NATIVE_ROOT}/cpp/vichess_bridge.cpp"
  "${CMAKE_CURRENT_SOURCE_DIR}/src/main/cpp/jni_bridge.cpp"
)

# vichess_config.h holds the per-architecture Stockfish defines.
target_compile_options(vichess_stockfish PRIVATE
  -include "${VICHESS_NATIVE_ROOT}/cpp/vichess_config.h"
  -O3
  -funroll-loops
  -fconstexpr-steps=500000000
  -Wno-everything
)

if(ANDROID_ABI STREQUAL "x86_64" OR ANDROID_ABI STREQUAL "x86")
  target_compile_options(vichess_stockfish PRIVATE -msse4.1 -mssse3 -msse3 -msse2 -mpopcnt)
elseif(ANDROID_ABI STREQUAL "armeabi-v7a")
  target_compile_options(vichess_stockfish PRIVATE -mfpu=neon)
endif()

find_library(log-lib log)
target_link_libraries(vichess_stockfish ${log-lib})
if(ANDROID_ABI STREQUAL "armeabi-v7a" OR ANDROID_ABI STREQUAL "x86")
  target_link_libraries(vichess_stockfish atomic)
endif()
