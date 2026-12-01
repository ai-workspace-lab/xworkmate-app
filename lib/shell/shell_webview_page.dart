import 'dart:async';

import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'dsh_runtime_supervisor.dart';
import 'native_bridge.dart';

/// Builder hook allowing headless widget tests to inject a stub WebView
/// without requiring a native platform view.
typedef ShellWebViewWidgetBuilder = Widget Function(
  BuildContext context,
  Uri endpointUri,
  String? launchToken,
  NativeBridgeDispatcher bridge,
);

/// Pure helper evaluating whether a navigation target is same-origin with
/// [allowedOrigin].
bool isSameWebOrigin(Uri? candidate, Uri allowedOrigin) {
  if (candidate == null || !candidate.hasScheme || candidate.host.isEmpty) {
    return false;
  }
  return candidate.scheme.toLowerCase() == allowedOrigin.scheme.toLowerCase() &&
      candidate.host.toLowerCase() == allowedOrigin.host.toLowerCase() &&
      candidate.port == allowedOrigin.port;
}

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

/// Thin shell host page rendering loading, WebView, disconnected, or error
/// views driven by [DshRuntimeSupervisor].
class ShellWebViewPage extends StatelessWidget {
  const ShellWebViewPage({
    super.key,
    required this.supervisor,
    required this.nativeBridge,
    this.webViewBuilder,
  });

  final DshRuntimeSupervisor supervisor;
  final NativeBridgeDispatcher nativeBridge;
  final ShellWebViewWidgetBuilder? webViewBuilder;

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
              return _ShellErrorView(
                errorMessage: 'Runtime reported ready without an endpoint URI.',
                logs: state.logs,
                onRetry: () => unawaited(supervisor.retry()),
              );
            }
            final builder = webViewBuilder ?? _buildDefaultWebView;
            return builder(
              context,
              endpoint,
              state.launchToken,
              nativeBridge,
            );

          case DshRuntimePhase.disconnected:
            return _ShellDisconnectedView(
              onRetry: () => unawaited(supervisor.retry()),
            );

          case DshRuntimePhase.error:
            return _ShellErrorView(
              errorMessage:
                  state.errorMessage ?? 'Unable to start XWorkmate runtime.',
              logs: state.logs,
              onRetry: () => unawaited(supervisor.retry()),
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

  static Widget _buildDefaultWebView(
    BuildContext context,
    Uri endpointUri,
    String? launchToken,
    NativeBridgeDispatcher bridge,
  ) {
    return _DefaultDshWebView(
      key: const Key('shell_webview'),
      endpointUri: endpointUri,
      launchToken: launchToken,
      bridge: bridge,
    );
  }
}

class _DefaultDshWebView extends StatefulWidget {
  const _DefaultDshWebView({
    super.key,
    required this.endpointUri,
    required this.launchToken,
    required this.bridge,
  });

  final Uri endpointUri;
  final String? launchToken;
  final NativeBridgeDispatcher bridge;

  @override
  State<_DefaultDshWebView> createState() => _DefaultDshWebViewState();
}

class _DefaultDshWebViewState extends State<_DefaultDshWebView> {
  late final WebViewController _controller;

  @override
  void initState() {
    super.initState();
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
        ),
      );
    unawaited(_loadEndpoint());
  }

  @override
  void didUpdateWidget(covariant _DefaultDshWebView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.endpointUri != widget.endpointUri ||
        oldWidget.launchToken != widget.launchToken) {
      unawaited(_loadEndpoint());
    }
  }

  Future<void> _loadEndpoint() async {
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
        widget.bridge.openExternalUrl(request.url).catchError((_) => false),
      );
    }
    return NavigationDecision.prevent;
  }

  Future<void> _handlePageFinished(String url) async {
    final loadedUri = Uri.tryParse(url);
    if (!isSameWebOrigin(loadedUri, widget.endpointUri)) {
      return;
    }
    await _controller.runJavaScript(NativeBridgeDispatcher.bootstrapJavaScript);
  }

  @override
  Widget build(BuildContext context) {
    return WebViewWidget(controller: _controller);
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

class _ShellErrorView extends StatelessWidget {
  const _ShellErrorView({
    required this.errorMessage,
    required this.logs,
    required this.onRetry,
  });

  final String errorMessage;
  final List<String> logs;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      key: const Key('shell_error_view'),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 640),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Icon(
                      Icons.error_outline,
                      size: 32,
                      color: theme.colorScheme.error,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        'Workspace Runtime Failed to Start',
                        style: theme.textTheme.titleLarge,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Text(
                  errorMessage,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.error,
                  ),
                ),
                if (logs.isNotEmpty) ...<Widget>[
                  const SizedBox(height: 16),
                  Container(
                    constraints: const BoxConstraints(maxHeight: 220),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: theme.colorScheme.surfaceContainerHighest,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: SingleChildScrollView(
                      child: SelectableText(
                        logs.join('\n'),
                        style: theme.textTheme.bodySmall?.copyWith(
                          fontFamily: 'monospace',
                        ),
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 20),
                Align(
                  alignment: Alignment.centerLeft,
                  child: FilledButton.icon(
                    key: const Key('shell_retry_button'),
                    onPressed: onRetry,
                    icon: const Icon(Icons.refresh),
                    label: const Text('Retry'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
