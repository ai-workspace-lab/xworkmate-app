import 'dart:async';

import 'package:flutter/material.dart';

import '../shell/dsh_runtime_supervisor.dart';
import '../shell/native_bridge.dart';
import '../shell/shell_webview_page.dart';
import 'mobile_host_catalog.dart';
import 'mobile_host_sheets.dart';
import 'mobile_session_canvas.dart';
import 'mobile_session_models.dart';

/// Top-level Flutter Mobile shell fusing:
/// - Plan A: Xconnect-one multi-host catalog + on-demand full DSH WebView
/// - Orca-inspired Mobile UI: Host Hub, Needs You priority inbox, Session Canvas
class MobileWorkspaceShell extends StatefulWidget {
  const MobileWorkspaceShell({
    super.key,
    required this.supervisor,
    required this.nativeBridge,
    this.hostCatalog,
    this.webViewBuilder,
    this.initialNeedsYou = const <MobileNeedsYouItem>[],
    this.initialSessions = const <MobileSessionSummary>[],
  });

  final DshRuntimeSupervisor supervisor;
  final NativeBridgeDispatcher nativeBridge;
  final MobileHostCatalogController? hostCatalog;
  final ShellWebViewWidgetBuilder? webViewBuilder;
  final List<MobileNeedsYouItem> initialNeedsYou;
  final List<MobileSessionSummary> initialSessions;

  @override
  State<MobileWorkspaceShell> createState() => _MobileWorkspaceShellState();
}

class _MobileWorkspaceShellState extends State<MobileWorkspaceShell> {
  late final MobileHostCatalogController _catalog;
  late final bool _ownsCatalog;
  late List<MobileNeedsYouItem> _needsYou;
  late List<MobileSessionSummary> _sessions;
  final TextEditingController _homeComposerController = TextEditingController();
  MobileSessionSummary? _openedSession;
  bool _showFullDshWebView = false;
  MobileThemePreset _themePreset = MobileThemePreset.auto;

  @override
  void initState() {
    super.initState();
    _ownsCatalog = widget.hostCatalog == null;
    _catalog = widget.hostCatalog ?? MobileHostCatalogController();
    _needsYou = List<MobileNeedsYouItem>.from(widget.initialNeedsYou);
    _sessions = List<MobileSessionSummary>.from(widget.initialSessions);
    if (!_catalog.isLoaded && _catalog.hosts.isEmpty) {
      unawaited(_bootstrapCatalog());
    }
  }

  Future<void> _bootstrapCatalog() async {
    await _catalog.load();
    final active = _catalog.activeHost;
    if (active != null && mounted) {
      widget.supervisor.connectMobileEndpoint(active.endpointUri);
    }
  }

  @override
  void dispose() {
    _homeComposerController.dispose();
    if (_ownsCatalog) {
      _catalog.dispose();
    }
    super.dispose();
  }

  Future<void> _openAddHostDialog() async {
    final added = await showAddXConnectHostDialog(
      context: context,
      catalog: _catalog,
    );
    if (added != null && mounted) {
      widget.supervisor.connectMobileEndpoint(added.endpointUri);
    }
  }

  Future<void> _selectHost(XConnectHostNode node) async {
    await _catalog.selectHost(node.id);
    widget.supervisor.connectMobileEndpoint(node.endpointUri);
    if (mounted) {
      setState(() {
        _openedSession = null;
        _showFullDshWebView = false;
      });
    }
  }

  Future<void> _signOutAndDisconnect() async {
    await _catalog.signOutAndDisconnect();
    widget.supervisor.disconnectMobile();
    if (mounted) {
      setState(() {
        _openedSession = null;
        _showFullDshWebView = false;
      });
    }
  }

  void _openHostCatalogSheet() {
    unawaited(
      showMobileHostCatalogSheet(
        context: context,
        catalog: _catalog,
        onSelectHost: _selectHost,
        onOpenAddHost: _openAddHostDialog,
        onOpenDiagnostics: () => showMobileDiagnosticsSheet(
          context: context,
          catalog: _catalog,
        ),
        onSignOutDisconnect: _signOutAndDisconnect,
      ),
    );
  }

  void _resolveNeedsYou(String itemId) {
    setState(() {
      _needsYou = _needsYou
          .map((item) => item.id == itemId ? item.copyWith(resolved: true) : item)
          .toList(growable: false);
    });
    _catalog.recordDiagnostic(
      hostId: _catalog.activeHost?.id,
      level: MobileDiagnosticLevel.info,
      message: 'Operator resolved Needs You gate $itemId.',
    );
  }

