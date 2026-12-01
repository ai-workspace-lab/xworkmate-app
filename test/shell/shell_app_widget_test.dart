import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:xworkmate/shell/dsh_runtime_supervisor.dart';
import 'package:xworkmate/shell/native_bridge.dart';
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
  });
}
