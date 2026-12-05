import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:xworkmate/mobile/mobile_host_catalog.dart';
import 'package:xworkmate/mobile/mobile_session_models.dart';
import 'package:xworkmate/shell/dsh_runtime_supervisor.dart';
import 'package:xworkmate/shell/native_bridge.dart';
import 'package:xworkmate/shell/shell_app.dart';

class _FakeSecureStore implements ShellSecureStore {
  final Map<String, String> _values = <String, String>{};

  @override
  Future<String?> read(String key) async => _values[key];

  @override
  Future<void> write(String key, String value) async {
    _values[key] = value;
  }

  @override
  Future<void> delete(String key) async {
    _values.remove(key);
  }
}

void main() {
  group('MobileWorkspaceShell (Phase 1 Orca-Style UI + Xconnect-one Catalog)', () {
    testWidgets('shows disconnected view inside mobile shell when no host is configured', (
      tester,
    ) async {
      final supervisor = DshRuntimeSupervisor(
        config: const DshRuntimeConfig(
          isMobilePlatform: true,
          remoteEndpointUri: null,
        ),
      );
      addTearDown(supervisor.dispose);

      final catalog = MobileHostCatalogController(
        secureStore: _FakeSecureStore(),
      );
      addTearDown(catalog.dispose);

      await tester.pumpWidget(
        XWorkmateShellApp(
          supervisor: supervisor,
          mobileHostCatalog: catalog,
          nativeBridge: NativeBridgeDispatcher(operatingSystem: 'ios'),
          webViewBuilder: (_, _, _, _) =>
              const SizedBox(key: Key('shell_webview')),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('mobile_workspace_shell')), findsOneWidget);
      expect(find.byKey(const Key('shell_disconnected_view')), findsOneWidget);
      expect(find.byKey(const Key('mobile_add_host_button')), findsOneWidget);
      expect(find.byKey(const Key('shell_webview')), findsNothing);
    });

    testWidgets('renders Orca-style Needs You home, host switcher, and session canvas when connected', (
      tester,
    ) async {
      final store = _FakeSecureStore();
      final catalog = MobileHostCatalogController(secureStore: store);
      addTearDown(catalog.dispose);

      await catalog.addHost(
        name: 'Mac Studio · 办公室',
        endpointUri: Uri.parse('https://mac-studio.xconnect.internal'),
        xconnectNodeId: 'xc-mac-01',
        permissionTier: MobilePermissionTier.approve,
        authToken: 'test-bridge-token',
      );
      await catalog.addHost(
        name: 'Linux GPU Node',
        endpointUri: Uri.parse('https://gpu-01.xconnect.internal'),
        xconnectNodeId: 'xc-gpu-02',
        permissionTier: MobilePermissionTier.full,
        authToken: 'test-bridge-token-2',
      );
      await catalog.selectHost(catalog.hosts.first.id);

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: true,
          remoteEndpointUri: catalog.activeHost!.endpointUri,
        ),
      );
      addTearDown(supervisor.dispose);

      final needsYou = <MobileNeedsYouItem>[
        MobileNeedsYouItem(
          id: 'gate-sre-1',
          hostId: catalog.activeHost!.id,
          sessionId: 'sess-sre-1',
          kind: MobileNeedsYouKind.sreApproval,
          title: 'SRE 4-Bot 闭环 · 待人工审批放行',
          summary: 'referrals-api 最小补丁回归通过，等待放行 Draft PR #412',
          severity: 'P1',
        ),
      ];
      final sessions = <MobileSessionSummary>[
        MobileSessionSummary(
          id: 'sess-sre-1',
          hostId: catalog.activeHost!.id,
          title: '观测驱动 SRE 自动闭环',
          workspace: 'xworkmate-bridge',
          agentKind: 'Codex + AgentTeams',
          status: MobileSessionStatus.needsInput,
          unreadCount: 2,
          changedFilesCount: 3,
          lastMessagePreview: '已完成最小修复补丁并通过单元测试，请审批。',
        ),
      ];

      await tester.pumpWidget(
        XWorkmateShellApp(
          supervisor: supervisor,
          mobileHostCatalog: catalog,
          initialMobileNeedsYou: needsYou,
          initialMobileSessions: sessions,
          nativeBridge: NativeBridgeDispatcher(operatingSystem: 'ios'),
          webViewBuilder: (_, endpointUri, _, _) => Container(
            key: const Key('shell_webview'),
            alignment: Alignment.center,
            child: Text('DSH:${endpointUri.host}'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Home sections present
      expect(find.byKey(const Key('mobile_orca_home')), findsOneWidget);
      expect(find.byKey(const Key('mobile_host_switcher')), findsOneWidget);
      expect(find.byKey(const Key('mobile_needs_you_section')), findsOneWidget);
      expect(find.byKey(const Key('mobile_sessions_section')), findsOneWidget);
      expect(find.byKey(const Key('mobile_composer_bar')), findsOneWidget);

      // Approve Needs You item -> updates state cleanly
      await tester.tap(find.byKey(const Key('mobile_needs_you_approve_gate-sre-1')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('mobile_needs_you_approve_gate-sre-1')), findsNothing);

      // Open Host Catalog sheet and switch to second Xconnect-one host
      await tester.tap(find.byKey(const Key('mobile_host_switcher')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('mobile_host_catalog_sheet')), findsOneWidget);

      await tester.tap(find.byKey(Key('mobile_host_tile_${catalog.hosts[1].id}')));
      await tester.pumpAndSettle();
      expect(
        supervisor.state.endpointUri,
        Uri.parse('https://gpu-01.xconnect.internal'),
      );

      // Switch back to first host to open its session canvas
      await tester.tap(find.byKey(const Key('mobile_host_switcher')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(Key('mobile_host_tile_${catalog.hosts[0].id}')));
      await tester.pumpAndSettle();

      // Tap session card -> opens Orca-style Chat <-> Terminal session canvas
      await tester.tap(find.byKey(const Key('mobile_session_card_sess-sre-1')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('mobile_session_canvas')), findsOneWidget);
      expect(find.byKey(const Key('mobile_terminal_soft_keys')), findsNothing);

      // Switch to Terminal mode -> reveals mobile soft-key bar (Esc, Tab, Ctrl+C...)
      await tester.tap(find.byKey(const Key('mobile_mode_terminal')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('mobile_terminal_soft_keys')), findsOneWidget);
      expect(find.byKey(const Key('mobile_soft_key_esc')), findsOneWidget);
      expect(find.byKey(const Key('mobile_soft_key_ctrl_c')), findsOneWidget);

      // Open Right Drawer Git Diff review
      await tester.tap(find.byKey(const Key('mobile_diff_drawer_button')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('mobile_diff_drawer')), findsOneWidget);
    });

    testWidgets('opens full DSH WebView on demand and returns to disconnected on sign out', (
      tester,
    ) async {
      final catalog = MobileHostCatalogController(
        secureStore: _FakeSecureStore(),
      );
      addTearDown(catalog.dispose);

      await catalog.addHost(
        name: 'Home Mac',
        endpointUri: Uri.parse('https://home-mac.xconnect.internal'),
        authToken: 'valid-token',
      );

      final supervisor = DshRuntimeSupervisor(
        config: DshRuntimeConfig(
          isMobilePlatform: true,
          remoteEndpointUri: catalog.activeHost!.endpointUri,
        ),
      );
      addTearDown(supervisor.dispose);

      await tester.pumpWidget(
        XWorkmateShellApp(
          supervisor: supervisor,
          mobileHostCatalog: catalog,
          nativeBridge: NativeBridgeDispatcher(operatingSystem: 'android'),
          webViewBuilder: (_, endpointUri, _, _) => Container(
            key: const Key('shell_webview'),
            child: Text(endpointUri.toString()),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('mobile_open_dsh_webview')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('shell_webview')), findsOneWidget);

      // Exit WebView back to Orca Home
      await tester.tap(find.byKey(const Key('mobile_exit_dsh_webview')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('mobile_orca_home')), findsOneWidget);

      // Sign out / disconnect from Host Catalog sheet -> returns to disconnected state
      await tester.tap(find.byKey(const Key('mobile_host_switcher')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('mobile_sign_out_disconnect')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('shell_disconnected_view')), findsOneWidget);
      expect(supervisor.state.phase, DshRuntimePhase.disconnected);
    });
  });
}
