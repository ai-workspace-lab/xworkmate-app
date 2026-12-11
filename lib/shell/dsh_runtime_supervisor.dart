import 'dart:async';
import 'dart:collection';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'profile_snapshot_manager.dart';

/// Lifecycle phase of the DSH runtime supervised by the thin shell.
enum DshRuntimePhase {
  idle,
  starting,
  ready,
  restarting,
  disconnected,
  error,
  stopped,
}

/// Immutable snapshot of the DSH runtime supervisor state.
@immutable
class DshRuntimeState {
  const DshRuntimeState({
    required this.phase,
    this.endpointUri,
    this.launchToken,
    this.errorMessage,
    this.logs = const <String>[],
    this.restartCount = 0,
    this.pid,
    this.runtimeDir,
    this.userHomeDir,
    this.isSafeMode = false,
    this.recoveryReason,
    this.snapshots = const <ProfileSnapshotSummary>[],
    this.lkgSnapshotId,
    this.uiReadyConfirmed = false,
  });

  const DshRuntimeState.idle() : this(phase: DshRuntimePhase.idle);

  final DshRuntimePhase phase;
  final Uri? endpointUri;

  /// Per-launch loopback token held strictly in memory; omitted from [toString].
  final String? launchToken;

  /// Scrubbed diagnostic message suitable for UI display.
  final String? errorMessage;

  /// Bounded, token-scrubbed ring buffer of recent runtime log lines.
  final List<String> logs;

  final int restartCount;
  final int? pid;
  final String? runtimeDir;
  final String? userHomeDir;

  /// Whether the runtime was started with `--safe-mode`.
  final bool isSafeMode;

  /// Structured reason explaining why recovery UI was entered.
  final String? recoveryReason;

  /// Available profile snapshots sorted newest-first.
  final List<ProfileSnapshotSummary> snapshots;

  /// Active Last Known Good snapshot ID, if captured.
  final String? lkgSnapshotId;

  /// True once the hosted web UI confirms readiness via `reportUiReady`.
  final bool uiReadyConfirmed;

  bool get isReady => phase == DshRuntimePhase.ready && endpointUri != null;

  bool get isBusy =>
      phase == DshRuntimePhase.idle ||
      phase == DshRuntimePhase.starting ||
      phase == DshRuntimePhase.restarting;

  DshRuntimeState copyWith({
    DshRuntimePhase? phase,
    Uri? endpointUri,
    bool clearEndpointUri = false,
    String? launchToken,
    bool clearLaunchToken = false,
    String? errorMessage,
    bool clearErrorMessage = false,
    List<String>? logs,
    int? restartCount,
    int? pid,
    bool clearPid = false,
    String? runtimeDir,
    String? userHomeDir,
    bool? isSafeMode,
    String? recoveryReason,
    bool clearRecoveryReason = false,
    List<ProfileSnapshotSummary>? snapshots,
    String? lkgSnapshotId,
    bool clearLkgSnapshotId = false,
    bool? uiReadyConfirmed,
  }) {
    return DshRuntimeState(
      phase: phase ?? this.phase,
      endpointUri: clearEndpointUri ? null : (endpointUri ?? this.endpointUri),
      launchToken: clearLaunchToken ? null : (launchToken ?? this.launchToken),
      errorMessage: clearErrorMessage
          ? null
          : (errorMessage ?? this.errorMessage),
      logs: logs ?? this.logs,
      restartCount: restartCount ?? this.restartCount,
      pid: clearPid ? null : (pid ?? this.pid),
      runtimeDir: runtimeDir ?? this.runtimeDir,
      userHomeDir: userHomeDir ?? this.userHomeDir,
      isSafeMode: isSafeMode ?? this.isSafeMode,
      recoveryReason: clearRecoveryReason
          ? null
          : (recoveryReason ?? this.recoveryReason),
      snapshots: snapshots ?? this.snapshots,
      lkgSnapshotId: clearLkgSnapshotId
          ? null
          : (lkgSnapshotId ?? this.lkgSnapshotId),
      uiReadyConfirmed: uiReadyConfirmed ?? this.uiReadyConfirmed,
    );
  }

  @override
  String toString() {
    final safeUri = endpointUri == null
        ? null
        : Uri(
            scheme: endpointUri!.scheme,
            host: endpointUri!.host,
            port: endpointUri!.hasPort ? endpointUri!.port : null,
            path: endpointUri!.path,
          );
    return 'DshRuntimeState(phase: $phase, endpointUri: $safeUri, '
        'hasToken: ${launchToken != null && launchToken!.isNotEmpty}, '
        'restartCount: $restartCount, pid: $pid, isSafeMode: $isSafeMode, '
        'uiReadyConfirmed: $uiReadyConfirmed, lkgSnapshotId: $lkgSnapshotId, '
        'errorMessage: $errorMessage)';
  }
}

/// Abstract process handle so [DshRuntimeSupervisor] can be unit-tested
/// deterministically without spawning real OS processes.
abstract interface class DshProcessHandle {
  int get pid;
  Stream<List<int>> get stdout;
  Stream<List<int>> get stderr;
  Future<int> get exitCode;
  bool kill([ProcessSignal signal = ProcessSignal.sigterm]);
}

/// Spawns a child DSH host process.
abstract interface class DshProcessRunner {
  Future<DshProcessHandle> start(
    String executable,
    List<String> arguments, {
    String? workingDirectory,
    Map<String, String>? environment,
  });
}

