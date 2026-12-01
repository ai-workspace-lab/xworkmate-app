import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:xworkmate/shell/dsh_runtime_supervisor.dart';

class FakeDshProcessHandle implements DshProcessHandle {
  FakeDshProcessHandle({
    this.pid = 4242,
    this.exitOnSigterm = true,
  });

  @override
  final int pid;
  final bool exitOnSigterm;

  final StreamController<List<int>> stdoutController =
      StreamController<List<int>>.broadcast();
  final StreamController<List<int>> stderrController =
      StreamController<List<int>>.broadcast();
  final Completer<int> _exitCompleter = Completer<int>();
  final List<ProcessSignal> receivedSignals = <ProcessSignal>[];

  @override
  Stream<List<int>> get stdout => stdoutController.stream;

  @override
  Stream<List<int>> get stderr => stderrController.stream;

  @override
  Future<int> get exitCode => _exitCompleter.future;

  void emitStdout(String line) {
    stdoutController.add(utf8.encode('$line\n'));
  }

  void emitStderr(String line) {
    stderrController.add(utf8.encode('$line\n'));
  }

  void completeExit(int code) {
    if (!_exitCompleter.isCompleted) {
      _exitCompleter.complete(code);
    }
  }

  @override
  bool kill([ProcessSignal signal = ProcessSignal.sigterm]) {
    receivedSignals.add(signal);
    if (signal == ProcessSignal.sigterm && exitOnSigterm) {
      completeExit(0);
    } else if (signal == ProcessSignal.sigkill) {
      completeExit(-9);
    }
    return true;
  }

  Future<void> disposeStreams() async {
    await stdoutController.close();
    await stderrController.close();
  }
}

class StartCall {
  StartCall({
    required this.executable,
    required this.arguments,
    this.workingDirectory,
    this.environment,
  });

  final String executable;
  final List<String> arguments;
  final String? workingDirectory;
  final Map<String, String>? environment;
}

class FakeDshProcessRunner implements DshProcessRunner {
  FakeDshProcessRunner(this.processFactory);

  final FakeDshProcessHandle Function(int index, StartCall call) processFactory;
  final List<StartCall> calls = <StartCall>[];
  final List<FakeDshProcessHandle> spawned = <FakeDshProcessHandle>[];

  @override
  Future<DshProcessHandle> start(
    String executable,
    List<String> arguments, {
    String? workingDirectory,
    Map<String, String>? environment,
  }) async {
    final call = StartCall(
      executable: executable,
      arguments: arguments,
      workingDirectory: workingDirectory,
      environment: environment,
    );
    final index = calls.length;
    calls.add(call);
    final handle = processFactory(index, call);
    spawned.add(handle);
    return handle;
  }
}

Directory _createFakeRuntimeDir(Directory root) {
  final runtimeDir = Directory(joinPath(root.path, 'dsh-runtime'))
    ..createSync(recursive: true);
  File(joinPath(runtimeDir.path, 'distro.manifest.json'))
      .writeAsStringSync('{"name":"xworkmate-dsh-distro","version":"1.2.0"}');
  final distDir = Directory(joinPath(runtimeDir.path, 'dist'))
    ..createSync(recursive: true);
  File(joinPath(distDir.path, 'host.mjs')).writeAsStringSync('// host\n');
  final nodeBinDir = Directory(joinPath(runtimeDir.path, 'node', 'bin'))
    ..createSync(recursive: true);
  File(joinPath(nodeBinDir.path, 'node')).writeAsStringSync('');
  final profileDir = Directory(joinPath(runtimeDir.path, 'profile'))
    ..createSync(recursive: true);
  File(joinPath(profileDir.path, 'settings.json'))
      .writeAsStringSync('{"distro":true}');
  return runtimeDir;
}

