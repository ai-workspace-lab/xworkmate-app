import 'package:flutter/material.dart';

import 'mobile_host_catalog.dart';

/// Shows the Orca-style Host Catalog bottom sheet for switching, adding, or
/// disconnecting Xconnect-one hosts.
Future<void> showMobileHostCatalogSheet({
  required BuildContext context,
  required MobileHostCatalogController catalog,
  required Future<void> Function(XConnectHostNode node) onSelectHost,
  required Future<void> Function() onOpenAddHost,
  required Future<void> Function() onOpenDiagnostics,
  required Future<void> Function() onSignOutDisconnect,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (sheetContext) {
      return ListenableBuilder(
        listenable: catalog,
        builder: (context, _) {
          final activeId = catalog.activeHost?.id;
          return Padding(
            key: const Key('mobile_host_catalog_sheet'),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Text(
                      'Xconnect-one 远端节点',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const Spacer(),
                    IconButton(
                      key: const Key('mobile_diagnostics_button'),
                      tooltip: '连接诊断日志',
                      icon: const Icon(Icons.monitor_heart_outlined),
                      onPressed: () async {
                        Navigator.of(sheetContext).pop();
                        await onOpenDiagnostics();
                      },
                    ),
                    FilledButton.tonalIcon(
                      key: const Key('mobile_sheet_add_host_button'),
                      onPressed: () async {
                        Navigator.of(sheetContext).pop();
                        await onOpenAddHost();
                      },
                      icon: const Icon(Icons.qr_code_scanner, size: 18),
                      label: const Text('配对节点'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (catalog.hosts.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 20),
                    child: Text('暂未配对 Xconnect-one 远端主机，请点击右上角「配对节点」。'),
                  )
                else
                  ...catalog.hosts.map((host) {
                    final selected = host.id == activeId;
                    return Card(
                      elevation: 0,
                      margin: const EdgeInsets.only(bottom: 8),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                        side: BorderSide(
                          color: selected
                              ? Theme.of(context).colorScheme.primary
                              : Theme.of(context).colorScheme.outlineVariant,
                        ),
                      ),
                      child: ListTile(
                        key: Key('mobile_host_tile_${host.id}'),
                        leading: Icon(
                          selected ? Icons.dns : Icons.dns_outlined,
                          color: selected
                              ? Theme.of(context).colorScheme.primary
                              : null,
                        ),
                        title: Text(host.name),
                        subtitle: Text(
                          '${host.endpointUri.host} · 权限: ${host.permissionTier.label}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        trailing: selected
                            ? Icon(
                                Icons.check_circle,
                                color: Theme.of(context).colorScheme.primary,
                              )
                            : const Icon(Icons.chevron_right),
                        onTap: () async {
                          Navigator.of(sheetContext).pop();
                          await onSelectHost(host);
                        },
                      ),
                    );
                  }),
                const Divider(height: 24),
                OutlinedButton.icon(
                  key: const Key('mobile_sign_out_disconnect'),
                  onPressed: () async {
                    Navigator.of(sheetContext).pop();
                    await onSignOutDisconnect();
                  },
                  icon: const Icon(Icons.logout),
                  label: const Text('登出并断开所有远端会话'),
                ),
              ],
            ),
          );
        },
      );
    },
  );
}

/// Dialog for pairing or manually adding a strict `https://` Xconnect-one host.
Future<XConnectHostNode?> showAddXConnectHostDialog({
  required BuildContext context,
  required MobileHostCatalogController catalog,
}) {
  return showDialog<XConnectHostNode>(
    context: context,
    builder: (dialogContext) => _AddXConnectHostDialog(catalog: catalog),
  );
}

class _AddXConnectHostDialog extends StatefulWidget {
  const _AddXConnectHostDialog({required this.catalog});

  final MobileHostCatalogController catalog;

  @override
  State<_AddXConnectHostDialog> createState() => _AddXConnectHostDialogState();
}

class _AddXConnectHostDialogState extends State<_AddXConnectHostDialog> {
  final TextEditingController _pairingController = TextEditingController();
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _endpointController = TextEditingController();
  final TextEditingController _tokenController = TextEditingController();
  MobilePermissionTier _tier = MobilePermissionTier.approve;
  String? _errorText;
  bool _submitting = false;

  @override
  void dispose() {
    _pairingController.dispose();
    _nameController.dispose();
    _endpointController.dispose();
    _tokenController.dispose();
    super.dispose();
  }

  void _applyPairingPayload() {
    final parsed = parseXConnectPairingUri(_pairingController.text);
    if (parsed == null) {
      setState(() {
        _errorText = '配对载荷无效，或未使用安全的 https:// 叠加网地址。';
      });
      return;
    }
    setState(() {
      _nameController.text = parsed.name;
      _endpointController.text = parsed.endpointUri.toString();
      if (parsed.authToken != null) {
        _tokenController.text = parsed.authToken!;
      }
      _tier = parsed.permissionTier;
      _errorText = null;
    });
  }