class _IoProcessHandle implements DshProcessHandle {
  _IoProcessHandle(this._process);

  final Process _process;

  @override
  int get pid => _process.pid;

  @override
  Stream<List<int>> get stdout => _process.stdout;

  @override
  Stream<List<int>> get stderr => _process.stderr;

  @override
  Future<int> get exitCode => _process.exitCode;

  @override
  bool kill([ProcessSignal signal = ProcessSignal.sigterm]) {
    return _process.kill(signal);
  }
}

/// Default [DshProcessRunner] backed by `dart:io` [Process.start].
class IoDshProcessRunner implements DshProcessRunner {
  const IoDshProcessRunner();

  @override
  Future<DshProcessHandle> start(
    String executable,
    List<String> arguments, {
    String? workingDirectory,
    Map<String, String>? environment,
  }) async {
    final process = await Process.start(
      executable,
      arguments,
      workingDirectory: workingDirectory,
      environment: environment,
    );
    return _IoProcessHandle(process);
  }
}

typedef LoopbackPortPicker = Future<int> Function();
typedef LaunchTokenGenerator = String Function();
typedef DelayFn = Future<void> Function(Duration duration);
typedef UserHomeDirResolver = Future<String> Function();
typedef ClearLoopbackCookiesFn = Future<void> Function();

/// Configuration for [DshRuntimeSupervisor].
class DshRuntimeConfig {
  const DshRuntimeConfig({
    this.isMobilePlatform,
    this.isDebugMode = kDebugMode,
    this.devRuntimeDir,
    this.bundledRuntimeDir,
    this.userHomeDir,
    this.nodeExecutable,
    this.remoteEndpointUri,
    this.healthPath = '/healthz',
    this.startupTimeout = const Duration(seconds: 20),
    this.healthPollInterval = const Duration(milliseconds: 150),
    this.shutdownGracePeriod = const Duration(seconds: 3),
    this.maxRestarts = 3,
    this.restartBaseDelay = const Duration(milliseconds: 300),
    this.maxRestartDelay = const Duration(seconds: 5),
    this.maxLogLines = 200,
    this.environment,
    this.resolvedExecutablePath,
    this.operatingSystem,
    this.clearLoopbackCookiesFn,
    this.crashWindow = const Duration(seconds: 30),
    this.maxCrashesInWindow = 2,
  });

  final bool? isMobilePlatform;
  final bool isDebugMode;

  /// Explicit dev runtime path (or `XWORKMATE_DSH_DEV_DIR` when [isDebugMode] is true).
  final String? devRuntimeDir;

  /// Override for bundled runtime directory (`<appResources>/dsh-runtime`).
  final String? bundledRuntimeDir;

  /// Override for isolated user DSH home directory.
  final String? userHomeDir;

  /// Override for Node executable path.
  final String? nodeExecutable;

  /// Explicit remote HTTPS endpoint used when running on mobile platforms.
  final Uri? remoteEndpointUri;

  final String healthPath;
  final Duration startupTimeout;
  final Duration healthPollInterval;
  final Duration shutdownGracePeriod;
  final int maxRestarts;
  final Duration restartBaseDelay;
  final Duration maxRestartDelay;
  final int maxLogLines;
  final Map<String, String>? environment;
  final String? resolvedExecutablePath;
  final String? operatingSystem;
  final ClearLoopbackCookiesFn? clearLoopbackCookiesFn;
  final Duration crashWindow;
  final int maxCrashesInWindow;

  bool get effectiveIsMobile =>
      isMobilePlatform ?? (Platform.isIOS || Platform.isAndroid);
}

/// Parsed metadata from bundled `runtime-meta.json` if present.
@immutable
class DshRuntimeMetadata {
  const DshRuntimeMetadata({
    required this.entrypoint,
    this.nodeBinary,
    this.healthPath,
  });

  final String entrypoint;
  final String? nodeBinary;
  final String? healthPath;

  static DshRuntimeMetadata? tryLoad(Directory runtimeDir) {
    final metaFile = File(joinPath(runtimeDir.path, 'runtime-meta.json'));
    if (!metaFile.existsSync()) {
      return null;
    }
    try {
      final decoded = jsonDecode(metaFile.readAsStringSync());
      if (decoded is! Map<String, dynamic>) {
        return null;
      }
      final entrypoint = (decoded['entrypoint'] as String?)?.trim();
      if (entrypoint == null || entrypoint.isEmpty) {
        return null;
      }
      return DshRuntimeMetadata(
        entrypoint: entrypoint,
        nodeBinary: (decoded['nodeBinary'] as String?)?.trim(),
        healthPath: (decoded['healthPath'] as String?)?.trim(),
      );
    } catch (_) {
      return null;
    }
  }
}

/// Joins path segments cleanly using the platform separator.
String joinPath(String base, String child, [String? third, String? fourth]) {
  final sep = Platform.pathSeparator;
  final parts = <String>[
    base,
    child,
    ?third,
    ?fourth,
  ];
  var result = parts.first;
  for (var i = 1; i < parts.length; i++) {
    final segment = parts[i];
    if (result.endsWith(sep) || result.endsWith('/')) {
      result = '$result$segment';
    } else {
      result = '$result$sep$segment';
    }
  }
  return result;
}

