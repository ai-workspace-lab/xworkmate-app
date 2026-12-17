import 'dart:async';

import 'package:file_selector/file_selector.dart' as file_selector;
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'dsh_runtime_supervisor.dart';
import 'embedded_web_pane.dart';
import 'native_bridge.dart';
import 'shell_recovery_view.dart';

export 'shell_recovery_view.dart'
    show ShellRecoveryView, ShellSafeModeBanner, ShellWebViewWatchdog, isSameWebOrigin;

/// Builder hook allowing headless widget tests to inject a stub WebView
/// without requiring a native platform view.
typedef ShellWebViewWidgetBuilder = Widget Function(
  BuildContext context,
  Uri endpointUri,
  String? launchToken,
  NativeBridgeDispatcher bridge,
);

/// Builder hook allowing widget tests to stub an embedded external web pane.
typedef EmbeddedWebPaneWidgetBuilder = Widget Function(
  BuildContext context,
  String paneId,
  Uri initialUrl,
);

/// Optional override hook for diagnostics export from the recovery sheet.
typedef ShellExportDiagnosticsHandler = Future<void> Function(
  BuildContext context,
  DshRuntimeSupervisor supervisor,
);

/// Pure helper returning initial request headers strictly for the local
/// loopback DSH origin.
Map<String, String> buildLoopbackLaunchHeaders(
  Uri endpointUri,
  String? launchToken,
) {
  if (launchToken == null || launchToken.isEmpty) {
    return const <String, String>{};
  }
  final isLoopback =
      endpointUri.scheme.toLowerCase() == 'http' &&
      endpointUri.host == '127.0.0.1';
  if (!isLoopback) {
    return const <String, String>{};
  }
  return <String, String>{'X-XWorkmate-Launch-Token': launchToken};
}

/// Thin shell host page rendering loading, WebView, safe-mode banner,
/// disconnected, or recovery views driven by [DshRuntimeSupervisor].
class ShellWebViewPage extends StatelessWidget {
  const ShellWebViewPage({
    super.key,
    required this.supervisor,
    required this.nativeBridge,
    this.webViewBuilder,
    this.embeddedWebPaneController,
    this.embeddedWebPaneBuilder,
    this.uiReadyTimeout = const Duration(seconds: 15),
    this.onExportDiagnostics,
  });

  final DshRuntimeSupervisor supervisor;
  final NativeBridgeDispatcher nativeBridge;
  final ShellWebViewWidgetBuilder? webViewBuilder;
  final EmbeddedWebPaneController? embeddedWebPaneController;
  final EmbeddedWebPaneWidgetBuilder? embeddedWebPaneBuilder;
  final Duration uiReadyTimeout;
  final ShellExportDiagnosticsHandler? onExportDiagnostics;