  Future<void> _submit() async {
    final uri = Uri.tryParse(_endpointController.text.trim());
    final validation = validateMobileHostEndpoint(uri);
    if (!validation.isValid || uri == null) {
      setState(() {
        _errorText = validation.errorMessage;
      });
      return;
    }
    setState(() {
      _submitting = true;
      _errorText = null;
    });
    try {
      final node = await widget.catalog.addHost(
        name: _nameController.text,
        endpointUri: uri,
        permissionTier: _tier,
        authToken: _tokenController.text,
      );
      if (mounted) {
        Navigator.of(context).pop(node);
      }
    } catch (error) {
      debugPrint('Failed to add Xconnect-one host: $error');
      if (mounted) {
        setState(() {
          _submitting = false;
          _errorText = '保存节点失败，请检查地址与权限配置。';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      key: const Key('mobile_add_host_dialog'),
      title: const Text('配对 Xconnect-one 远端节点'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            TextField(
              key: const Key('mobile_pairing_payload_input'),
              controller: _pairingController,
              decoration: InputDecoration(
                labelText: '粘贴配对 URI / JSON（可选）',
                hintText: 'xworkmate://pair?endpoint=https://...',
                suffixIcon: IconButton(
                  key: const Key('mobile_parse_pairing_button'),
                  tooltip: '解析配对信息',
                  icon: const Icon(Icons.auto_fix_high),
                  onPressed: _applyPairingPayload,
                ),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              key: const Key('mobile_host_name_input'),
              controller: _nameController,
              decoration: const InputDecoration(
                labelText: '节点名称',
                hintText: '例如：Mac Studio · 办公室',
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              key: const Key('mobile_host_endpoint_input'),
              controller: _endpointController,
              keyboardType: TextInputType.url,
              decoration: const InputDecoration(
                labelText: 'Xconnect-one HTTPS 地址',
                hintText: 'https://mac-studio.xconnect.internal',
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              key: const Key('mobile_host_token_input'),
              controller: _tokenController,
              obscureText: true,
              decoration: const InputDecoration(
                labelText: 'Bridge / 设备凭据（仅存于安全存储）',
              ),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<MobilePermissionTier>(
              key: const Key('mobile_permission_tier_select'),
              initialValue: _tier,
              decoration: const InputDecoration(labelText: '移动端权限档位'),
              items: MobilePermissionTier.values
                  .map(
                    (tier) => DropdownMenuItem<MobilePermissionTier>(
                      value: tier,
                      child: Text('${tier.label} (${tier.wireName})'),
                    ),
                  )
                  .toList(growable: false),
              onChanged: (value) {
                if (value != null) {
                  setState(() => _tier = value);
                }
              },
            ),
            if (_errorText != null) ...<Widget>[
              const SizedBox(height: 12),
              Text(
                _errorText!,
                key: const Key('mobile_add_host_error'),
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ],
          ],
        ),
      ),
      actions: <Widget>[
        TextButton(
          onPressed: _submitting ? null : () => Navigator.of(context).pop(),
          child: const Text('取消'),
        ),
        FilledButton(
          key: const Key('mobile_confirm_add_host_button'),
          onPressed: _submitting ? null : _submit,
          child: const Text('保存并连接'),
        ),
      ],
    );
  }
}

/// Shows token-scrubbed Xconnect-one connection diagnostics logs.
Future<void> showMobileDiagnosticsSheet({
  required BuildContext context,
  required MobileHostCatalogController catalog,
}) {
  return showModalBottomSheet<void>(
    context: context,
    useSafeArea: true,
    builder: (sheetContext) {
      return Padding(
        key: const Key('mobile_diagnostics_sheet'),
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(
              'Xconnect-one 连接诊断日志',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            if (catalog.diagnostics.isEmpty)
              const Text('暂无连接日志。')
            else
              Flexible(
                child: ListView.separated(
                  shrinkWrap: true,
                  itemCount: catalog.diagnostics.length,
                  separatorBuilder: (_, _) => const Divider(height: 1),
                  itemBuilder: (context, index) {
                    final entry = catalog.diagnostics[index];
                    return ListTile(
                      dense: true,
                      leading: Icon(
                        switch (entry.level) {
                          MobileDiagnosticLevel.info => Icons.info_outline,
                          MobileDiagnosticLevel.warning =>
                            Icons.warning_amber_outlined,
                          MobileDiagnosticLevel.error => Icons.error_outline,
                        },
                        size: 18,
                      ),
                      title: Text(entry.message),
                      subtitle: Text(entry.timestamp.toIso8601String()),
                    );
                  },
                ),
              ),
          ],
        ),
      );
    },
  );
}