  void _submitQuickPrompt() {
    final prompt = _homeComposerController.text.trim();
    final host = _catalog.activeHost;
    if (prompt.isEmpty || host == null) {
      return;
    }
    final created = MobileSessionSummary(
      id: 'session-${DateTime.now().millisecondsSinceEpoch}',
      hostId: host.id,
      title: prompt,
      workspace: host.name,
      agentKind: 'DSH / AgentTeams',
      status: MobileSessionStatus.running,
      lastMessagePreview: prompt,
    );
    setState(() {
      _sessions = <MobileSessionSummary>[created, ..._sessions];
      _homeComposerController.clear();
      _openedSession = created;
    });
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge(<Listenable>[widget.supervisor, _catalog]),
      builder: (context, _) {
        final runtimeState = widget.supervisor.state;
        final activeHost = _catalog.activeHost;
        final isConnected =
            runtimeState.phase == DshRuntimePhase.ready &&
            runtimeState.endpointUri != null;

        if (_showFullDshWebView && isConnected) {
          return Scaffold(
            key: const Key('mobile_workspace_shell'),
            appBar: AppBar(
              leading: IconButton(
                key: const Key('mobile_exit_dsh_webview'),
                icon: const Icon(Icons.arrow_back),
                onPressed: () => setState(() => _showFullDshWebView = false),
              ),
              title: Text(activeHost?.name ?? runtimeState.endpointUri!.host),
            ),
            body: ShellWebViewPage(
              supervisor: widget.supervisor,
              nativeBridge: widget.nativeBridge,
              webViewBuilder: widget.webViewBuilder,
            ),
          );
        }

        if (_openedSession != null && isConnected) {
          return MobileSessionCanvas(
            session: _openedSession!,
            hostName: activeHost?.name ?? runtimeState.endpointUri!.host,
            onBack: () => setState(() => _openedSession = null),
          );
        }

        return Scaffold(
          key: const Key('mobile_workspace_shell'),
          appBar: AppBar(
            titleSpacing: 12,
            title: InkWell(
              key: const Key('mobile_host_switcher'),
              borderRadius: BorderRadius.circular(12),
              onTap: _openHostCatalogSheet,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Container(
                      width: 9,
                      height: 9,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: isConnected
                            ? const Color(0xFF16A34A)
                            : const Color(0xFF94A3B8),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Flexible(
                      child: Text(
                        activeHost?.name ??
                            (isConnected
                                ? runtimeState.endpointUri!.host
                                : '未连接 Xconnect-one 节点'),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: 4),
                    const Icon(Icons.keyboard_arrow_down, size: 18),
                  ],
                ),
              ),
            ),
            actions: <Widget>[
              if (isConnected)
                IconButton(
                  key: const Key('mobile_open_dsh_webview'),
                  tooltip: '打开 DSH 完整面板',
                  icon: const Icon(Icons.open_in_browser),
                  onPressed: () => setState(() => _showFullDshWebView = true),
                ),
              PopupMenuButton<MobileThemePreset>(
                key: const Key('mobile_theme_preset_button'),
                tooltip: '移动端主题预设',
                icon: const Icon(Icons.palette_outlined),
                initialValue: _themePreset,
                onSelected: (preset) => setState(() => _themePreset = preset),
                itemBuilder: (_) => MobileThemePreset.values
                    .map(
                      (preset) => PopupMenuItem<MobileThemePreset>(
                        value: preset,
                        child: Text(preset.label),
                      ),
                    )
                    .toList(growable: false),
              ),
            ],
          ),
          body: isConnected
              ? _buildConnectedHome(context, activeHost, runtimeState)
              : _buildDisconnectedBody(context, runtimeState),
        );
      },
    );
  }

  Widget _buildDisconnectedBody(
    BuildContext context,
    DshRuntimeState runtimeState,
  ) {
    final theme = Theme.of(context);
    return Center(
      key: const Key('shell_disconnected_view'),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Icon(
                Icons.hub_outlined,
                size: 52,
                color: theme.colorScheme.primary,
              ),
              const SizedBox(height: 16),
              Text(
                '通过 Xconnect-one 连接远端工作区',
                style: theme.textTheme.titleMedium,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              Text(
                runtimeState.errorMessage ??
                    '当前处于未登录/未连接状态。请配对桌面端或云端 Xconnect-one HTTPS 节点以查看会话、审批门禁与 PTY 终端。',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 20),
              FilledButton.icon(
                key: const Key('mobile_add_host_button'),
                onPressed: _openAddHostDialog,
                icon: const Icon(Icons.qr_code_scanner),
                label: const Text('配对 Xconnect-one 节点'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildConnectedHome(
    BuildContext context,
    XConnectHostNode? activeHost,
    DshRuntimeState runtimeState,
  ) {
    final theme = Theme.of(context);
    final activeHostId = activeHost?.id;
    final pendingNeedsYou = _needsYou
        .where(
          (item) =>
              !item.resolved &&
              (activeHostId == null || item.hostId == activeHostId),
        )
        .toList(growable: false);
    final hostSessions = _sessions
        .where((s) => activeHostId == null || s.hostId == activeHostId)
        .toList(growable: false);

    return Column(
      key: const Key('mobile_orca_home'),
      children: <Widget>[
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
            children: <Widget>[
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: <Widget>[
                  Chip(
                    avatar: const Icon(Icons.lock_outline, size: 16),
                    label: Text(runtimeState.endpointUri!.host),
                  ),
                  if (activeHost != null)
                    Chip(
                      label: Text('权限: ${activeHost.permissionTier.label}'),
                    ),
                  Chip(label: Text(_themePreset.label)),
                ],
              ),
              const SizedBox(height: 16),
              Column(
                key: const Key('mobile_needs_you_section'),
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Text('待你处理 (Needs You)', style: theme.textTheme.titleSmall),
                      const SizedBox(width: 8),
                      Badge(label: Text('${pendingNeedsYou.length}')),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (pendingNeedsYou.isEmpty)
                    Card(
                      elevation: 0,
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Text(
                          '当前节点没有阻塞审批或 Agent 提问。',
                          style: theme.textTheme.bodySmall,
                        ),
                      ),
                    )
                  else
                    ...pendingNeedsYou.map((item) {
                      return Card(
                        key: Key('mobile_needs_you_card_${item.id}'),
                        elevation: 0,
                        margin: const EdgeInsets.only(bottom: 10),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                          side: BorderSide(
                            color: theme.colorScheme.primary.withValues(
                              alpha: 0.35,
                            ),
                          ),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Row(
                                children: <Widget>[
                                  Text(
                                    '${item.severity} · ${item.kind.label}',
                                    style: theme.textTheme.labelMedium?.copyWith(
                                      color: theme.colorScheme.primary,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              Text(item.title, style: theme.textTheme.titleSmall),
                              const SizedBox(height: 4),
                              Text(
                                item.summary,
                                style: theme.textTheme.bodySmall,
                              ),
                              const SizedBox(height: 10),
                              Row(
                                children: <Widget>[
                                  FilledButton(
                                    key: Key(
                                      'mobile_needs_you_approve_${item.id}',
                                    ),
                                    onPressed: () => _resolveNeedsYou(item.id),
                                    child: const Text('审批放行'),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      );
                    }),
                ],
              ),
              const SizedBox(height: 16),
              Column(
                key: const Key('mobile_sessions_section'),
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  Text('活跃会话 & AgentTeams', style: theme.textTheme.titleSmall),
                  const SizedBox(height: 8),
                  if (hostSessions.isEmpty)
                    Card(
                      elevation: 0,
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Text(
                          '暂无活跃会话，可在下方输入框直接发起任务或打开 DSH 完整面板。',
                          style: theme.textTheme.bodySmall,
                        ),
                      ),
                    )
                  else
                    ...hostSessions.map((session) {
                      return Card(
                        key: Key('mobile_session_card_${session.id}'),
                        elevation: 0,
                        margin: const EdgeInsets.only(bottom: 10),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                          side: BorderSide(
                            color: theme.colorScheme.outlineVariant,
                          ),
                        ),
                        child: ListTile(
                          title: Text(session.title),
                          subtitle: Text(
                            '${session.workspace} · ${session.agentKind} · ${session.status.label}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: <Widget>[
                              if (session.changedFilesCount > 0)
                                Padding(
                                  padding: const EdgeInsets.only(right: 6),
                                  child: Text(
                                    'Δ${session.changedFilesCount}',
                                    style: theme.textTheme.labelSmall,
                                  ),
                                ),
                              const Icon(Icons.chevron_right),
                            ],
                          ),
                          onTap: () => setState(() => _openedSession = session),
                        ),
                      );
                    }),
                ],
              ),
            ],
          ),
        ),
        SafeArea(
          top: false,
          child: Container(
            key: const Key('mobile_composer_bar'),
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
            decoration: BoxDecoration(
              border: Border(
                top: BorderSide(color: theme.colorScheme.outlineVariant),
              ),
            ),
            child: Row(
              children: <Widget>[
                Expanded(
                  child: TextField(
                    key: const Key('mobile_composer_input'),
                    controller: _homeComposerController,
                    onSubmitted: (_) => _submitQuickPrompt(),
                    decoration: InputDecoration(
                      hintText: '向当前 Xconnect-one 节点发起任务或 / 指令...',
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(24),
                      ),
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 10,
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.filled(
                  key: const Key('mobile_composer_send'),
                  icon: const Icon(Icons.arrow_upward),
                  onPressed: _submitQuickPrompt,
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