  /// JavaScript probe injected after bridge bootstrap to detect when the DSH
  /// frontend renders visible UI content and confirm readiness via
  /// `window.xworkmateNative.reportUiReady()`.
  static const String uiReadyProbeJavaScript = r'''
(function() {
  if (!window.xworkmateNative || window.__xworkmateUiReadySent) return;
  function isRendered() {
    var root = document.getElementById('root') || document.getElementById('app');
    if (root && root.childElementCount > 0) {
      if (typeof root.getBoundingClientRect !== 'function') return true;
      var rect = root.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) return true;
    }
    var text = document.body && document.body.innerText ? document.body.innerText.trim() : '';
    return text.length > 0;
  }
  var observer = null;
  var pollId = null;
  function cleanup() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (pollId !== null) {
      clearInterval(pollId);
      pollId = null;
    }
  }
  function notify() {
    if (window.__xworkmateUiReadySent) return;
    if (!isRendered()) return;
    window.__xworkmateUiReadySent = true;
    cleanup();
    Promise.resolve(window.xworkmateNative.reportUiReady()).catch(function() {});
  }
  if (isRendered()) {
    notify();
    return;
  }
  var startedAt = Date.now();
  if (typeof setInterval === 'function') {
    pollId = setInterval(function() {
      if (window.__xworkmateUiReadySent || Date.now() - startedAt > 30000) {
        cleanup();
        return;
      }
      if (isRendered()) {
        notify();
      }
    }, 250);
  }
  if (typeof MutationObserver !== 'function') return;
  observer = new MutationObserver(function() {
    if (isRendered()) {
      notify();
    }
  });
  var observeOpts = {
    childList: true,
    subtree: true,
    attributes: true,
    characterData: true
  };
  if (document.body) {
    observer.observe(document.body, observeOpts);
  } else if (typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', function() {
      if (isRendered()) {
        notify();
      } else if (document.body && observer) {
        observer.observe(document.body, observeOpts);
      }
    }, { once: true });
  }
})();
''';

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: supervisor,
      builder: (context, _) {
        final state = supervisor.state;
        switch (state.phase) {
          case DshRuntimePhase.ready:
            final endpoint = state.endpointUri;
            if (endpoint == null) {
              return _buildRecoveryView(
                context,
                state,
                'Runtime reported ready without an endpoint URI.',
              );
            }
            final builder = webViewBuilder ?? _buildDefaultWebView;
            final webView = _ShellEmbeddedWebPaneHost(
              nativeBridge: nativeBridge,
              controller: embeddedWebPaneController,
              paneBuilder: embeddedWebPaneBuilder,
              child: builder(
                context,
                endpoint,
                state.launchToken,
                nativeBridge,
              ),
            );
            if (!state.isSafeMode) {
              return webView;
            }
            return Scaffold(
              body: Column(
                children: <Widget>[
                  ShellSafeModeBanner(
                    onExitSafeMode: () =>
                        unawaited(supervisor.exitSafeModeAndRestart()),
                  ),
                  Expanded(child: webView),
                ],
              ),
            );

          case DshRuntimePhase.disconnected:
            return _ShellDisconnectedView(
              onRetry: () => unawaited(supervisor.retry()),
            );

          case DshRuntimePhase.error:
            return _buildRecoveryView(
              context,
              state,
              state.errorMessage ?? 'Unable to start XWorkmate runtime.',
            );

          case DshRuntimePhase.idle:
          case DshRuntimePhase.starting:
          case DshRuntimePhase.restarting:
          case DshRuntimePhase.stopped:
            return _ShellLoadingView(phase: state.phase);
        }
      },
    );
  }

  Widget _buildRecoveryView(
    BuildContext context,
    DshRuntimeState state,
    String errorMessage,
  ) {
    return ShellRecoveryView(
      errorMessage: errorMessage,
      recoveryReason: state.recoveryReason,
      logs: state.logs,
      snapshots: state.snapshots,
      lkgSnapshotId: state.lkgSnapshotId,
      onRetry: () => unawaited(supervisor.retry()),
      onRollbackLkg: state.lkgSnapshotId == null
          ? null
          : () => unawaited(supervisor.rollbackToLkg()),
      onRollbackSnapshot: (snapshotId) =>
          unawaited(supervisor.rollbackToSnapshot(snapshotId)),
      onEnterSafeMode: () => unawaited(supervisor.restartInSafeMode()),
      onExportDiagnostics: () => unawaited(_exportDiagnostics(context)),
    );
  }

  Future<void> _exportDiagnostics(BuildContext context) async {
    if (onExportDiagnostics != null) {
      await onExportDiagnostics!(context, supervisor);
      return;
    }
    try {
      final location = await file_selector.getSaveLocation(
        suggestedName: 'xworkmate-diagnostics.zip',
        confirmButtonText: 'Export',
      );
      if (location == null) {
        return;
      }
      await supervisor.exportDiagnostics(location.path);
    } catch (error, stackTrace) {
      debugPrint('[shell] export diagnostics failed: $error\n$stackTrace');
    }
  }

  Widget _buildDefaultWebView(
    BuildContext context,
    Uri endpointUri,
    String? launchToken,
    NativeBridgeDispatcher bridge,
  ) {
    return _DefaultDshWebView(
      key: const Key('shell_webview'),
      supervisor: supervisor,
      endpointUri: endpointUri,
      launchToken: launchToken,
      bridge: bridge,
      uiReadyTimeout: uiReadyTimeout,
    );
  }
}

class _DefaultDshWebView extends StatefulWidget {
  const _DefaultDshWebView({
    super.key,
    required this.supervisor,
    required this.endpointUri,
    required this.launchToken,
    required this.bridge,
    required this.uiReadyTimeout,
  });

  final DshRuntimeSupervisor supervisor;
  final Uri endpointUri;
  final String? launchToken;
  final NativeBridgeDispatcher bridge;
  final Duration uiReadyTimeout;

  @override
  State<_DefaultDshWebView> createState() => _DefaultDshWebViewState();
}

class _DefaultDshWebViewState extends State<_DefaultDshWebView> {
  late final WebViewController _controller;
  late ShellWebViewWatchdog _watchdog;

