import 'dart:async';

import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'dsh_runtime_supervisor.dart';
import 'profile_snapshot_manager.dart';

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

/// Manages the WebView white-screen watchdog and error reporting against
/// [DshRuntimeSupervisor].
class ShellWebViewWatchdog {
  ShellWebViewWatchdog({
    required this.supervisor,
    required this.endpointUri,
    this.uiReadyTimeout = const Duration(seconds: 15),
  }) {
    supervisor.addListener(_handleSupervisorChanged);
  }

  final DshRuntimeSupervisor supervisor;
  final Uri endpointUri;
  final Duration uiReadyTimeout;

  Timer? _timer;
  bool _disposed = false;

  void _handleSupervisorChanged() {
    if (supervisor.state.uiReadyConfirmed) {
      cancel();
    }
  }

  /// Arms the white-screen watchdog when [loadedUrl] matches the local
  /// loopback origin and UI readiness has not yet been confirmed.
  void handlePageFinished(String loadedUrl) {
    if (_disposed) {
      return;
    }
    final loadedUri = Uri.tryParse(loadedUrl);
    if (!isSameWebOrigin(loadedUri, endpointUri)) {
      return;
    }
    final isLoopback =
        endpointUri.scheme.toLowerCase() == 'http' &&
        (endpointUri.host == '127.0.0.1' || endpointUri.host == 'localhost');
    if (!isLoopback || supervisor.state.uiReadyConfirmed) {
      return;
    }

    _timer?.cancel();
    _timer = Timer(uiReadyTimeout, () {
      if (_disposed || supervisor.state.uiReadyConfirmed) {
        return;
      }
      final seconds = uiReadyTimeout.inSeconds;
      supervisor.reportWebViewFailure(
        reason:
            'Workspace UI did not become ready within ${seconds}s (white-screen watchdog).',
      );
    });
  }

  /// Reports HTTP status >= 400 errors to the supervisor.
  void handleHttpError(HttpResponseError error) {
    if (_disposed) {
      return;
    }
    final statusCode = error.response?.statusCode;
    if (statusCode != null && statusCode >= 400) {
      cancel();
      supervisor.reportWebViewFailure(
        reason: 'Workspace UI returned HTTP $statusCode.',
        httpStatusCode: statusCode,
      );
    }
  }

  /// Reports main-frame WebView resource errors to the supervisor.
  void handleWebResourceError(WebResourceError error) {
    if (_disposed) {
      return;
    }
    if (error.isForMainFrame == true) {
      cancel();
      supervisor.reportWebViewFailure(
        reason: 'Workspace UI failed to load: ${error.description}',
      );
    }
  }

  void cancel() {
    _timer?.cancel();
    _timer = null;
  }

  void dispose() {
    _disposed = true;
    cancel();
    supervisor.removeListener(_handleSupervisorChanged);
  }
}

/// Top banner rendered above the WebView when running in Safe Mode.
class ShellSafeModeBanner extends StatelessWidget {
  const ShellSafeModeBanner({super.key, required this.onExitSafeMode});