/// Manages the local DSH Node host lifecycle on desktop and remote HTTPS
/// endpoint validation on mobile.
class DshRuntimeSupervisor extends ChangeNotifier {
  DshRuntimeSupervisor({
    DshRuntimeConfig config = const DshRuntimeConfig(),
    DshProcessRunner? processRunner,
    http.Client? httpClient,
    LoopbackPortPicker? portPicker,
    LaunchTokenGenerator? tokenGenerator,
    DelayFn? delayFn,
    UserHomeDirResolver? userHomeDirResolver,
    ClearLoopbackCookiesFn? clearLoopbackCookiesFn,
    ProfileSnapshotManager? snapshotManager,
    DateTime Function()? clock,
  }) : _config = config,
       _processRunner = processRunner ?? const IoDshProcessRunner(),
       _httpClient = httpClient ?? http.Client(),
       _ownsHttpClient = httpClient == null,
       _portPicker = portPicker ?? pickFreeLoopbackPort,
       _tokenGenerator = tokenGenerator ?? generateSecureLaunchToken,
       _delayFn = delayFn ?? Future<void>.delayed,
       _userHomeDirResolver =
           userHomeDirResolver ?? defaultUserHomeDirResolver,
       _clearLoopbackCookiesFn =
           clearLoopbackCookiesFn ?? config.clearLoopbackCookiesFn,
       _snapshotManager = snapshotManager,
       _clock = clock ?? DateTime.now;

  final DshRuntimeConfig _config;
  final DshProcessRunner _processRunner;
  final http.Client _httpClient;
  final bool _ownsHttpClient;
  final LoopbackPortPicker _portPicker;
  final LaunchTokenGenerator _tokenGenerator;
  final DelayFn _delayFn;
  final UserHomeDirResolver _userHomeDirResolver;
  final ClearLoopbackCookiesFn? _clearLoopbackCookiesFn;
  final ProfileSnapshotManager? _snapshotManager;
  final DateTime Function() _clock;

  final ListQueue<String> _logBuffer = ListQueue<String>();
  final Set<String> _knownTokens = <String>{};
  final List<DateTime> _crashTimestamps = <DateTime>[];

  DshRuntimeState _state = const DshRuntimeState.idle();
  DshProcessHandle? _activeProcess;
  ProfileSnapshotManager? _resolvedSnapshotManager;
  Uri? _discoveredAuthenticatedUri;
  StreamSubscription<String>? _stdoutSub;
  StreamSubscription<String>? _stderrSub;
  bool _stopping = false;
  bool _disposed = false;
  int _launchEpoch = 0;

  DshRuntimeState get state => _state;

  /// Clears WebView cookies when a WebView platform instance is registered,
  /// preventing `HTTP 431` loopback header overflow across restarts.
  static Future<void> defaultClearLoopbackCookies() async {
    if (WebViewPlatform.instance == null) {
      return;
    }
    try {
      await WebViewCookieManager().clearCookies();
    } catch (error, stackTrace) {
      debugPrint('[supervisor] failed to clear WebView cookies: $error\n$stackTrace');
    }
  }

  /// Generates a 256-bit cryptographically random hex token.
  static String generateSecureLaunchToken() {
    final random = Random.secure();
    final bytes = List<int>.generate(32, (_) => random.nextInt(256));
    final buffer = StringBuffer();
    for (final b in bytes) {
      buffer.write(b.toRadixString(16).padLeft(2, '0'));
    }
    return buffer.toString();
  }

  /// Binds an ephemeral loopback socket on `127.0.0.1` to obtain a free port.
  static Future<int> pickFreeLoopbackPort() async {
    final server = await ServerSocket.bind(InternetAddress.loopbackIPv4, 0);
    final port = server.port;
    await server.close();
    return port;
  }

  /// Resolves default isolated DSH home inside Application Support.
  static Future<String> defaultUserHomeDirResolver() async {
    final appSupport = await getApplicationSupportDirectory();
    return joinPath(appSupport.path, 'dsh-home');
  }

  /// Resolves the bundled runtime directory or explicit debug dev override.
  Directory resolveRuntimeDirectory() {
    final env = _config.environment ?? Platform.environment;
    if (_config.isDebugMode) {
      final explicitDevDir =
          (_config.devRuntimeDir ?? env['XWORKMATE_DSH_DEV_DIR'] ?? '').trim();
      if (explicitDevDir.isNotEmpty) {
        return Directory(explicitDevDir);
      }
    } else if (_config.devRuntimeDir != null &&
        _config.devRuntimeDir!.trim().isNotEmpty) {
      // Allow explicit constructor injection in tests while ignoring env var in release.
      return Directory(_config.devRuntimeDir!.trim());
    }

    if (_config.bundledRuntimeDir != null &&
        _config.bundledRuntimeDir!.trim().isNotEmpty) {
      return Directory(_config.bundledRuntimeDir!.trim());
    }

    final exePath =
        _config.resolvedExecutablePath ?? Platform.resolvedExecutable;
    final os = _config.operatingSystem ?? Platform.operatingSystem;
    final exeDir = File(exePath).parent;
    if (os == 'macos') {
      // <App>.app/Contents/MacOS/<binary> -> <App>.app/Contents/Resources/dsh-runtime
      final contentsDir = exeDir.parent;
      return Directory(joinPath(contentsDir.path, 'Resources', 'dsh-runtime'));
    }
    return Directory(joinPath(exeDir.path, 'dsh-runtime'));
  }

