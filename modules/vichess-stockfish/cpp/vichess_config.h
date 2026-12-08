// Force-included (-include) in every C++ translation unit of the native module.
// It mirrors the Stockfish Makefile settings for the architectures ViChess ships:
//   arm64 (iPhone, most Android phones)  -> ARCH=armv8
//   x86_64 (Android emulator)            -> ARCH=x86-64-sse41-popcnt
//   armv7 / x86 (old 32-bit Android)     -> ARCH=armv7-neon / x86-32-sse41-popcnt
#pragma once

#define VICHESS_EMBEDDED 1
#define NNUE_EMBEDDING_OFF 1

#ifndef NDEBUG
    #define NDEBUG 1
#endif

#if defined(__aarch64__) || defined(__arm64__)
    #define IS_64BIT 1
    #define USE_POPCNT 1
    #define USE_NEON 8
#elif defined(__x86_64__)
    #define IS_64BIT 1
    #define USE_POPCNT 1
    #define USE_SSE41 1
    #define USE_SSSE3 1
    #define USE_SSE2 1
#elif defined(__arm__)
    #define USE_POPCNT 1
    #define USE_NEON 7
#elif defined(__i386__)
    #define USE_POPCNT 1
    #define USE_SSE41 1
    #define USE_SSSE3 1
    #define USE_SSE2 1
#endif
