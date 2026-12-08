package expo.modules.vichessstockfish

import android.app.ActivityManager
import android.content.Context
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.lang.ref.WeakReference

class NetworkMissingException :
  CodedException(
    "ERR_STOCKFISH_NETWORK_MISSING",
    "The Stockfish neural network (.nnue) is missing from the app. Run `npm run fetch-nnue` before building.",
    null
  )

class EngineStartException(message: String) :
  CodedException("ERR_STOCKFISH_START", message, null)

/**
 * Exposes the embedded Stockfish engine to JavaScript. JS calls start() once,
 * then send("uci"), send("go depth 20")... and listens to `onOutput`, whose
 * `data` holds one or more engine output lines separated by "\n".
 */
class ViChessStockfishModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ViChessStockfish")

    Events("onOutput")

    OnCreate {
      OutputPump.attach(this@ViChessStockfishModule)
    }

    OnDestroy {
      OutputPump.detach(this@ViChessStockfishModule)
    }

    AsyncFunction("start") {
      val context = appContext.reactContext ?: throw EngineStartException("React context is not available")
      val network = NetworkInstaller.install(context) ?: throw NetworkMissingException()
      val error = StockfishNative.nativeStart(network.absolutePath)
      if (error != null) {
        throw EngineStartException(error)
      }
      OutputPump.startIfNeeded()
      val memory = ActivityManager.MemoryInfo()
      (context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager)?.getMemoryInfo(memory)
      mapOf(
        "networkPath" to network.absolutePath,
        "hardwareConcurrency" to StockfishNative.nativeHardwareConcurrency(),
        "physicalMemoryMB" to (memory.totalMem / (1024L * 1024L)).toInt()
      )
    }

    Function("send") { command: String ->
      StockfishNative.nativeSend(command)
    }

    Function("isRunning") {
      StockfishNative.nativeIsRunning()
    }
  }

  internal fun emit(data: String) {
    try {
      if (!appContext.hasActiveReactInstance) {
        return
      }
      sendEvent("onOutput", mapOf("data" to data))
    } catch (_: Throwable) {
      // The JS runtime is reloading; the next module instance takes over.
    }
  }
}

/**
 * One reader thread for the whole process. The engine outlives JS reloads, so
 * output always goes to the module instance that is currently alive.
 */
internal object OutputPump {
  @Volatile private var module: WeakReference<ViChessStockfishModule>? = null
  private var thread: Thread? = null

  fun attach(target: ViChessStockfishModule) {
    module = WeakReference(target)
  }

  fun detach(target: ViChessStockfishModule) {
    if (module?.get() === target) {
      module = null
    }
  }

  @Synchronized
  fun startIfNeeded() {
    if (thread != null) {
      return
    }
    thread = Thread({
      while (true) {
        val data = StockfishNative.nativeReadLines() ?: break
        module?.get()?.emit(data)
      }
    }, "ViChessStockfishOutput").apply {
      isDaemon = true
      start()
    }
  }
}

/**
 * Stockfish loads its network from a real file, so the bundled asset is copied
 * to internal storage once. Networks are named by their hash, so a file with
 * the same name always has the same content.
 */
internal object NetworkInstaller {
  private const val ASSET_DIR = "nnue"
  private const val MIN_SIZE = 1024L * 1024L

  @Synchronized
  fun install(context: Context): File? {
    val assets = context.assets
    val name = assets.list(ASSET_DIR)?.firstOrNull { it.endsWith(".nnue") } ?: return null
    val dir = File(context.filesDir, ASSET_DIR).apply { mkdirs() }
    val target = File(dir, name)
    if (target.isFile && target.length() > MIN_SIZE) {
      return target
    }
    // Drop networks of older engine versions and half-copied files.
    dir.listFiles()?.forEach { if (it.name != name) it.delete() }
    val temp = File(dir, "$name.part")
    assets.open("$ASSET_DIR/$name").use { input ->
      FileOutputStream(temp).use { output -> input.copyTo(output, 1 shl 20) }
    }
    if (temp.length() <= MIN_SIZE || !temp.renameTo(target)) {
      temp.delete()
      return null
    }
    return target
  }
}
