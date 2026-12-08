package expo.modules.vichessstockfish

/** JNI entry points of libvichess_stockfish.so (see src/main/cpp/jni_bridge.cpp). */
object StockfishNative {
  init {
    System.loadLibrary("vichess_stockfish")
  }

  /** Starts the engine once. Returns null on success or an error message. */
  @JvmStatic external fun nativeStart(networkPath: String): String?

  @JvmStatic external fun nativeSend(command: String)

  /** Blocks until output is available. Returns null once the engine stopped. */
  @JvmStatic external fun nativeReadLines(): String?

  @JvmStatic external fun nativeIsRunning(): Boolean

  @JvmStatic external fun nativeHardwareConcurrency(): Int
}