  /// Resolves the Node executable from the bundled runtime (or explicit dev override).
  String resolveNodeExecutable(
    Directory runtimeDir,
    DshRuntimeMetadata? metadata,
  ) {
    if (_config.nodeExecutable != null &&
        _config.nodeExecutable!.trim().isNotEmpty) {
      return _config.nodeExecutable!.trim();
    }

    final os = _config.operatingSystem ?? Platform.operatingSystem;
    final candidateRelativePaths = <String>[
      if (metadata?.nodeBinary != null && metadata!.nodeBinary!.isNotEmpty)
        metadata.nodeBinary!,
      if (os == 'windows') 'node.exe',
      if (os == 'windows') joinPath('node', 'node.exe'),
      joinPath('node', 'bin', 'node'),
      joinPath('bin', 'node'),
      'node',
    ];

    for (final rel in candidateRelativePaths) {
      final candidate = File(
        rel.startsWith(Platform.pathSeparator) || rel.contains(':')
            ? rel
            : joinPath(runtimeDir.path, rel),
      );
      if (candidate.existsSync()) {
        return candidate.path;
      }
    }

    if (_config.isDebugMode) {
      final env = _config.environment ?? Platform.environment;
      final envNode = (env['XWORKMATE_NODE_BIN'] ?? '').trim();
      if (envNode.isNotEmpty) {
        return envNode;
      }
      return os == 'windows' ? 'node.exe' : 'node';
    }

    throw StateError(
      'Bundled Node executable not found inside ${runtimeDir.path}.',
    );
  }

  /// Resolves the DSH host entrypoint inside [runtimeDir].
  String resolveHostEntrypoint(
    Directory runtimeDir,
    DshRuntimeMetadata? metadata,
  ) {
    final candidates = <String>[
      if (metadata != null) metadata.entrypoint,
      joinPath('dist', 'host.mjs'),
      joinPath('dist', 'host.js'),
      joinPath('bin', 'dsh-host.mjs'),
      joinPath('host', 'index.js'),
    ];
    for (final rel in candidates) {
      final file = File(joinPath(runtimeDir.path, rel));
      if (file.existsSync()) {
        return file.path;
      }
    }
    throw StateError(
      'DSH host entrypoint not found inside ${runtimeDir.path}.',
    );
  }

  /// Seeds or updates the distro layer in [userHomeDir] without touching user
  /// persistent directories (`sessions`, `memory`, `workspace`, `user`, `data`).
  Future<void> prepareUserHome({
    required Directory runtimeDir,
    required Directory userHomeDir,
  }) async {
    if (!userHomeDir.existsSync()) {
      userHomeDir.createSync(recursive: true);
    }

    for (final preservedSubdir in const <String>[
      'sessions',
      'memory',
      'workspace',
    ]) {
      final dir = Directory(joinPath(userHomeDir.path, preservedSubdir));
      if (!dir.existsSync()) {
        dir.createSync(recursive: true);
      }
    }

    final distroLayerDir = Directory(joinPath(userHomeDir.path, 'distro'));
    if (!distroLayerDir.existsSync()) {
      distroLayerDir.createSync(recursive: true);
    }

    final sourceManifest = File(
      joinPath(runtimeDir.path, 'distro.manifest.json'),
    );
    if (sourceManifest.existsSync()) {
      sourceManifest.copySync(
        joinPath(distroLayerDir.path, 'distro.manifest.json'),
      );
    }

    final sourceProfileDir = Directory(joinPath(runtimeDir.path, 'profile'));
    if (sourceProfileDir.existsSync()) {
      final targetProfileDir = Directory(joinPath(distroLayerDir.path, 'profile'));
      _copyDirectoryOverlay(sourceProfileDir, targetProfileDir);
    }
  }

  void _copyDirectoryOverlay(Directory source, Directory target) {
    if (!target.existsSync()) {
      target.createSync(recursive: true);
    }
    for (final entity in source.listSync(followLinks: false)) {
      final name = entity.uri.pathSegments
          .where((s) => s.isNotEmpty)
          .last;
      final destPath = joinPath(target.path, name);
      if (entity is Directory) {
        _copyDirectoryOverlay(entity, Directory(destPath));
      } else if (entity is File) {
        entity.copySync(destPath);
      }
    }
  }

  /// Scrubs launch tokens and common auth token patterns from diagnostic output.
  String scrubTokens(String input) {
    var result = input;
    for (final token in _knownTokens) {
      if (token.isNotEmpty) {
        result = result.replaceAll(token, '[REDACTED]');
        result = result.replaceAll(Uri.encodeComponent(token), '[REDACTED]');
      }
    }
    result = result.replaceAllMapped(
      RegExp(r'(Bearer\s+)[A-Za-z0-9._\-+/=]+', caseSensitive: false),
      (m) => '${m.group(1)}[REDACTED]',
    );
    result = result.replaceAllMapped(
      RegExp(
        r'((?:DSH_AUTH_TOKEN|X-XWorkmate-Launch-Token)\s*[:=]\s*)\S+',
        caseSensitive: false,
      ),
      (m) => '${m.group(1)}[REDACTED]',
    );
    return result;
  }

  /// Starts the runtime (spawns local Node host on desktop, or validates the
  /// configured HTTPS remote endpoint on mobile).
  Future<void> start({bool safeMode = false}) async {
    if (_disposed) {
      return;
    }
    _stopping = false;
    _crashTimestamps.clear();
    final epoch = ++_launchEpoch;

    if (_config.effectiveIsMobile) {
      _startMobileMode();
      return;
    }

    await _startDesktopHost(epoch: epoch, restartCount: 0, safeMode: safeMode);
  }