  @override
  void initState() {
    super.initState();
    _watchdog = _createWatchdog();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel(
        NativeBridgeDispatcher.jsChannelName,
        onMessageReceived: _handleBridgeMessage,
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: _handleNavigationRequest,
          onPageFinished: _handlePageFinished,
          onHttpError: (error) => _watchdog.handleHttpError(error),
          onWebResourceError: (error) => _watchdog.handleWebResourceError(error),
        ),
      );
    unawaited(_loadEndpoint());
  }

  ShellWebViewWatchdog _createWatchdog() => ShellWebViewWatchdog(
    supervisor: widget.supervisor,
    endpointUri: widget.endpointUri,
    uiReadyTimeout: widget.uiReadyTimeout,
  );

  @override
  void didUpdateWidget(covariant _DefaultDshWebView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.endpointUri != widget.endpointUri ||
        oldWidget.launchToken != widget.launchToken ||
        oldWidget.supervisor != widget.supervisor ||
        oldWidget.uiReadyTimeout != widget.uiReadyTimeout) {
      _watchdog.dispose();
      _watchdog = _createWatchdog();
      unawaited(_loadEndpoint());
    }
  }

  Future<void> _loadEndpoint() async {
    _watchdog.cancel();
    await _controller.loadRequest(
      widget.endpointUri,
      headers: buildLoopbackLaunchHeaders(
        widget.endpointUri,
        widget.launchToken,
      ),
    );
  }

  Future<void> _handleBridgeMessage(JavaScriptMessage message) async {
    final currentUrl = await _controller.currentUrl();
    final sourceUri = currentUrl == null ? null : Uri.tryParse(currentUrl);
    if (!isSameWebOrigin(sourceUri, widget.endpointUri)) {
      return;
    }
    final response = await widget.bridge.dispatch(
      message.message,
      sourceOrigin: sourceUri,
    );
    await _controller.runJavaScript(
      'window.__xworkmateNativeReceive && '
      'window.__xworkmateNativeReceive(${response.toJsonString()});',
    );
  }

  FutureOr<NavigationDecision> _handleNavigationRequest(
    NavigationRequest request,
  ) {
    final target = Uri.tryParse(request.url);
    if (isSameWebOrigin(target, widget.endpointUri)) {
      return NavigationDecision.navigate;
    }

    if (request.isMainFrame &&
        target != null &&
        target.scheme.toLowerCase() == 'https' &&
        target.userInfo.isEmpty) {
      unawaited(
        widget.bridge.openExternalUrl(request.url).catchError((Object error) {
          debugPrint('[shell] openExternalUrl failed: $error');
          return false;
        }),
      );
    }
    return NavigationDecision.prevent;
  }

  Future<void> _handlePageFinished(String url) async {
    final loadedUri = Uri.tryParse(url);
    if (!isSameWebOrigin(loadedUri, widget.endpointUri)) {
      return;
    }
    try {
      await _controller.runJavaScript(NativeBridgeDispatcher.bootstrapJavaScript);
      await _controller.runJavaScript(ShellWebViewPage.uiReadyProbeJavaScript);
    } finally {
      _watchdog.handlePageFinished(url);
    }
  }

  @override
  void dispose() {
    _watchdog.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return WebViewWidget(controller: _controller);
  }
}

class _ShellEmbeddedWebPaneHost extends StatefulWidget {
  const _ShellEmbeddedWebPaneHost({
    required this.nativeBridge,
    required this.child,
    this.controller,
    this.paneBuilder,
  });

  final NativeBridgeDispatcher nativeBridge;
  final EmbeddedWebPaneController? controller;
  final EmbeddedWebPaneWidgetBuilder? paneBuilder;
  final Widget child;

  @override
  State<_ShellEmbeddedWebPaneHost> createState() =>
      _ShellEmbeddedWebPaneHostState();
}

class _ShellEmbeddedWebPaneHostState extends State<_ShellEmbeddedWebPaneHost> {
  late EmbeddedWebPaneController _controller;
  late bool _ownsController;
  final Map<String, WebViewController> _paneControllers =
      <String, WebViewController>{};
  final Map<String, Uri> _loadedInitialUrls = <String, Uri>{};

  @override
  void initState() {
    super.initState();
    _ownsController = widget.controller == null;
    _controller = widget.controller ?? EmbeddedWebPaneController();
    _bindHandlers();
  }

