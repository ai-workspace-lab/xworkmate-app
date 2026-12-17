import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:xworkmate/shell/dsh_runtime_supervisor.dart';
import 'package:xworkmate/shell/native_bridge.dart';
import 'package:xworkmate/shell/profile_snapshot_manager.dart';
import 'package:xworkmate/shell/shell_app.dart';
import 'package:xworkmate/shell/shell_webview_page.dart';

import 'dsh_runtime_supervisor_test.dart';

void main() {
  group('XWorkmateShellApp & ShellWebViewPage', () {
    late Directory tempRoot;
    late Directory runtimeDir;
    late Directory homeDir;

    setUp(() {
      tempRoot = Directory.systemTemp.createTempSync('xworkmate_shell_widget_');
      runtimeDir = Directory('${tempRoot.path}/dsh-runtime')
        ..createSync(recursive: true);
      File('${runtimeDir.path}/distro.manifest.json')
          .writeAsStringSync('{"name":"xworkmate-dsh-distro"}');
      Directory('${runtimeDir.path}/dist').createSync(recursive: true);
      File('${runtimeDir.path}/dist/host.mjs').writeAsStringSync('// host\n');
      Directory('${runtimeDir.path}/node/bin').createSync(recursive: true);
      File('${runtimeDir.path}/node/bin/node').writeAsStringSync('');
      homeDir = Directory('${tempRoot.path}/dsh-home');
    });

    tearDown(() {
      if (tempRoot.existsSync()) {
        tempRoot.deleteSync(recursive: true);
      }
    });

    testWidgets('transitions from shell_loading_view to shell_webview when ready', (
      tester,
    ) async {
      final probeGate = Completer<void>();
      final runner = FakeDshProcessRunner((_, _) => FakeDshProcessHandle());
      final httpClient = MockClient((_) async {
        await probeGate.future;
        return http.Response('ok', 200);
      });

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 50123,
        tokenGenerator: () => 'widget-test-token',
        delayFn: (_) async {},
      );
      addTearDown(supervisor.dispose);

      Uri? loadedEndpoint;
      String? loadedToken;

      await tester.pumpWidget(
        XWorkmateShellApp(
          supervisor: supervisor,
          nativeBridge: NativeBridgeDispatcher(operatingSystem: 'macos'),
          webViewBuilder: (context, endpointUri, launchToken, bridge) {
            loadedEndpoint = endpointUri;
            loadedToken = launchToken;
            return Container(
              key: const Key('shell_webview'),
              alignment: Alignment.center,
              child: Text('WebView:${endpointUri.toString()}'),
            );
          },
        ),
      );

      // Initially loading while health probe is pending.
      await tester.pump();
      expect(find.byKey(const Key('shell_loading_view')), findsOneWidget);
      expect(find.byKey(const Key('shell_webview')), findsNothing);

      // Complete health probe -> transitions to WebView.
      probeGate.complete();
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('shell_loading_view')), findsNothing);
      expect(find.byKey(const Key('shell_webview')), findsOneWidget);
      expect(loadedEndpoint, Uri.parse('http://127.0.0.1:50123'));
      expect(loadedToken, 'widget-test-token');
    });

    testWidgets('shows shell_error_view with scrubbed logs and retries via shell_retry_button', (
      tester,
    ) async {
      var attempt = 0;
      late FakeDshProcessHandle firstHandle;
      final runner = FakeDshProcessRunner((_, _) {
        final handle = FakeDshProcessHandle();
        if (attempt == 0) {
          firstHandle = handle;
        }
        attempt++;
        return handle;
      });
      final httpClient = MockClient((_) async {
        if (attempt <= 1) {
          firstHandle.emitStderr('startup failed with token=secret-crash-token');
          firstHandle.completeExit(1);
          return http.Response('unavailable', 503);
        }
        return http.Response('ok', 200);
      });

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 50124,
        tokenGenerator: () => 'secret-crash-token',
        delayFn: (_) async {},
      );
      addTearDown(supervisor.dispose);

      await tester.pumpWidget(
        XWorkmateShellApp(
          supervisor: supervisor,
          nativeBridge: NativeBridgeDispatcher(operatingSystem: 'macos'),
          webViewBuilder: (context, endpointUri, launchToken, bridge) {
            return const SizedBox(key: Key('shell_webview'));
          },
        ),
      );

      await tester.pumpAndSettle();

      expect(find.byKey(const Key('shell_error_view')), findsOneWidget);
      expect(find.byKey(const Key('shell_retry_button')), findsOneWidget);
      expect(find.textContaining('secret-crash-token'), findsNothing);
      expect(find.textContaining('[REDACTED]'), findsOneWidget);

      // Tap retry -> second attempt succeeds and renders shell_webview.
      final btnFinder = find.byKey(const Key('shell_retry_button'));
      await tester.tap(btnFinder);
      await tester.pump();
      // Give FakeAsync / real async microtasks & timers a tick to run retry().
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20)));
      await tester.pumpAndSettle();

      expect(
        supervisor.state.phase,
        DshRuntimePhase.ready,
        reason: 'state=${supervisor.state} calls=${runner.calls.length}',
      );
      expect(find.byKey(const Key('shell_error_view')), findsNothing);
      expect(find.byKey(const Key('shell_webview')), findsOneWidget);
    });

    testWidgets('shows shell_disconnected_view on mobile when unconfigured', (
      tester,
    ) async {
      final supervisor = DshRuntimeSupervisor(
        config: const DshRuntimeConfig(
          isMobilePlatform: true,
          remoteEndpointUri: null,
        ),
      );
      addTearDown(supervisor.dispose);

      await tester.pumpWidget(
        XWorkmateShellApp(
          supervisor: supervisor,
          nativeBridge: NativeBridgeDispatcher(operatingSystem: 'ios'),
          webViewBuilder: (_, _, _, _) =>
              const SizedBox(key: Key('shell_webview')),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('shell_disconnected_view')), findsOneWidget);
      expect(find.byKey(const Key('shell_webview')), findsNothing);
    });

    test('origin and loopback launch header helpers enforce strict boundaries', () {
      final loopback = Uri.parse('http://127.0.0.1:49152');
      expect(
        isSameWebOrigin(Uri.parse('http://127.0.0.1:49152/chat'), loopback),
        isTrue,
      );
      expect(
        isSameWebOrigin(Uri.parse('http://127.0.0.1:49153/chat'), loopback),
        isFalse,
      );
      expect(
        isSameWebOrigin(Uri.parse('https://evil.example.com'), loopback),
        isFalse,
      );

      expect(
        buildLoopbackLaunchHeaders(loopback, 'abc-token'),
        <String, String>{'X-XWorkmate-Launch-Token': 'abc-token'},
      );
      expect(
        buildLoopbackLaunchHeaders(
          Uri.parse('https://ai-desktop.svc.plus'),
          'abc-token',
        ),
        isEmpty,
      );
    });

    testWidgets('renders safe mode banner and exits safe mode via shell_exit_safe_mode_button', (
      tester,
    ) async {
      final runner = FakeDshProcessRunner((_, _) => FakeDshProcessHandle());
      final httpClient = MockClient((_) async => http.Response('ok', 200));

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 50125,
        tokenGenerator: () => 'safe-mode-token',
        delayFn: (_) async {},
      );
      addTearDown(supervisor.dispose);

      await tester.pumpWidget(
        XWorkmateShellApp(
          supervisor: supervisor,
          autoStart: false,
          webViewBuilder: (_, _, _, _) =>
              const SizedBox(key: Key('shell_webview')),
        ),
      );

      await tester.runAsync(() => supervisor.start(safeMode: true));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('shell_safe_mode_banner')), findsOneWidget);
      expect(
        find.byKey(const Key('shell_exit_safe_mode_button')),
        findsOneWidget,
      );
      expect(runner.calls.last.arguments, contains('--safe-mode'));

      await tester.tap(find.byKey(const Key('shell_exit_safe_mode_button')));
      await tester.pump();
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pumpAndSettle();

      expect(supervisor.state.isSafeMode, isFalse);
      expect(find.byKey(const Key('shell_safe_mode_banner')), findsNothing);
      expect(runner.calls.last.arguments, isNot(contains('--safe-mode')));
    });

    testWidgets('renders ShellRecoveryView with LKG rollback, snapshot timeline, safe mode, and diagnostics export', (
      tester,
    ) async {
      final profileDir = Directory('${homeDir.path}/profiles/xworkmate-distro')
        ..createSync(recursive: true);
      final pkgFile = File('${profileDir.path}/package.json')
        ..writeAsStringSync('{"dependencies":{"dshmarket":"1.85.1"}}');

      final snapshotManager = ProfileSnapshotManager(userHomeDir: homeDir.path);
      final lkg = await snapshotManager.captureLkgIfChanged();
      expect(lkg, isNotNull);

      final runner = FakeDshProcessRunner((_, _) => FakeDshProcessHandle());
      final httpClient = MockClient((_) async => http.Response('ok', 200));

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 50126,
        tokenGenerator: () => 'recovery-view-token',
        delayFn: (_) async {},
        snapshotManager: snapshotManager,
      );
      addTearDown(supervisor.dispose);

      var exportInvoked = false;

      await tester.pumpWidget(
        XWorkmateShellApp(
          supervisor: supervisor,
          autoStart: false,
          onExportDiagnostics: (context, sup) async {
            exportInvoked = true;
            await sup.exportDiagnostics('${tempRoot.path}/exported-diag.zip');
          },
          webViewBuilder: (_, _, _, _) =>
              const SizedBox(key: Key('shell_webview')),
        ),
      );

      await tester.runAsync(() => supervisor.start());
      await tester.pumpAndSettle();

      // Corrupt profile and trigger HTTP 431 WebView failure.
      pkgFile.writeAsStringSync('{"dependencies":{"broken":"9.9.9"}}');
      supervisor.reportWebViewFailure(
        reason: 'Request Header Fields Too Large',
        httpStatusCode: 431,
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('shell_error_view')), findsOneWidget);
      expect(find.byKey(const Key('shell_recovery_view')), findsOneWidget);
      expect(find.byKey(const Key('shell_retry_button')), findsOneWidget);
      expect(find.byKey(const Key('shell_rollback_lkg_button')), findsOneWidget);
      expect(find.byKey(const Key('shell_safe_mode_button')), findsOneWidget);
      expect(
        find.byKey(const Key('shell_snapshot_timeline_list')),
        findsOneWidget,
      );
      expect(
        find.byKey(Key('shell_snapshot_rollback_${lkg!.snapshotId}')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('shell_export_diagnostics_button')),
        findsOneWidget,
      );

      // Export diagnostics button works.
      await tester.tap(find.byKey(const Key('shell_export_diagnostics_button')));
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      expect(exportInvoked, isTrue);
      expect(File('${tempRoot.path}/exported-diag.zip').existsSync(), isTrue);

      // Rollback LKG restores package.json and returns to ready WebView.
      await tester.tap(find.byKey(const Key('shell_rollback_lkg_button')));
      await tester.pump();
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 30)),
      );
      await tester.pumpAndSettle();

      expect(supervisor.state.phase, DshRuntimePhase.ready);
      expect(pkgFile.readAsStringSync(), contains('dshmarket'));
      expect(find.byKey(const Key('shell_webview')), findsOneWidget);
    });

    testWidgets('XWorkmateShellApp wires NativeBridgeDispatcher lifecycle methods to supervisor', (
      tester,
    ) async {
      final runner = FakeDshProcessRunner((_, _) => FakeDshProcessHandle());
      final httpClient = MockClient((_) async => http.Response('ok', 200));
      final bridge = NativeBridgeDispatcher(operatingSystem: 'macos');

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 50127,
        tokenGenerator: () => 'bridge-wire-token',
        delayFn: (_) async {},
      );
      addTearDown(supervisor.dispose);

      await tester.pumpWidget(
        XWorkmateShellApp(
          supervisor: supervisor,
          nativeBridge: bridge,
          webViewBuilder: (_, _, _, _) =>
              const SizedBox(key: Key('shell_webview')),
        ),
      );
      await tester.pumpAndSettle();

      expect(supervisor.state.uiReadyConfirmed, isFalse);

      final readyRes = await tester.runAsync(
        () => bridge.dispatch(
          jsonEncode(<String, dynamic>{'id': 1, 'method': 'reportUiReady'}),
        ),
      );
      expect(readyRes?.ok, isTrue);
      await tester.pumpAndSettle();
      expect(supervisor.state.uiReadyConfirmed, isTrue);

      final safeRes = await tester.runAsync(
        () => bridge.dispatch(
          jsonEncode(<String, dynamic>{'id': 2, 'method': 'enterSafeMode'}),
        ),
      );
      expect(safeRes?.ok, isTrue);
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pumpAndSettle();
      expect(supervisor.state.isSafeMode, isTrue);
      expect(find.byKey(const Key('shell_safe_mode_banner')), findsOneWidget);
    });

    test('ShellWebViewWatchdog reports HTTP 431, main-frame errors, and white-screen timeout', () async {
      final runner = FakeDshProcessRunner((_, _) => FakeDshProcessHandle());
      final httpClient = MockClient((_) async => http.Response('ok', 200));
      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 50128,
        tokenGenerator: () => 'watchdog-token',
        delayFn: (_) async {},
      );
      addTearDown(supervisor.dispose);

      await supervisor.start();
      final endpoint = supervisor.state.endpointUri!;

      final watchdog = ShellWebViewWatchdog(
        supervisor: supervisor,
        endpointUri: endpoint,
        uiReadyTimeout: const Duration(milliseconds: 30),
      );
      addTearDown(watchdog.dispose);

      // Subresource error is ignored.
      watchdog.handleWebResourceError(
        const WebResourceError(
          errorCode: -1,
          description: 'subresource failed',
          isForMainFrame: false,
        ),
      );
      expect(supervisor.state.phase, DshRuntimePhase.ready);

      // When uiReadyConfirmed happens before timeout, white-screen watchdog cancels.
      watchdog.handlePageFinished(endpoint.toString());
      await supervisor.reportUiReady();
      await Future<void>.delayed(const Duration(milliseconds: 60));
      expect(supervisor.state.phase, DshRuntimePhase.ready);

      // Fresh launch without reportUiReady triggers white-screen watchdog.
      await supervisor.retry();
      final watchdog2 = ShellWebViewWatchdog(
        supervisor: supervisor,
        endpointUri: supervisor.state.endpointUri!,
        uiReadyTimeout: const Duration(milliseconds: 25),
      );
      addTearDown(watchdog2.dispose);
      watchdog2.handlePageFinished(supervisor.state.endpointUri!.toString());
      await Future<void>.delayed(const Duration(milliseconds: 60));
      expect(supervisor.state.phase, DshRuntimePhase.error);
      expect(supervisor.state.errorMessage, contains('white-screen watchdog'));

      // When uiReadyConfirmed happens asynchronously after handlePageFinished
      // (simulating MutationObserver -> reportUiReady() bridge delivery), the
      // watchdog timer is cancelled.
      await supervisor.retry();
      final watchdogAsync = ShellWebViewWatchdog(
        supervisor: supervisor,
        endpointUri: supervisor.state.endpointUri!,
        uiReadyTimeout: const Duration(milliseconds: 50),
      );
      addTearDown(watchdogAsync.dispose);
      watchdogAsync.handlePageFinished(supervisor.state.endpointUri!.toString());
      await Future<void>.delayed(const Duration(milliseconds: 10));
      await supervisor.reportUiReady();
      await Future<void>.delayed(const Duration(milliseconds: 60));
      expect(supervisor.state.phase, DshRuntimePhase.ready);
      expect(supervisor.state.uiReadyConfirmed, isTrue);

      // Probe script exposes DOM readiness detection and idempotent bridge call.
      expect(
        ShellWebViewPage.uiReadyProbeJavaScript,
        contains('window.xworkmateNative.reportUiReady()'),
      );
      expect(
        ShellWebViewPage.uiReadyProbeJavaScript,
        contains('MutationObserver'),
      );
      expect(
        ShellWebViewPage.uiReadyProbeJavaScript,
        contains('__xworkmateUiReadySent'),
      );

      // HTTP 431 triggers error immediately.
      await supervisor.retry();
      final watchdog3 = ShellWebViewWatchdog(
        supervisor: supervisor,
        endpointUri: supervisor.state.endpointUri!,
      );
      addTearDown(watchdog3.dispose);
      watchdog3.handleHttpError(
        HttpResponseError(
          response: WebResourceResponse(
            uri: supervisor.state.endpointUri,
            statusCode: 431,
          ),
        ),
      );
      expect(supervisor.state.phase, DshRuntimePhase.error);
      expect(supervisor.state.errorMessage, contains('HTTP 431'));

      // Main-frame WebResourceError triggers error immediately.
      await supervisor.retry();
      final watchdog4 = ShellWebViewWatchdog(
        supervisor: supervisor,
        endpointUri: supervisor.state.endpointUri!,
      );
      addTearDown(watchdog4.dispose);
      watchdog4.handleWebResourceError(
        const WebResourceError(
          errorCode: -1004,
          description: 'Connection refused',
          isForMainFrame: true,
        ),
      );
      expect(supervisor.state.phase, DshRuntimePhase.error);
      expect(supervisor.state.errorMessage, contains('Connection refused'));
    });

    testWidgets('ShellWebViewPage switches warm Beakro and Slack embedded web panes and hides cleanly', (
      tester,
    ) async {
      final runner = FakeDshProcessRunner((_, _) => FakeDshProcessHandle());
      final httpClient = MockClient((_) async => http.Response('ok', 200));
      final bridge = NativeBridgeDispatcher(operatingSystem: 'macos');

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: false,
          isDebugMode: false,
          bundledRuntimeDir: runtimeDir.path,
          userHomeDir: homeDir.path,
        ),
        processRunner: runner,
        httpClient: httpClient,
        portPicker: () async => 50129,
        tokenGenerator: () => 'embedded-pane-token',
        delayFn: (_) async {},
      );
      addTearDown(supervisor.dispose);

      await tester.runAsync(() => supervisor.start());

      await tester.pumpWidget(
        MaterialApp(
          home: ShellWebViewPage(
            supervisor: supervisor,
            nativeBridge: bridge,
            webViewBuilder: (_, _, _, _) =>
                const SizedBox(key: Key('shell_webview')),
            embeddedWebPaneBuilder: (_, paneId, initialUrl) => Text(
              'Pane:$paneId:${initialUrl.toString()}',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('shell_webview')), findsOneWidget);
      expect(find.byKey(const Key('embedded_web_pane_beakro')), findsNothing);
      expect(find.byKey(const Key('embedded_web_pane_slack')), findsNothing);

      final showBeakroRes = await tester.runAsync(
        () => bridge.dispatch(
          jsonEncode(<String, dynamic>{
            'id': 1,
            'method': 'showEmbeddedWebPane',
            'params': <String, dynamic>{
              'id': 'beakro',
              'url': 'https://beakro.guance.com/',
              'left': 60,
              'top': 44,
              'width': 640,
              'height': 480,
            },
          }),
        ),
      );
      expect(showBeakroRes?.ok, isTrue);
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('embedded_web_pane_beakro')), findsOneWidget);
      expect(find.text('Pane:beakro:https://beakro.guance.com/'), findsOneWidget);

      final showSlackRes = await tester.runAsync(
        () => bridge.dispatch(
          jsonEncode(<String, dynamic>{
            'id': 2,
            'method': 'showEmbeddedWebPane',
            'params': <String, dynamic>{
              'id': 'slack',
              'url': 'https://app.slack.com/client',
              'left': 60,
              'top': 44,
              'width': 640,
              'height': 480,
            },
          }),
        ),
      );
      expect(showSlackRes?.ok, isTrue);
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('embedded_web_pane_slack')), findsOneWidget);
      expect(find.byKey(const Key('embedded_web_pane_beakro')), findsNothing);

      final hideRes = await tester.runAsync(
        () => bridge.dispatch(
          jsonEncode(<String, dynamic>{'id': 3, 'method': 'hideEmbeddedWebPane'}),
        ),
      );
      expect(hideRes?.ok, isTrue);
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('embedded_web_pane_beakro')), findsNothing);
      expect(find.byKey(const Key('embedded_web_pane_slack')), findsNothing);
    });
  });
}