  /// Whether this supervisor is operating in mobile remote-endpoint mode.
  bool get isMobileMode => _config.effectiveIsMobile;

  /// Retries startup from an error or disconnected state.
  Future<void> retry() async {
    final safeMode = _state.isSafeMode;
    await stop();
    await start(safeMode: safeMode);
  }

  /// Restarts the desktop DSH host with `--safe-mode` enabled.
  Future<void> restartInSafeMode() async {
    await stop();
    await start(safeMode: true);
  }

  /// Exits safe mode and restarts the desktop DSH host normally.
  Future<void> exitSafeModeAndRestart() async {
    await stop();
    await start(safeMode: false);
  }

  /// Confirms that the hosted UI finished booting and captures a Last Known Good
  /// profile snapshot when running outside safe mode.
  Future<void> reportUiReady() async {
    if (_disposed) {
      return;
    }
    _updateState(_state.copyWith(uiReadyConfirmed: true));

    if (_state.isSafeMode) {
      return;
    }

    try {
      final manager = await _resolveSnapshotManager();
      if (manager == null || _disposed) {
        return;
      }
      await manager.captureLkgIfChanged();
      await _refreshSnapshotsState(manager);
    } catch (error, stackTrace) {
      debugPrint('[supervisor] captureLkgIfChanged failed: $error\n$stackTrace');
    }
  }

  /// Transitions the supervisor into [DshRuntimePhase.error] when the WebView
  /// reports a main-frame error, HTTP error >= 400, or white-screen timeout.
  void reportWebViewFailure({required String reason, int? httpStatusCode}) {
    if (_disposed) {
      return;
    }
    final scrubbedReason = scrubTokens(reason.trim());
    final actionMessage = httpStatusCode == 431
        ? 'HTTP 431 Request Header Fields Too Large: loopback cookies exceeded '
              'the header limit. Retry to clear loopback cookies, roll back to '
              'Last Known Good, or enter Safe Mode.'
        : (httpStatusCode != null &&
                  !scrubbedReason.contains('$httpStatusCode')
              ? 'HTTP $httpStatusCode: $scrubbedReason'
              : scrubbedReason);

    _appendLog('[supervisor] webview failure: $actionMessage');
    unawaited(_stopActiveProcessOnly());
    _updateState(
      _state.copyWith(
        phase: DshRuntimePhase.error,
        clearEndpointUri: true,
        clearLaunchToken: true,
        clearPid: true,
        uiReadyConfirmed: false,
        errorMessage: actionMessage,
        recoveryReason: actionMessage,
      ),
    );
  }

  /// Rolls back to the active Last Known Good snapshot and restarts normally.
  Future<void> rollbackToLkg() async {
    if (_disposed) {
      return;
    }
    final manager = await _resolveSnapshotManager();
    if (manager == null) {
      return;
    }
    final lkg = await manager.getLkgSnapshot();
    if (lkg == null) {
      const message = 'No Last Known Good snapshot is available to roll back.';
      _appendLog('[supervisor] $message');
      _updateState(
        _state.copyWith(
          phase: DshRuntimePhase.error,
          errorMessage: message,
          recoveryReason: message,
        ),
      );
      return;
    }
    await rollbackToSnapshot(lkg.snapshotId);
  }

  /// Restores the specified [snapshotId], clears loopback cookies, and
  /// restarts the desktop runtime in normal mode.
  Future<void> rollbackToSnapshot(String snapshotId) async {
    if (_disposed) {
      return;
    }
    final manager = await _resolveSnapshotManager();
    if (manager == null) {
      return;
    }
    await stop();
    await manager.rollbackToSnapshot(snapshotId);
    await _clearLoopbackCookiesSafe();
    await _refreshSnapshotsState(manager);
    await start(safeMode: false);
  }

  /// Creates a manual profile snapshot and updates state snapshot metadata.
  Future<ProfileSnapshotSummary?> createManualSnapshot({String? label}) async {
    if (_disposed) {
      return null;
    }
    final manager = await _resolveSnapshotManager();
    if (manager == null) {
      return null;
    }
    final summary = await manager.createSnapshot(
      trigger: 'manual',
      label: label,
    );
    await _refreshSnapshotsState(manager);
    return summary;
  }

  /// Exports a redacted diagnostics bundle (logs + snapshot index + profile
  /// files) to [outputPath].
  Future<void> exportDiagnostics(String outputPath) async {
    final manager = await _resolveSnapshotManager();
    if (manager == null) {
      throw StateError(
        'Diagnostics export is unavailable without a local user home directory.',
      );
    }
    await manager.exportDiagnosticsBundle(
      logs: _state.logs,
      destinationPath: outputPath,
    );
  }

  /// Connects mobile mode to an explicit, strict `https://` Xconnect-one host.
  void connectMobileEndpoint(Uri endpointUri) {
    if (_disposed || !_config.effectiveIsMobile) {
      return;
    }
    if (endpointUri.scheme.toLowerCase() != 'https' ||
        endpointUri.host.isEmpty ||
        endpointUri.userInfo.isNotEmpty) {
      _updateState(
        _state.copyWith(
          phase: DshRuntimePhase.error,
          clearEndpointUri: true,
          clearLaunchToken: true,
          clearPid: true,
          errorMessage:
              'Invalid remote endpoint: mobile mode requires an https:// URL without embedded credentials.',
        ),
      );
      return;
    }
    _updateState(
      _state.copyWith(
        phase: DshRuntimePhase.ready,
        endpointUri: endpointUri,
        clearLaunchToken: true,
        clearErrorMessage: true,
        clearPid: true,
      ),
    );
  }

