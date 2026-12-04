import 'package:flutter/material.dart';

import 'mobile_session_models.dart';

/// Orca-style single-session canvas supporting seamless Chat <-> Terminal toggle,
/// mobile terminal soft-key accessory bar, and right-drawer Git Diff annotations.
class MobileSessionCanvas extends StatefulWidget {
  const MobileSessionCanvas({
    super.key,
    required this.session,
    required this.hostName,
    required this.onBack,
    this.diffFiles = const <MobileDiffFileEntry>[],
    this.onSendMessage,
    this.onSendTerminalKey,
    this.onSubmitDiffAnnotation,
  });

  final MobileSessionSummary session;
  final String hostName;
  final VoidCallback onBack;
  final List<MobileDiffFileEntry> diffFiles;
  final ValueChanged<String>? onSendMessage;
  final ValueChanged<String>? onSendTerminalKey;
  final void Function(String filePath, String comment)? onSubmitDiffAnnotation;

  @override
  State<MobileSessionCanvas> createState() => _MobileSessionCanvasState();
}

class _MobileSessionCanvasState extends State<MobileSessionCanvas> {
  final GlobalKey<ScaffoldState> _scaffoldKey = GlobalKey<ScaffoldState>();
  final TextEditingController _composerController = TextEditingController();
  final TextEditingController _annotationController = TextEditingController();
  MobileSessionViewMode _mode = MobileSessionViewMode.chat;
  late final List<String> _messages;
  final List<String> _terminalLines = <String>[
    r'$ dsh-pty-process-host attach --after-seq=0',
    '[pty] connected via Xconnect-one overlay (HTTPS/WSS)',
    '[agent] waiting for operator input...',
  ];

  @override
  void initState() {
    super.initState();
    _messages = <String>[
      if (widget.session.lastMessagePreview.isNotEmpty)
        widget.session.lastMessagePreview
      else
        '会话已就绪，可通过对话或 PTY 终端接管当前任务。',
    ];
  }

  @override
  void dispose() {
    _composerController.dispose();
    _annotationController.dispose();
    super.dispose();
  }

  void _sendComposer() {
    final text = _composerController.text.trim();
    if (text.isEmpty) {
      return;
    }
    setState(() {
      if (_mode == MobileSessionViewMode.chat) {
        _messages.add('你: $text');
      } else {
        _terminalLines.add('> $text');
      }
      _composerController.clear();
    });
    widget.onSendMessage?.call(text);
  }