  final VoidCallback onExitSafeMode;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Material(
      key: const Key('shell_safe_mode_banner'),
      color: theme.colorScheme.tertiaryContainer,
      child: SafeArea(
        bottom: false,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          child: Row(
            children: <Widget>[
              Icon(
                Icons.shield_outlined,
                size: 18,
                color: theme.colorScheme.onTertiaryContainer,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Safe Mode active — optional plugins are disabled.',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onTertiaryContainer,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
              TextButton(
                key: const Key('shell_exit_safe_mode_button'),
                onPressed: onExitSafeMode,
                child: const Text('Exit Safe Mode'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Native recovery sheet shown when the DSH runtime enters an error state,
/// hits the crash-loop watchdog, or fails WebView readiness checks.
class ShellRecoveryView extends StatelessWidget {
  const ShellRecoveryView({
    super.key,
    required this.errorMessage,
    this.recoveryReason,
    required this.logs,
    required this.snapshots,
    required this.lkgSnapshotId,
    required this.onRetry,
    this.onRollbackLkg,
    this.onRollbackSnapshot,
    this.onEnterSafeMode,
    this.onExportDiagnostics,
  });

  final String errorMessage;
  final String? recoveryReason;
  final List<String> logs;
  final List<ProfileSnapshotSummary> snapshots;
  final String? lkgSnapshotId;
  final VoidCallback onRetry;
  final VoidCallback? onRollbackLkg;
  final ValueChanged<String>? onRollbackSnapshot;
  final VoidCallback? onEnterSafeMode;
  final VoidCallback? onExportDiagnostics;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final showDistinctReason =
        recoveryReason != null &&
        recoveryReason!.trim().isNotEmpty &&
        recoveryReason!.trim() != errorMessage.trim();

    return Scaffold(
      key: const Key('shell_error_view'),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              key: const Key('shell_recovery_view'),
              constraints: const BoxConstraints(maxWidth: 720),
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
                          'Workspace Recovery',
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
                  if (showDistinctReason) ...<Widget>[
                    const SizedBox(height: 6),
                    Text(
                      recoveryReason!,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                  const SizedBox(height: 20),
                  Wrap(
                    spacing: 10,
                    runSpacing: 10,
                    children: <Widget>[
                      FilledButton.icon(
                        key: const Key('shell_retry_button'),
                        onPressed: onRetry,
                        icon: const Icon(Icons.refresh),
                        label: const Text('Retry'),
                      ),
                      if (lkgSnapshotId != null && onRollbackLkg != null)
                        FilledButton.tonalIcon(
                          key: const Key('shell_rollback_lkg_button'),
                          onPressed: onRollbackLkg,
                          icon: const Icon(Icons.restore),
                          label: const Text('Rollback to Last Known Good'),
                        ),
                      if (onEnterSafeMode != null)
                        OutlinedButton.icon(
                          key: const Key('shell_safe_mode_button'),
                          onPressed: onEnterSafeMode,
                          icon: const Icon(Icons.shield_outlined),
                          label: const Text('Enter Safe Mode'),
                        ),
                      if (onExportDiagnostics != null)
                        OutlinedButton.icon(
                          key: const Key('shell_export_diagnostics_button'),
                          onPressed: onExportDiagnostics,
                          icon: const Icon(Icons.archive_outlined),
                          label: const Text('Export Diagnostics'),
                        ),
                    ],
                  ),
                  if (snapshots.isNotEmpty) ...<Widget>[
                    const SizedBox(height: 20),
                    Text(
                      'Profile Snapshot Timeline',
                      style: theme.textTheme.titleSmall,
                    ),
                    const SizedBox(height: 8),
                    Container(
                      constraints: const BoxConstraints(maxHeight: 200),
                      decoration: BoxDecoration(
                        border: Border.all(
                          color: theme.colorScheme.outlineVariant,
                        ),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: ListView.separated(
                        key: const Key('shell_snapshot_timeline_list'),
                        shrinkWrap: true,
                        itemCount: snapshots.length,
                        separatorBuilder: (_, _) => const Divider(height: 1),
                        itemBuilder: (context, index) {
                          final snapshot = snapshots[index];
                          final isLkg =
                              snapshot.isLkg ||
                              (lkgSnapshotId != null &&
                                  snapshot.snapshotId == lkgSnapshotId);
                          final subtitleParts = <String>[
                            snapshot.trigger,
                            snapshot.createdAt.toUtc().toIso8601String(),
                            if (snapshot.label != null &&
                                snapshot.label!.isNotEmpty)
                              snapshot.label!,
                          ];
                          return ListTile(
                            dense: true,
                            title: Row(
                              children: <Widget>[
                                Expanded(
                                  child: Text(
                                    snapshot.snapshotId,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                                if (isLkg) ...<Widget>[
                                  const SizedBox(width: 8),
                                  Chip(
                                    label: const Text('LKG'),
                                    visualDensity: VisualDensity.compact,
                                    padding: EdgeInsets.zero,
                                  ),
                                ],
                              ],
                            ),
                            subtitle: Text(
                              subtitleParts.join(' · '),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            trailing: onRollbackSnapshot == null
                                ? null
                                : TextButton(
                                    key: Key(
                                      'shell_snapshot_rollback_${snapshot.snapshotId}',
                                    ),
                                    onPressed: () => onRollbackSnapshot!(
                                      snapshot.snapshotId,
                                    ),
                                    child: const Text('Restore'),
                                  ),
                          );
                        },
                      ),
                    ),
                  ],
                  if (logs.isNotEmpty) ...<Widget>[
                    const SizedBox(height: 16),
                    Text(
                      'Runtime Logs',
                      style: theme.textTheme.titleSmall,
                    ),
                    const SizedBox(height: 8),
                    Container(
                      constraints: const BoxConstraints(maxHeight: 200),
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
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