  /// Disconnects mobile mode explicitly (signed-out / user-initiated disconnect).
  void disconnectMobile() {
    if (_disposed || !_config.effectiveIsMobile) {
      return;
    }
    _updateState(
      _state.copyWith(
        phase: DshRuntimePhase.disconnected,
        clearEndpointUri: true,
        clearLaunchToken: true,
        clearErrorMessage: true,
        clearPid: true,
      ),
    );
  }

  void _startMobileMode() {
    final remote = _config.remoteEndpointUri;
    if (remote == null || remote.toString().trim().isEmpty) {
      _updateState(
        _state.copyWith(
          phase: DshRuntimePhase.disconnected,
          clearEndpointUri: true,
          clearLaunchToken: true,
          clearErrorMessage: true,
          clearPid: true,
        ),
      );
      return;
    }

    if (remote.scheme.toLowerCase() != 'https' ||
        remote.host.isEmpty ||
        remote.userInfo.isNotEmpty) {
      _updateState(
        _state.copyWith(
          phase: DshRuntimePhase.error,
          clearEndpointUri: true,
          clearLaunchToken: true,
          clearPid: true,
          errorMessage:
              'Invalid remote endpoint: mobile mode requires an https:// URL without embedded credentials.',
        ),
      );
      return;
    }

    _updateState(
      _state.copyWith(
        phase: DshRuntimePhase.ready,
        endpointUri: remote,
        clearLaunchToken: true,
        clearErrorMessage: true,
        clearPid: true,
      ),
    );
  }

  Future<void> _startDesktopHost({
    required int epoch,
    required int restartCount,
    required bool safeMode,
  }) async {
    if (_disposed || _stopping || epoch != _launchEpoch) {
      return;
    }

    _updateState(
      _state.copyWith(
        phase: restartCount == 0
            ? DshRuntimePhase.starting
            : DshRuntimePhase.restarting,
        clearEndpointUri: true,
        clearErrorMessage: true,
        clearRecoveryReason: true,
        restartCount: restartCount,
        isSafeMode: safeMode,
        uiReadyConfirmed: false,
      ),
    );

    try {
      final userHomePath =
          (_config.userHomeDir != null && _config.userHomeDir!.trim().isNotEmpty)
          ? _config.userHomeDir!.trim()
          : await _userHomeDirResolver();
      final userHomeDir = Directory(userHomePath);

      final manager = await _resolveSnapshotManager(userHomePath: userHomePath);
      if (manager != null) {
        await _refreshSnapshotsState(manager);
      }

      final runtimeDir = resolveRuntimeDirectory();
      if (!runtimeDir.existsSync()) {
        throw StateError(
          'Bundled DSH runtime directory not found at ${runtimeDir.path}.',
        );
      }

      final metadata = DshRuntimeMetadata.tryLoad(runtimeDir);
      final nodeExecutable = resolveNodeExecutable(runtimeDir, metadata);
      final entrypoint = resolveHostEntrypoint(runtimeDir, metadata);

      await prepareUserHome(
        runtimeDir: runtimeDir,
        userHomeDir: userHomeDir,
      );

      await _clearLoopbackCookiesSafe();

      final port = await _portPicker();
      if (port <= 0 || port > 65535) {
        throw StateError('Invalid loopback port selected: $port');
      }

      final token = _tokenGenerator();
      if (token.isEmpty) {
        throw StateError('Generated launch token must not be empty.');
      }
      _knownTokens.add(token);

      if (_disposed || _stopping || epoch != _launchEpoch) {
        return;
      }

      _discoveredAuthenticatedUri = null;
      final endpointUri = Uri.parse('http://127.0.0.1:$port');
      final healthPath = metadata?.healthPath ?? _config.healthPath;

      final processEnv = <String, String>{
        'DSH_HOST': '127.0.0.1',
        'DSH_PORT': '$port',
        'DSH_AUTH_TOKEN': token,
        'DSH_HOME': userHomeDir.path,
        'XWORKMATE_DSH_HOME': userHomeDir.path,
        'XWORKMATE_DISTRO_MANIFEST': joinPath(
          runtimeDir.path,
          'distro.manifest.json',
        ),
        'NODE_ENV': _config.isDebugMode ? 'development' : 'production',
      };

      final process = await _processRunner.start(
        nodeExecutable,
        <String>[
          entrypoint,
          '--host',
          '127.0.0.1',
          '--port',
          '$port',
          '--home',
          userHomeDir.path,
          if (safeMode) '--safe-mode',
        ],
        workingDirectory: runtimeDir.path,
        environment: processEnv,
      );

      _activeProcess = process;
      _attachLogs(process);

      // Watch process exit for early startup failure and unexpected runtime exit.
      var exitedEarly = false;
      int? earlyExitCode;
      unawaited(
        process.exitCode.then((code) {
          exitedEarly = true;
          earlyExitCode = code;
          if (identical(_activeProcess, process)) {
            _handleProcessExit(
              exitCode: code,
              epoch: epoch,
              currentRestartCount: restartCount,
            );
          }
        }),
      );

      _updateState(
        _state.copyWith(
          pid: process.pid,
          runtimeDir: runtimeDir.path,
          userHomeDir: userHomeDir.path,
          launchToken: token,
        ),
      );

      final ready = await _waitForReadiness(
        endpointUri: endpointUri,
        healthPath: healthPath,
        token: token,
        epoch: epoch,
        hasExited: () => exitedEarly,
      );

      if (_disposed || _stopping || epoch != _launchEpoch) {
        return;
      }

      if (!ready) {
        await _terminateProcess(process);
        if (identical(_activeProcess, process)) {
          _activeProcess = null;
        }
        final exitSuffix = earlyExitCode != null
            ? ' (process exited with code $earlyExitCode)'
            : ' (health probe timed out after ${_config.startupTimeout.inSeconds}s)';
        throw StateError('DSH runtime failed to become ready$exitSuffix.');
      }

      final readyEndpointUri = _discoveredAuthenticatedUri ?? endpointUri;
      final readyToken =
          _discoveredAuthenticatedUri?.queryParameters['token'] ?? token;

      _updateState(
        _state.copyWith(
          phase: DshRuntimePhase.ready,
          endpointUri: readyEndpointUri,
          launchToken: readyToken,
          clearErrorMessage: true,
          restartCount: restartCount,
          pid: process.pid,
          runtimeDir: runtimeDir.path,
          userHomeDir: userHomeDir.path,
        ),
      );
    } catch (error) {
      if (_disposed || _stopping || epoch != _launchEpoch) {
        return;
      }
      final message = scrubTokens(error.toString());
      _appendLog('[supervisor] error: $message');
      _updateState(
        _state.copyWith(
          phase: DshRuntimePhase.error,
          clearEndpointUri: true,
          clearLaunchToken: true,
          clearPid: true,
          uiReadyConfirmed: false,
          errorMessage: message,
          recoveryReason: message,
        ),
      );
    }
  }