  void _sendSoftKey(String label, String sequence) {
    setState(() {
      _terminalLines.add('[key] $label');
    });
    widget.onSendTerminalKey?.call(sequence);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final diffs = widget.diffFiles.isNotEmpty
        ? widget.diffFiles
        : const <MobileDiffFileEntry>[
            MobileDiffFileEntry(
              path: 'lib/mobile/mobile_host_catalog.dart',
              status: 'M',
              additions: 18,
              deletions: 2,
              previewLines: <String>[
                '@@ -14,4 +14,8 @@',
                '+ final validation = validateMobileHostEndpoint(uri);',
                '+ if (!validation.isValid) throw ArgumentError();',
              ],
            ),
          ];

    return Scaffold(
      key: _scaffoldKey,
      endDrawer: Drawer(
        key: const Key('mobile_diff_drawer'),
        width: 320,
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Text('Git Diff 审阅', style: theme.textTheme.titleMedium),
                    const Spacer(),
                    Text(
                      '${diffs.length} 文件',
                      style: theme.textTheme.labelMedium,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Expanded(
                  child: ListView.separated(
                    itemCount: diffs.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 12),
                    itemBuilder: (context, index) {
                      final file = diffs[index];
                      return Card(
                        elevation: 0,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                          side: BorderSide(
                            color: theme.colorScheme.outlineVariant,
                          ),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                '${file.status} ${file.path}',
                                style: theme.textTheme.labelLarge,
                              ),
                              const SizedBox(height: 6),
                              Container(
                                width: double.infinity,
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: theme.colorScheme.surfaceContainerHighest,
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: SelectableText(
                                  file.previewLines.join('\n'),
                                  style: const TextStyle(
                                    fontFamily: 'monospace',
                                    fontSize: 11,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  key: const Key('mobile_diff_annotate_input'),
                  controller: _annotationController,
                  decoration: InputDecoration(
                    hintText: '针对 Diff 添加批注回传 Agent...',
                    border: const OutlineInputBorder(),
                    suffixIcon: IconButton(
                      key: const Key('mobile_diff_annotate_send'),
                      icon: const Icon(Icons.send),
                      onPressed: () {
                        final note = _annotationController.text.trim();
                        if (note.isEmpty) {
                          return;
                        }
                        widget.onSubmitDiffAnnotation?.call(
                          diffs.first.path,
                          note,
                        );
                        setState(() {
                          _messages.add('[Diff 批注 ${diffs.first.path}] $note');
                          _annotationController.clear();
                        });
                        Navigator.of(context).pop();
                      },
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
      appBar: AppBar(
        leading: IconButton(
          key: const Key('mobile_session_back_button'),
          icon: const Icon(Icons.arrow_back),
          onPressed: widget.onBack,
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              widget.session.title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.titleSmall,
            ),
            Text(
              '${widget.hostName} · ${widget.session.workspace}',
              style: theme.textTheme.labelSmall,
            ),
          ],
        ),
        actions: <Widget>[
          IconButton(
            key: const Key('mobile_diff_drawer_button'),
            tooltip: '查看 Git Diff',
            icon: const Icon(Icons.difference_outlined),
            onPressed: () => _scaffoldKey.currentState?.openEndDrawer(),
          ),
        ],
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(48),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Row(
              children: <Widget>[
                Expanded(
                  child: ChoiceChip(
                    key: const Key('mobile_mode_chat'),
                    selected: _mode == MobileSessionViewMode.chat,
                    label: const Center(child: Text('对话')),
                    onSelected: (_) =>
                        setState(() => _mode = MobileSessionViewMode.chat),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: ChoiceChip(
                    key: const Key('mobile_mode_terminal'),
                    selected: _mode == MobileSessionViewMode.terminal,
                    label: const Center(child: Text('PTY 终端')),
                    onSelected: (_) =>
                        setState(() => _mode = MobileSessionViewMode.terminal),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
      body: Column(
        key: const Key('mobile_session_canvas'),
        children: <Widget>[
          Expanded(
            child: _mode == MobileSessionViewMode.chat
                ? ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: _messages.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 10),
                    itemBuilder: (context, index) => Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: theme.colorScheme.surfaceContainerLow,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Text(_messages[index]),
                    ),
                  )
                : Container(
                    width: double.infinity,
                    color: const Color(0xFF0E1117),
                    padding: const EdgeInsets.all(12),
                    child: ListView.builder(
                      itemCount: _terminalLines.length,
                      itemBuilder: (context, index) => Text(
                        _terminalLines[index],
                        style: const TextStyle(
                          fontFamily: 'monospace',
                          fontSize: 12,
                          color: Color(0xFFD1F7C4),
                        ),
                      ),
                    ),
                  ),
          ),
          if (_mode == MobileSessionViewMode.terminal)
            Container(
              key: const Key('mobile_terminal_soft_keys'),
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
              color: const Color(0xFF161B22),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: <(String, String, String)>[
                    ('esc', 'Esc', '\x1b'),
                    ('tab', 'Tab', '\t'),
                    ('ctrl_c', 'Ctrl+C', '\x03'),
                    ('up', '↑', '\x1b[A'),
                    ('down', '↓', '\x1b[B'),
                    ('enter', 'Enter', '\r'),
                  ].map((item) {
                    return Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: OutlinedButton(
                        key: Key('mobile_soft_key_${item.$1}'),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.white,
                          side: const BorderSide(color: Colors.white24),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          minimumSize: const Size(0, 32),
                        ),
                        onPressed: () => _sendSoftKey(item.$2, item.$3),
                        child: Text(item.$2),
                      ),
                    );
                  }).toList(growable: false),
                ),
              ),
            ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: TextField(
                      key: const Key('mobile_session_composer_input'),
                      controller: _composerController,
                      onSubmitted: (_) => _sendComposer(),
                      decoration: InputDecoration(
                        hintText: _mode == MobileSessionViewMode.chat
                            ? '回复 Agent 或输入 / 指令...'
                            : '发送终端命令...',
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
                    key: const Key('mobile_session_composer_send'),
                    icon: const Icon(Icons.arrow_upward),
                    onPressed: _sendComposer,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
