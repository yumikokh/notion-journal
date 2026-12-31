import BackgroundTasks
import ExpoModulesCore

/// Lets JavaScript ask iOS for some time while the app isn't open. iOS picks
/// the moment: never before the asked time, often a good while after it.
public final class BackgroundRunModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BackgroundRun")

    Events("onRun")

    // On a launch in the background the work is waiting before JavaScript is.
    OnStartObserving("onRun") {
      Task { @MainActor in BackgroundRunner.shared.attach(self) }
    }

    /// Replaces an earlier request. False when iOS won't run the app at all,
    /// as with Background App Refresh turned off.
    AsyncFunction("schedule") { (at: Double, needsNetwork: Bool) -> Bool in
      BackgroundRunner.schedule(at: Date(timeIntervalSince1970: at / 1000), needsNetwork: needsNetwork)
    }

    AsyncFunction("cancel") {
      BackgroundRunner.cancel()
    }

    AsyncFunction("finish") {
      BackgroundRunner.shared.finish()
    }.runOnQueue(.main)
  }
}

public final class BackgroundRunAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  // iOS only accepts handlers that are in place when the launch ends.
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    BackgroundRunner.shared.register()
    return true
  }
}

/// Everything here happens on the main queue.
public final class BackgroundRunner {
  public static let shared = BackgroundRunner()

  /// Set by the app delegate (plugins/with-background-start.js).
  public var startJavaScript: (() -> Void)?

  // Also listed in app.json. A refresh is short but may come soon after the
  // asked time; processing waits for an idle phone, usually one charging at
  // night. Whichever comes first does the work.
  private static let refresh = "com.yumikokh.nikki.refresh"
  private static let processing = "com.yumikokh.nikki.processing"

  private weak var module: BackgroundRunModule?
  private var tasks: [BGTask] = []
  private var isRunning = false

  func register() {
    for identifier in [Self.refresh, Self.processing] {
      BGTaskScheduler.shared.register(forTaskWithIdentifier: identifier, using: .main) { [weak self] task in
        self?.begin(task)
      }
    }
  }

  static func schedule(at date: Date, needsNetwork: Bool) -> Bool {
    let processing = BGProcessingTaskRequest(identifier: Self.processing)
    processing.requiresNetworkConnectivity = needsNetwork
    let requests = [BGAppRefreshTaskRequest(identifier: Self.refresh), processing]
    // Both are submitted even when the first one is turned down.
    return requests.map { request in
      request.earliestBeginDate = date
      do {
        try BGTaskScheduler.shared.submit(request)
        return true
      } catch {
        log.warn("BackgroundRun: \(request.identifier) was not accepted: \(error)")
        return false
      }
    }.contains(true)
  }

  static func cancel() {
    BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: refresh)
    BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: processing)
  }

  func attach(_ module: BackgroundRunModule) {
    self.module = module
    // A new listener means JavaScript started over; what ran before is gone.
    isRunning = false
    runIfReady()
  }

  private func begin(_ task: BGTask) {
    tasks.append(task)
    task.expirationHandler = { [weak self] in
      DispatchQueue.main.async { self?.giveUp(task) }
    }
    if module == nil { startJavaScript?() }
    runIfReady()
  }

  private func runIfReady() {
    guard let module, !tasks.isEmpty, !isRunning else { return }
    isRunning = true
    module.sendEvent("onRun")
  }

  func finish() {
    isRunning = false
    tasks.forEach { $0.setTaskCompleted(success: true) }
    tasks = []
  }

  /// Time is up. JavaScript is paused with the app and goes on when it returns.
  private func giveUp(_ task: BGTask) {
    guard tasks.contains(where: { $0 === task }) else { return }
    tasks.removeAll { $0 === task }
    task.setTaskCompleted(success: false)
  }
}