  Future<bool> _waitForReadiness({
    required Uri endpointUri,
    required String healthPath,
    required String token,
    required int epoch,
    required bool Function() hasExited,
  }) async {
    final normalizedPath = healthPath.startsWith('/')
        ? healthPath
        : '/$healthPath';
    final probeUri = endpointUri.replace(path: normalizedPath);
    final deadline = DateTime.now().add(_config.startupTimeout);

    while (DateTime.now().isBefore(deadline)) {
      if (_disposed || _stopping || epoch != _launchEpoch || hasExited()) {
        return false;
      }
      try {
        final discoveredUri = _discoveredAuthenticatedUri;
        final activeProbeUri = discoveredUri ?? probeUri;
        final request = http.Request('GET', activeProbeUri)
          ..followRedirects = false
          ..headers.addAll(<String, String>{
            'Authorization': 'Bearer $token',
            'X-XWorkmate-Launch-Token': token,
          });
        final response = await _httpClient
            .send(request)
            .timeout(const Duration(seconds: 2));
        await response.stream.drain<void>();
        if (_disposed || _stopping || epoch != _launchEpoch || hasExited()) {
          return false;
        }
        final maxOkStatus = discoveredUri != null ? 400 : 300;
        if (response.statusCode >= 200 && response.statusCode < maxOkStatus) {
          return true;
        }
      } catch (_) {
        // Expected while the local Node server is binding the loopback port.
      }
      await _delayFn(_config.healthPollInterval);
    }
    return false;
  }

  void _attachLogs(DshProcessHandle process) {
    _stdoutSub?.cancel();
    _stderrSub?.cancel();
    _stdoutSub = process.stdout
        .transform(utf8.decoder)
        .transform(const LineSplitter())
        .listen((line) {
          _captureAuthenticatedLaunchUrl(line);
          _appendLog('[dsh] $line');
        });
    _stderrSub = process.stderr
        .transform(utf8.decoder)
        .transform(const LineSplitter())
        .listen((line) => _appendLog('[dsh:err] $line'));
  }

  void _captureAuthenticatedLaunchUrl(String line) {
    final match = RegExp(
      r'dsh web:\s+(https?://\S+)',
      caseSensitive: false,
    ).firstMatch(line);
    if (match == null) {
      return;
    }
    final parsed = Uri.tryParse(match.group(1)!);
    if (parsed == null) {
      return;
    }
    final host = parsed.host.toLowerCase();
    if (host != '127.0.0.1' && host != 'localhost') {
      return;
    }
    final queryToken = parsed.queryParameters['token']?.trim() ?? '';
    if (queryToken.isNotEmpty) {
      _knownTokens.add(queryToken);
    }
    _discoveredAuthenticatedUri = parsed;
  }

  void _appendLog(String rawLine) {
    final scrubbed = scrubTokens(rawLine);
    _logBuffer.addLast(scrubbed);
    while (_logBuffer.length > _config.maxLogLines) {
      _logBuffer.removeFirst();
    }
    _state = _state.copyWith(logs: List<String>.unmodifiable(_logBuffer));
    if (!_disposed) {
      notifyListeners();
    }
  }

