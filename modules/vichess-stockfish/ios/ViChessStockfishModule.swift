import ExpoModulesCore

/// Exposes the embedded Stockfish engine to JavaScript.
///
/// JS calls `start()` once, then `send("uci")`, `send("go depth 20")`, ... and
/// listens to the `onOutput` event, whose `data` field holds one or more engine
/// output lines separated by "\n".
public class ViChessStockfishModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ViChessStockfish")

    Events("onOutput")

    OnCreate {
      StockfishOutputPump.shared.attach(self)
    }

    OnDestroy {
      StockfishOutputPump.shared.detach(self)
    }

    AsyncFunction("start") { () -> [String: Any] in
      guard let path = StockfishResources.networkPath() else {
        throw Exception(
          name: "ERR_STOCKFISH_NETWORK_MISSING",
          description: "The Stockfish neural network (.nnue) is missing from the app bundle. Run `npm run fetch-nnue` before building."
        )
      }
      if let error = VCStockfishBridge.start(withNetworkPath: path) {
        throw Exception(name: "ERR_STOCKFISH_START", description: error)
      }
      StockfishOutputPump.shared.startIfNeeded()
      return [
        "networkPath": path,
        "hardwareConcurrency": VCStockfishBridge.hardwareConcurrency(),
        "physicalMemoryMB": Int(ProcessInfo.processInfo.physicalMemory / (1024 * 1024)),
      ]
    }

    Function("send") { (command: String) in
      VCStockfishBridge.send(command)
    }

    Function("isRunning") { () -> Bool in
      return VCStockfishBridge.isRunning()
    }
  }

  fileprivate func emit(_ data: String) {
    sendEvent("onOutput", ["data": data])
  }
}

/// A single reader thread for the whole process. The engine outlives JS reloads,
/// so output is always delivered to the module instance that is alive now.
final class StockfishOutputPump {
  static let shared = StockfishOutputPump()

  private let lock = NSLock()
  private weak var module: ViChessStockfishModule?
  private var started = false

  func attach(_ module: ViChessStockfishModule) {
    lock.lock()
    self.module = module
    lock.unlock()
  }

  func detach(_ module: ViChessStockfishModule) {
    lock.lock()
    if self.module === module {
      self.module = nil
    }
    lock.unlock()
  }

  func startIfNeeded() {
    lock.lock()
    defer { lock.unlock() }
    if started {
      return
    }
    started = true
    let thread = Thread { [weak self] in
      while let data = VCStockfishBridge.readLines() {
        guard let self else { return }
        self.lock.lock()
        let target = self.module
        self.lock.unlock()
        target?.emit(data)
      }
    }
    thread.name = "ViChessStockfishOutput"
    thread.qualityOfService = .userInitiated
    thread.start()
  }
}

enum StockfishResources {
  static func networkPath() -> String? {
    var bundles: [Bundle] = [Bundle.main, Bundle(for: ViChessStockfishModule.self)]
    for bundle in [Bundle.main, Bundle(for: ViChessStockfishModule.self)] {
      if let urls = bundle.urls(forResourcesWithExtension: "bundle", subdirectory: nil) {
        bundles.append(contentsOf: urls.compactMap { Bundle(url: $0) })
      }
    }
    for bundle in bundles {
      if let path = bundle.paths(forResourcesOfType: "nnue", inDirectory: nil).first {
        return path
      }
      if let path = bundle.paths(forResourcesOfType: "nnue", inDirectory: "nnue").first {
        return path
      }
    }
    return nil
  }
}
