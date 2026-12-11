import 'package:flutter/foundation.dart';

/// Category of an actionable item in the mobile "Needs You" inbox.
enum MobileNeedsYouKind {
  sreApproval('SRE 审批门禁'),
  agentQuestion('Agent 等待回复'),
  prGate('PR 合并确认');

  const MobileNeedsYouKind(this.label);

  final String label;
}

/// Priority action item surfaced at the top of Orca-style Mobile Home.
@immutable
class MobileNeedsYouItem {
  const MobileNeedsYouItem({
    required this.id,
    required this.hostId,
    required this.sessionId,
    required this.kind,
    required this.title,
    required this.summary,
    this.severity = 'P1',
    this.resolved = false,
  });

  final String id;
  final String hostId;
  final String sessionId;
  final MobileNeedsYouKind kind;
  final String title;
  final String summary;
  final String severity;
  final bool resolved;

  MobileNeedsYouItem copyWith({bool? resolved}) {
    return MobileNeedsYouItem(
      id: id,
      hostId: hostId,
      sessionId: sessionId,
      kind: kind,
      title: title,
      summary: summary,
      severity: severity,
      resolved: resolved ?? this.resolved,
    );
  }
}

/// Execution state for a remote session or AgentTeams run.
enum MobileSessionStatus {
  running('运行中'),
  needsInput('待你处理'),
  idle('空闲'),
  error('异常');

  const MobileSessionStatus(this.label);

  final String label;
}

/// Summary card model for an active remote session or AgentTeams workflow.
@immutable
class MobileSessionSummary {
  const MobileSessionSummary({
    required this.id,
    required this.hostId,
    required this.title,
    required this.workspace,
    required this.agentKind,
    required this.status,
    this.unreadCount = 0,
    this.changedFilesCount = 0,
    this.lastMessagePreview = '',
  });

  final String id;
  final String hostId;
  final String title;
  final String workspace;
  final String agentKind;
  final MobileSessionStatus status;
  final int unreadCount;
  final int changedFilesCount;
  final String lastMessagePreview;
}

/// Single-session canvas toggle inspired by Orca's Chat <-> Terminal view.
enum MobileSessionViewMode { chat, terminal }

/// Mobile theme preset aligned with XWorkmate's 8 Theme Style Templates.
enum MobileThemePreset {
  auto('Auto 自适应'),
  iosGlass('iOS 玻璃主题'),
  androidMaterial('Android 系统主题'),
  codexStyle('CodeX 风格'),
  minimalWork('简约 / 工作');

  const MobileThemePreset(this.label);

  final String label;
}

/// Diff hunk preview entry rendered inside the right-drawer Diff reviewer.
@immutable
class MobileDiffFileEntry {
  const MobileDiffFileEntry({
    required this.path,
    required this.status,
    required this.additions,
    required this.deletions,
    required this.previewLines,
  });

  final String path;
  final String status;
  final int additions;
  final int deletions;
  final List<String> previewLines;
}