  Future<void> _handleProcessExit({
    required int exitCode,
    required int epoch,
    required int currentRestartCount,
  }) async {
    _activeProcess = null;
    if (_disposed || _stopping || epoch != _launchEpoch) {
      return;
    }

    // Only auto-restart if we had reached ready state; startup failures surface directly.
    if (_state.phase != DshRuntimePhase.ready) {
      return;
    }

    _appendLog('[supervisor] DSH host exited unexpectedly (code $exitCode).');

    if (_config.crashWindow > Duration.zero && _config.maxCrashesInWindow > 0) {
      final now = _clock();
      final cutoff = now.subtract(_config.crashWindow);
      _crashTimestamps.removeWhere((ts) => ts.isBefore(cutoff));
      _crashTimestamps.add(now);
      if (_crashTimestamps.length >= _config.maxCrashesInWindow) {
        final reason =
            'DSH runtime crashed ${_crashTimestamps.length} times within '
            '${_config.crashWindow.inSeconds}s (crash-loop watchdog). '
            'Roll back to Last Known Good or enter Safe Mode.';
        _appendLog('[supervisor] $reason');
        _updateState(
          _state.copyWith(
            phase: DshRuntimePhase.error,
            clearEndpointUri: true,
            clearLaunchToken: true,
            clearPid: true,
            uiReadyConfirmed: false,
            errorMessage: reason,
            recoveryReason: reason,
          ),
        );
        return;
      }
    }

    if (currentRestartCount >= _config.maxRestarts) {
      final reason =
          'DSH runtime exited unexpectedly (code $exitCode) and exceeded max restarts (${_config.maxRestarts}).';
      _updateState(
        _state.copyWith(
          phase: DshRuntimePhase.error,
          clearEndpointUri: true,
          clearLaunchToken: true,
          clearPid: true,
          uiReadyConfirmed: false,
          errorMessage: reason,
          recoveryReason: reason,
        ),
      );
      return;
    }

    final nextAttempt = currentRestartCount + 1;
    final backoffMs = min(
      _config.restartBaseDelay.inMilliseconds * (1 << currentRestartCount),
      _config.maxRestartDelay.inMilliseconds,
    );
    _updateState(
      _state.copyWith(
        phase: DshRuntimePhase.restarting,
        clearEndpointUri: true,
        clearPid: true,
        uiReadyConfirmed: false,
        restartCount: nextAttempt,
      ),
    );

    await _delayFn(Duration(milliseconds: backoffMs));
    await _startDesktopHost(
      epoch: epoch,
      restartCount: nextAttempt,
      safeMode: _state.isSafeMode,
    );
  }

  /// Stops any running DSH child process using SIGTERM followed by SIGKILL
  /// after [DshRuntimeConfig.shutdownGracePeriod].
  Future<void> stop() async {
    await _stopActiveProcessOnly();

    if (!_disposed) {
      _updateState(
        _state.copyWith(
          phase: DshRuntimePhase.stopped,
          clearEndpointUri: true,
          clearLaunchToken: true,
          clearPid: true,
          uiReadyConfirmed: false,
        ),
      );
    }
  }

  Future<void> _stopActiveProcessOnly() async {
    _stopping = true;
    _launchEpoch++;

    final process = _activeProcess;
    _activeProcess = null;

    await _stdoutSub?.cancel();
    _stdoutSub = null;
    await _stderrSub?.cancel();
    _stderrSub = null;

    if (process != null) {
      await _terminateProcess(process);
    }
  }

  Future<void> _clearLoopbackCookiesSafe() async {
    final cleaner = _clearLoopbackCookiesFn ?? defaultClearLoopbackCookies;
    try {
      await cleaner();
    } catch (error, stackTrace) {
      debugPrint('[supervisor] clearLoopbackCookies error: $error\n$stackTrace');
    }
  }

  Future<ProfileSnapshotManager?> _resolveSnapshotManager({
    String? userHomePath,
  }) async {
    if (_snapshotManager != null) {
      return _snapshotManager;
    }
    if (_resolvedSnapshotManager != null) {
      return _resolvedSnapshotManager;
    }
    if (_config.effectiveIsMobile) {
      return null;
    }
    try {
      final resolvedHome =
          userHomePath ??
          _state.userHomeDir ??
          ((_config.userHomeDir != null &&
                  _config.userHomeDir!.trim().isNotEmpty)
              ? _config.userHomeDir!.trim()
              : await _userHomeDirResolver());
      _resolvedSnapshotManager = ProfileSnapshotManager(
        userHomeDir: resolvedHome,
        clock: _clock,
      );
      return _resolvedSnapshotManager;
    } catch (error, stackTrace) {
      debugPrint('[supervisor] snapshot manager resolution failed: $error\n$stackTrace');
      return null;
    }
  }

  Future<void> _refreshSnapshotsState(ProfileSnapshotManager manager) async {
    try {
      final snapshots = await manager.listSnapshots();
      final lkg = await manager.getLkgSnapshot();
      if (_disposed) {
        return;
      }
      _updateState(
        _state.copyWith(
          snapshots: snapshots,
          lkgSnapshotId: lkg?.snapshotId,
          clearLkgSnapshotId: lkg == null,
        ),
      );
    } catch (error, stackTrace) {
      debugPrint('[supervisor] refresh snapshots failed: $error\n$stackTrace');
    }
  }

  Future<void> _terminateProcess(DshProcessHandle process) async {
    process.kill(ProcessSignal.sigterm);
    try {
      await process.exitCode.timeout(_config.shutdownGracePeriod);
    } on TimeoutException {
      process.kill(ProcessSignal.sigkill);
      try {
        await process.exitCode.timeout(const Duration(seconds: 2));
      } catch (_) {
        // Process already killed or unreachable.
      }
    } catch (_) {
      // Ignore exitCode errors during shutdown.
    }
  }

  void _updateState(DshRuntimeState next) {
    _state = next;
    if (!_disposed) {
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _disposed = true;
    unawaited(stop());
    if (_ownsHttpClient) {
      _httpClient.close();
    }
    super.dispose();
  }
}