void main() {
  group('DshRuntimeSupervisor', () {
    late Directory tempRoot;
    late Directory runtimeDir;
    late Directory homeDir;

    setUp(() {
      tempRoot = Directory.systemTemp.createTempSync('xworkmate_dsh_test_');
      runtimeDir = _createFakeRuntimeDir(tempRoot);
      homeDir = Directory(joinPath(tempRoot.path, 'dsh-home'));
    });

    tearDown(() {
      if (tempRoot.existsSync()) {
        tempRoot.deleteSync(recursive: true);
      }
    });

    test('generateSecureLaunchToken produces distinct 64-char hex tokens', () {
      final tokenA = DshRuntimeSupervisor.generateSecureLaunchToken();
      final tokenB = DshRuntimeSupervisor.generateSecureLaunchToken();

      expect(tokenA, matches(RegExp(r'^[0-9a-f]{64}$')));
      expect(tokenB, matches(RegExp(r'^[0-9a-f]{64}$')));
      expect(tokenA, isNot(equals(tokenB)));
    });

    test('pickFreeLoopbackPort returns a valid ephemeral TCP port', () async {
      final port = await DshRuntimeSupervisor.pickFreeLoopbackPort();
      expect(port, greaterThan(0));
      expect(port, lessThanOrEqualTo(65535));
    });

    test('resolveRuntimeDirectory honors XWORKMATE_DSH_DEV_DIR only in debug mode', () {
      final debugSupervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: true,
          environment: <String, String>{
            'XWORKMATE_DSH_DEV_DIR': '/tmp/dev-dsh',
          },
          resolvedExecutablePath:
              '/Applications/XWorkmate.app/Contents/MacOS/XWorkmate',
          operatingSystem: 'macos',
        ),
      );
      expect(debugSupervisor.resolveRuntimeDirectory().path, '/tmp/dev-dsh');

      final releaseSupervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          environment: <String, String>{
            'XWORKMATE_DSH_DEV_DIR': '/tmp/dev-dsh',
          },
          resolvedExecutablePath:
              '/Applications/XWorkmate.app/Contents/MacOS/XWorkmate',
          operatingSystem: 'macos',
        ),
      );
      expect(
        releaseSupervisor.resolveRuntimeDirectory().path,
        '/Applications/XWorkmate.app/Contents/Resources/dsh-runtime',
      );
    });

    test('prepareUserHome seeds distro layer without wiping user sessions or memory', () async {
      final sessionsDir = Directory(joinPath(homeDir.path, 'sessions'))
        ..createSync(recursive: true);
      final memoryDir = Directory(joinPath(homeDir.path, 'memory'))
        ..createSync(recursive: true);
      final userSession = File(joinPath(sessionsDir.path, 'thread-1.json'))
        ..writeAsStringSync('{"id":"thread-1"}');
      final userMemory = File(joinPath(memoryDir.path, 'notes.md'))
        ..writeAsStringSync('# User memory');

      final supervisor = DshRuntimeSupervisor(
        config: const DshRuntimeConfig(isMobilePlatform: false),
      );
      await supervisor.prepareUserHome(
        runtimeDir: runtimeDir,
        userHomeDir: homeDir,
      );

      expect(userSession.readAsStringSync(), '{"id":"thread-1"}');
      expect(userMemory.readAsStringSync(), '# User memory');
      expect(
        File(joinPath(homeDir.path, 'distro', 'distro.manifest.json'))
            .existsSync(),
        isTrue,
      );
      expect(
        File(joinPath(homeDir.path, 'distro', 'profile', 'settings.json'))
            .readAsStringSync(),
        '{"distro":true}',
      );
    });

    test('starts node host, probes readiness with token, and reaches ready', () async {
      final runner = FakeDshProcessRunner((_, _) => FakeDshProcessHandle());
      var probeCount = 0;
      String? seenAuthHeader;
      String? seenLaunchTokenHeader;

      final httpClient = MockClient((request) async {
        probeCount++;
        seenAuthHeader = request.headers['Authorization'];
        seenLaunchTokenHeader = request.headers['X-XWorkmate-Launch-Token'];
        if (probeCount < 2) {
          return http.Response('starting', 503);
        }
        return http.Response('ok', 200);
      });

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
          healthPollInterval: Duration.zero,
          startupTimeout: const Duration(seconds: 2),
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 49152,
        tokenGenerator: () => 'secret-launch-token-1234',
        delayFn: (_) async {},
      );

      await supervisor.start();

      expect(supervisor.state.phase, DshRuntimePhase.ready);
      expect(
        supervisor.state.endpointUri,
        Uri.parse('http://127.0.0.1:49152'),
      );
      expect(supervisor.state.launchToken, 'secret-launch-token-1234');
      expect(probeCount, 2);
      expect(seenAuthHeader, 'Bearer secret-launch-token-1234');
      expect(seenLaunchTokenHeader, 'secret-launch-token-1234');

      expect(runner.calls, hasLength(1));
      final call = runner.calls.single;
      expect(call.environment?['DSH_AUTH_TOKEN'], 'secret-launch-token-1234');
      expect(call.environment?['DSH_HOST'], '127.0.0.1');
      expect(call.environment?['DSH_PORT'], '49152');
      // Token must not leak into CLI arguments.
      expect(call.arguments.join(' '), isNot(contains('secret-launch-token')));

      await supervisor.stop();
    });

    test('scrubs tokens from runtime logs, error messages, and toString()', () async {
      final runner = FakeDshProcessRunner((_, _) => FakeDshProcessHandle());
      final httpClient = MockClient(
        (_) async => http.Response('ok', 200),
      );
      const secret = 'ultra-secret-token-xyz';

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 49153,
        tokenGenerator: () => secret,
        delayFn: (_) async {},
      );

      await supervisor.start();
      runner.spawned.single.emitStdout(
        'booting with token=$secret and Bearer anotherTokenValue99',
      );
      runner.spawned.single.emitStderr('DSH_AUTH_TOKEN=$secret failed');
      await Future<void>.delayed(Duration.zero);

      expect(supervisor.state.toString(), isNot(contains(secret)));
      final joinedLogs = supervisor.state.logs.join('\n');
      expect(joinedLogs, isNot(contains(secret)));
      expect(joinedLogs, isNot(contains('anotherTokenValue99')));
      expect(joinedLogs, contains('[REDACTED]'));

      await supervisor.stop();
    });

    test('restarts with bounded backoff on unexpected exit and stops after maxRestarts', () async {
      final runner = FakeDshProcessRunner((_, _) => FakeDshProcessHandle());
      final delays = <Duration>[];
      final httpClient = MockClient(
        (_) async => http.Response('ok', 200),
      );

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
          maxRestarts: 2,
          restartBaseDelay: const Duration(milliseconds: 100),
          maxRestartDelay: const Duration(milliseconds: 500),
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 49154,
        tokenGenerator: DshRuntimeSupervisor.generateSecureLaunchToken,
        delayFn: (d) async => delays.add(d),
      );

      await supervisor.start();
      expect(supervisor.state.phase, DshRuntimePhase.ready);
      expect(runner.spawned, hasLength(1));

      // Crash 1 -> restartCount 1
      runner.spawned[0].completeExit(1);
      await Future<void>.delayed(Duration.zero);
      await Future<void>.delayed(Duration.zero);
      expect(runner.spawned, hasLength(2));
      expect(supervisor.state.phase, DshRuntimePhase.ready);
      expect(supervisor.state.restartCount, 1);

      // Crash 2 -> restartCount 2
      runner.spawned[1].completeExit(1);
      await Future<void>.delayed(Duration.zero);
      await Future<void>.delayed(Duration.zero);
      expect(runner.spawned, hasLength(3));
      expect(supervisor.state.phase, DshRuntimePhase.ready);
      expect(supervisor.state.restartCount, 2);

      // Crash 3 -> exceeds maxRestarts (2) -> error state
      runner.spawned[2].completeExit(137);
      await Future<void>.delayed(Duration.zero);
      await Future<void>.delayed(Duration.zero);
      expect(runner.spawned, hasLength(3));
      expect(supervisor.state.phase, DshRuntimePhase.error);
      expect(supervisor.state.errorMessage, contains('exceeded max restarts'));
      expect(
        delays.where((d) => d.inMilliseconds >= 100),
        <Duration>[
          const Duration(milliseconds: 100),
          const Duration(milliseconds: 200),
        ],
      );
    });

    test('stop() sends SIGTERM and escalates to SIGKILL after grace period', () async {
      final stubbornProcess = FakeDshProcessHandle(exitOnSigterm: false);
      final runner = FakeDshProcessRunner((_, _) => stubbornProcess);
      final httpClient = MockClient((_) async => http.Response('ok', 200));

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
          shutdownGracePeriod: const Duration(milliseconds: 20),
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 49155,
        tokenGenerator: () => 'token-shutdown-test',
        delayFn: (_) async {},
      );

      await supervisor.start();
      expect(supervisor.state.phase, DshRuntimePhase.ready);

      await supervisor.stop();

      expect(stubbornProcess.receivedSignals, <ProcessSignal>[
        ProcessSignal.sigterm,
        ProcessSignal.sigkill,
      ]);
      expect(supervisor.state.phase, DshRuntimePhase.stopped);
      expect(supervisor.state.endpointUri, isNull);
      expect(supervisor.state.launchToken, isNull);
    });

    test('mobile mode skips local node spawn and requires https remote endpoint', () async {
      final runner = FakeDshProcessRunner((_, _) => FakeDshProcessHandle());

      // Unconfigured -> disconnected
      final unconfigured = DshRuntimeSupervisor(
        config: const DshRuntimeConfig(
          isMobilePlatform: true,
          remoteEndpointUri: null,
        ),
        processRunner: runner,
      );
      await unconfigured.start();
      expect(unconfigured.state.phase, DshRuntimePhase.disconnected);
      expect(runner.calls, isEmpty);

      // Insecure http:// -> error (no TLS downgrade)
      final insecure = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: true,
          remoteEndpointUri: Uri.parse('http://ai-desktop.svc.plus'),
        ),
        processRunner: runner,
      );
      await insecure.start();
      expect(insecure.state.phase, DshRuntimePhase.error);
      expect(runner.calls, isEmpty);

      // Valid https:// -> ready
      final valid = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: true,
          remoteEndpointUri: Uri.parse('https://ai-desktop.svc.plus'),
        ),
        processRunner: runner,
      );
      await valid.start();
      expect(valid.state.phase, DshRuntimePhase.ready);
      expect(
        valid.state.endpointUri,
        Uri.parse('https://ai-desktop.svc.plus'),
      );
      expect(valid.state.launchToken, isNull);
      expect(runner.calls, isEmpty);
    });

    test('captures dsh web authenticated URL from stdout and scrubs token', () async {
      late FakeDshProcessHandle handle;
      final runner = FakeDshProcessRunner((_, _) {
        handle = FakeDshProcessHandle();
        return handle;
      });
      final probedUrls = <Uri>[];
      const dshProcessToken = 'dsh-proc-token-999';

      final httpClient = MockClient((request) async {
        expect(request.followRedirects, isFalse);
        probedUrls.add(request.url);
        if (request.url.queryParameters['token'] == dshProcessToken) {
          return http.Response('', 302, headers: <String, String>{'location': '/'});
        }
        // Emit the dsh web line right after first unauthenticated 401 probe.
        handle.emitStdout(
          'dsh web: http://127.0.0.1:49160/?token=$dshProcessToken',
        );
        return http.Response('Unauthorized', 401);
      });

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
          healthPollInterval: Duration.zero,
          startupTimeout: const Duration(seconds: 2),
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 49160,
        tokenGenerator: () => 'supervisor-launch-token',
        delayFn: (_) async {},
      );

      await supervisor.start();

      expect(supervisor.state.phase, DshRuntimePhase.ready);
      expect(
        supervisor.state.endpointUri,
        Uri.parse('http://127.0.0.1:49160/?token=$dshProcessToken'),
      );
      expect(supervisor.state.launchToken, dshProcessToken);
      expect(supervisor.state.toString(), isNot(contains(dshProcessToken)));
      expect(supervisor.state.logs.join('\n'), isNot(contains(dshProcessToken)));
      expect(
        probedUrls.any((u) => u.queryParameters['token'] == dshProcessToken),
        isTrue,
      );

      await supervisor.stop();
    });
  });
}
