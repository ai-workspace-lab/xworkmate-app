import 'dart:async';
import 'dart:io';
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import '../mobile/mobile_host_catalog.dart';
import '../mobile/mobile_session_models.dart';
import '../mobile/mobile_workspace_shell.dart';
import 'dsh_runtime_supervisor.dart';
import 'native_bridge.dart';
import 'shell_webview_page.dart';

/// Root Flutter widget for the XWorkmate DSH thin shell.
class XWorkmateShellApp extends StatefulWidget {
  const XWorkmateShellApp({
    super.key,
    this.supervisor,
    this.nativeBridge,
    this.webViewBuilder,
    this.mobileHostCatalog,
    this.initialMobileNeedsYou = const <MobileNeedsYouItem>[],
    this.initialMobileSessions = const <MobileSessionSummary>[],
    this.autoStart = true,
    this.uiReadyTimeout = const Duration(seconds: 15),
    this.onExportDiagnostics,
  });

  final DshRuntimeSupervisor? supervisor;
  final NativeBridgeDispatcher? nativeBridge;
  final ShellWebViewWidgetBuilder? webViewBuilder;
  final MobileHostCatalogController? mobileHostCatalog;
  final List<MobileNeedsYouItem> initialMobileNeedsYou;
  final List<MobileSessionSummary> initialMobileSessions;
  final bool autoStart;
  final Duration uiReadyTimeout;
  final ShellExportDiagnosticsHandler? onExportDiagnostics;

  @override
  State<XWorkmateShellApp> createState() => _XWorkmateShellAppState();
}

class _XWorkmateShellAppState extends State<XWorkmateShellApp> {
  static const MethodChannel _appLifecycleChannel = MethodChannel(
    'plus.svc.xworkmate/app_lifecycle',
  );

  late final DshRuntimeSupervisor _supervisor;
  late final bool _ownsSupervisor;
  late final NativeBridgeDispatcher _nativeBridge;
  AppLifecycleListener? _lifecycleListener;

  @override
  void initState() {
    super.initState();
    _ownsSupervisor = widget.supervisor == null;
    _supervisor = widget.supervisor ?? DshRuntimeSupervisor();
    _nativeBridge = widget.nativeBridge ?? NativeBridgeDispatcher();
    _nativeBridge.bindLifecycleHandlers(
      onUiReady: () => unawaited(_supervisor.reportUiReady()),
      onEnterSafeMode: () => unawaited(_supervisor.restartInSafeMode()),
      onTriggerRollbackLkg: () => unawaited(_supervisor.rollbackToLkg()),
    );

    _lifecycleListener = AppLifecycleListener(
      onExitRequested: () async {
        await _supervisor.stop();
        return AppExitResponse.exit;
      },
      onDetach: () {
        unawaited(_supervisor.stop());
      },
    );

    if (Platform.isMacOS) {
      _appLifecycleChannel.setMethodCallHandler(_handleMacAppLifecycleCall);
    }

    if (widget.autoStart) {
      unawaited(_supervisor.start());
    }
  }

  Future<dynamic> _handleMacAppLifecycleCall(MethodCall call) async {
    switch (call.method) {
      case 'prepareForExit':
        await _supervisor.stop();
        return null;
      case 'desktopStatusSnapshot':
        final state = _supervisor.state;
        final status = switch (state.phase) {
          DshRuntimePhase.ready => 'connected',
          DshRuntimePhase.starting || DshRuntimePhase.restarting => 'connecting',
          DshRuntimePhase.error => 'error',
          DshRuntimePhase.idle ||
          DshRuntimePhase.disconnected ||
          DshRuntimePhase.stopped => 'disconnected',
        };
        return <String, dynamic>{
          'connectionStatus': status,
          'connectionLabel': status == 'connected'
              ? 'Local DSH Ready'
              : state.phase.name,
          'runningTasks': 0,
          'pausedTasks': 0,
          'timedOutTasks': 0,
          'queuedTasks': 0,
          'scheduledTasks': 0,
          'failedTasks': 0,
          'totalTasks': 0,
          'badgeCount': 0,
        };
      default:
        return null;
    }
  }

  @override
  void dispose() {
    if (Platform.isMacOS) {
      _appLifecycleChannel.setMethodCallHandler(null);
    }
    _lifecycleListener?.dispose();
    if (_ownsSupervisor) {
      _supervisor.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'XWorkmate',
      debugShowCheckedModeBanner: false,
      localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      supportedLocales: const <Locale>[
        Locale('en'),
        Locale('zh'),
      ],
      theme: ThemeData(
        useMaterial3: true,
        brightness: Brightness.light,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF0058BD),
          surface: const Color(0xFFF8F9FA),
        ),
        scaffoldBackgroundColor: const Color(0xFFF8F9FA),
      ),
      darkTheme: ThemeData(
        useMaterial3: true,
        brightness: Brightness.dark,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF4B8FE8),
          brightness: Brightness.dark,
          surface: const Color(0xFF141422),
        ),
        scaffoldBackgroundColor: const Color(0xFF141422),
      ),
      themeMode: ThemeMode.system,
      home: _supervisor.isMobileMode
          ? MobileWorkspaceShell(
              supervisor: _supervisor,
              nativeBridge: _nativeBridge,
              hostCatalog: widget.mobileHostCatalog,
              webViewBuilder: widget.webViewBuilder,
              initialNeedsYou: widget.initialMobileNeedsYou,
              initialSessions: widget.initialMobileSessions,
            )
          : ShellWebViewPage(
              supervisor: _supervisor,
              nativeBridge: _nativeBridge,
              webViewBuilder: widget.webViewBuilder,
              uiReadyTimeout: widget.uiReadyTimeout,
              onExportDiagnostics: widget.onExportDiagnostics,
            ),
    );
  }
}