  @override
  void didUpdateWidget(covariant _ShellEmbeddedWebPaneHost oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.controller != widget.controller) {
      _controller.bindControlHandler(null);
      if (_ownsController) {
        _controller.dispose();
      }
      _ownsController = widget.controller == null;
      _controller = widget.controller ?? EmbeddedWebPaneController();
      _bindHandlers();
    } else if (oldWidget.nativeBridge != widget.nativeBridge) {
      oldWidget.nativeBridge.bindEmbeddedWebPaneHandlers();
      _bindHandlers();
    }
  }

  void _bindHandlers() {
    _controller.bindControlHandler(_handleControlCommand);
    widget.nativeBridge.bindEmbeddedWebPaneHandlers(
      onShowEmbeddedWebPane: (id, url, bounds) async {
        _controller.showPane(id: id, url: url, bounds: bounds);
      },
      onHideEmbeddedWebPane: () async {
        _controller.hidePane();
      },
      onControlEmbeddedWebPane: (id, action, url) async {
        await _controller.controlPane(id: id, action: action, url: url);
      },
    );
  }

  WebViewController _ensurePaneWebViewController(String paneId, Uri initialUrl) {
    final existing = _paneControllers[paneId];
    if (existing != null) {
      if (_loadedInitialUrls[paneId] != initialUrl) {
        _loadedInitialUrls[paneId] = initialUrl;
        unawaited(existing.loadRequest(initialUrl));
      }
      return existing;
    }

    // Isolated external WebView: no XWorkmateNativeBridge channel and no launch token.
    final controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (request) {
            final target = Uri.tryParse(request.url);
            if (target == null || target.scheme.toLowerCase() != 'https') {
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          },
        ),
      );
    _paneControllers[paneId] = controller;
    _loadedInitialUrls[paneId] = initialUrl;
    unawaited(controller.loadRequest(initialUrl));
    return controller;
  }

  Future<void> _handleControlCommand(
    String id,
    EmbeddedWebPaneAction action,
    Uri? url,
  ) async {
    final controller = _paneControllers[id];
    if (controller == null) {
      return;
    }
    switch (action) {
      case EmbeddedWebPaneAction.reload:
        await controller.reload();
      case EmbeddedWebPaneAction.goBack:
        if (await controller.canGoBack()) {
          await controller.goBack();
        }
      case EmbeddedWebPaneAction.goForward:
        if (await controller.canGoForward()) {
          await controller.goForward();
        }
      case EmbeddedWebPaneAction.navigate:
        if (url != null) {
          _loadedInitialUrls[id] = url;
          await controller.loadRequest(url);
        }
    }
  }

  @override
  void dispose() {
    widget.nativeBridge.bindEmbeddedWebPaneHandlers();
    _controller.bindControlHandler(null);
    if (_ownsController) {
      _controller.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _controller,
      builder: (context, _) {
        final panes = _controller.paneUrls;
        if (panes.isEmpty) {
          return widget.child;
        }
        final activeId = _controller.activePaneId;
        final bounds = _controller.activeBounds;

        return Stack(
          fit: StackFit.expand,
          children: <Widget>[
            widget.child,
            for (final entry in panes.entries)
              Builder(
                builder: (context) {
                  final isVisible = activeId == entry.key && bounds != null;
                  final paneWidget = widget.paneBuilder != null
                      ? widget.paneBuilder!(context, entry.key, entry.value)
                      : WebViewWidget(
                          controller: _ensurePaneWebViewController(
                            entry.key,
                            entry.value,
                          ),
                        );
                  return Positioned(
                    left: isVisible ? bounds.left : 0,
                    top: isVisible ? bounds.top : 0,
                    width: isVisible ? bounds.width : 0,
                    height: isVisible ? bounds.height : 0,
                    child: Offstage(
                      offstage: !isVisible,
                      child: KeyedSubtree(
                        key: Key('embedded_web_pane_${entry.key}'),
                        child: paneWidget,
                      ),
                    ),
                  );
                },
              ),
          ],
        );
      },
    );
  }
}

class _ShellLoadingView extends StatelessWidget {
  const _ShellLoadingView({required this.phase});

  final DshRuntimePhase phase;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final label = phase == DshRuntimePhase.restarting
        ? 'Reconnecting workspace runtime...'
        : 'Starting XWorkmate workspace...';

    return Scaffold(
      key: const Key('shell_loading_view'),
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            ClipRRect(
              borderRadius: BorderRadius.circular(16),
              child: Image.asset(
                'assets/branding/xmate_desktop_logo_rounded.png',
                width: 72,
                height: 72,
                errorBuilder: (_, _, _) => Icon(
                  Icons.hub_outlined,
                  size: 56,
                  color: theme.colorScheme.primary,
                ),
              ),
            ),
            const SizedBox(height: 20),
            Text(
              'XWorkmate',
              style: theme.textTheme.headlineSmall?.copyWith(
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 12),
            Text(
              label,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 20),
            const SizedBox(
              width: 24,
              height: 24,
              child: CircularProgressIndicator(strokeWidth: 2.5),
            ),
          ],
        ),
      ),
    );
  }
}

class _ShellDisconnectedView extends StatelessWidget {
  const _ShellDisconnectedView({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      key: const Key('shell_disconnected_view'),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Icon(
                  Icons.cloud_off_outlined,
                  size: 48,
                  color: theme.colorScheme.onSurfaceVariant,
                ),
                const SizedBox(height: 16),
                Text(
                  'Remote Workspace Not Connected',
                  style: theme.textTheme.titleLarge,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 8),
                Text(
                  'Configure a remote HTTPS workspace endpoint and sign in to continue.',
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 20),
                FilledButton.icon(
                  key: const Key('shell_retry_button'),
                  onPressed: onRetry,
                  icon: const Icon(Icons.refresh),
                  label: const Text('Retry'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
