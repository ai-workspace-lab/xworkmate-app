import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../shell/native_bridge.dart';

/// Device permission tier aligned with `dsh-mobile-plugin` least-privilege tiers.
enum MobilePermissionTier {
  readonly('只读', 'readonly'),
  approve('审批', 'approve'),
  full('完整', 'full');

  const MobilePermissionTier(this.label, this.wireName);

  final String label;
  final String wireName;

  static MobilePermissionTier parse(String? raw) {
    final normalized = raw?.trim().toLowerCase();
    for (final tier in MobilePermissionTier.values) {
      if (tier.wireName == normalized) {
        return tier;
      }
    }
    return MobilePermissionTier.approve;
  }
}

/// Validation result for a remote Xconnect-one host endpoint.
@immutable
class MobileEndpointValidation {
  const MobileEndpointValidation.valid()
    : isValid = true,
      errorMessage = null;

  const MobileEndpointValidation.invalid(this.errorMessage) : isValid = false;

  final bool isValid;
  final String? errorMessage;
}

/// Enforces strict TLS (`https://`) without embedded URL credentials for mobile
/// remote hosts over Xconnect-one.
MobileEndpointValidation validateMobileHostEndpoint(Uri? uri) {
  if (uri == null || uri.toString().trim().isEmpty) {
    return const MobileEndpointValidation.invalid(
      'Remote endpoint is required.',
    );
  }
  if (uri.scheme.toLowerCase() != 'https' ||
      uri.host.isEmpty ||
      uri.userInfo.isNotEmpty) {
    return const MobileEndpointValidation.invalid(
      'Invalid remote endpoint: mobile mode requires an https:// URL without embedded credentials.',
    );
  }
  return const MobileEndpointValidation.valid();
}

/// Parsed pairing payload from an Xconnect-one QR code or JSON invite.
@immutable
class XConnectPairingPayload {
  const XConnectPairingPayload({
    required this.name,
    required this.endpointUri,
    this.xconnectNodeId,
    this.permissionTier = MobilePermissionTier.approve,
    this.authToken,
  });

  final String name;
  final Uri endpointUri;
  final String? xconnectNodeId;
  final MobilePermissionTier permissionTier;
  final String? authToken;
}

/// Parses either a JSON pairing payload or an `xworkmate://pair?...` URI.
/// Returns `null` when malformed or when the endpoint violates strict `https://`.
XConnectPairingPayload? parseXConnectPairingUri(String raw) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty) {
    return null;
  }

  if (trimmed.startsWith('{')) {
    try {
      final decoded = jsonDecode(trimmed);
      if (decoded is! Map<String, dynamic>) {
        return null;
      }
      final endpointRaw = (decoded['endpoint'] as String?)?.trim() ?? '';
      final uri = Uri.tryParse(endpointRaw);
      if (!validateMobileHostEndpoint(uri).isValid || uri == null) {
        return null;
      }
      final name = (decoded['name'] as String?)?.trim();
      return XConnectPairingPayload(
        name: (name != null && name.isNotEmpty) ? name : uri.host,
        endpointUri: uri,
        xconnectNodeId: (decoded['nodeId'] as String?)?.trim(),
        permissionTier: MobilePermissionTier.parse(
          decoded['permissionTier'] as String?,
        ),
        authToken: (decoded['inviteToken'] as String?)?.trim(),
      );
    } catch (error) {
      debugPrint('Failed to parse JSON Xconnect-one pairing payload: $error');
      return null;
    }
  }

  final uri = Uri.tryParse(trimmed);
  if (uri == null || uri.scheme.toLowerCase() != 'xworkmate') {
    return null;
  }
  final endpointRaw = uri.queryParameters['endpoint']?.trim() ?? '';
  final endpointUri = Uri.tryParse(endpointRaw);
  if (!validateMobileHostEndpoint(endpointUri).isValid || endpointUri == null) {
    return null;
  }
  final name = uri.queryParameters['name']?.trim();
  return XConnectPairingPayload(
    name: (name != null && name.isNotEmpty) ? name : endpointUri.host,
    endpointUri: endpointUri,
    xconnectNodeId: uri.queryParameters['node']?.trim(),
    permissionTier: MobilePermissionTier.parse(uri.queryParameters['tier']),
    authToken: uri.queryParameters['token']?.trim(),
  );
}

/// Non-secret metadata for a user-paired Xconnect-one remote host.
/// Tokens are never serialized into this model.
@immutable
class XConnectHostNode {
  const XConnectHostNode({
    required this.id,
    required this.name,
    required this.endpointUri,
    this.xconnectNodeId,
    this.permissionTier = MobilePermissionTier.approve,
    this.latencyMs,
    this.lastConnectedAt,
  });

  final String id;
  final String name;
  final Uri endpointUri;
  final String? xconnectNodeId;
  final MobilePermissionTier permissionTier;
  final int? latencyMs;
  final DateTime? lastConnectedAt;

  XConnectHostNode copyWith({
    String? name,
    Uri? endpointUri,
    String? xconnectNodeId,
    MobilePermissionTier? permissionTier,
    int? latencyMs,
    DateTime? lastConnectedAt,
  }) {
    return XConnectHostNode(
      id: id,
      name: name ?? this.name,
      endpointUri: endpointUri ?? this.endpointUri,
      xconnectNodeId: xconnectNodeId ?? this.xconnectNodeId,
      permissionTier: permissionTier ?? this.permissionTier,
      latencyMs: latencyMs ?? this.latencyMs,
      lastConnectedAt: lastConnectedAt ?? this.lastConnectedAt,
    );
  }

  Map<String, dynamic> toJson() => <String, dynamic>{
    'id': id,
    'name': name,
    'endpoint': endpointUri.toString(),
    if (xconnectNodeId != null && xconnectNodeId!.isNotEmpty)
      'xconnectNodeId': xconnectNodeId,
    'permissionTier': permissionTier.wireName,
    if (latencyMs != null) 'latencyMs': latencyMs,
    if (lastConnectedAt != null)
      'lastConnectedAt': lastConnectedAt!.toUtc().toIso8601String(),
  };

  static XConnectHostNode? fromJson(Map<String, dynamic> json) {
    final id = (json['id'] as String?)?.trim() ?? '';
    final name = (json['name'] as String?)?.trim() ?? '';
    final endpoint = Uri.tryParse((json['endpoint'] as String?)?.trim() ?? '');
    if (id.isEmpty ||
        name.isEmpty ||
        !validateMobileHostEndpoint(endpoint).isValid ||
        endpoint == null) {
      return null;
    }
    return XConnectHostNode(
      id: id,
      name: name,
      endpointUri: endpoint,
      xconnectNodeId: (json['xconnectNodeId'] as String?)?.trim(),
      permissionTier: MobilePermissionTier.parse(
        json['permissionTier'] as String?,
      ),
      latencyMs: json['latencyMs'] is int ? json['latencyMs'] as int : null,
      lastConnectedAt: json['lastConnectedAt'] is String
          ? DateTime.tryParse(json['lastConnectedAt'] as String)
          : null,
    );
  }
}

enum MobileDiagnosticLevel { info, warning, error }

@immutable
class MobileConnectionLogEntry {
  const MobileConnectionLogEntry({
    required this.timestamp,
    required this.level,
    required this.message,
    this.hostId,
  });

  final DateTime timestamp;
  final MobileDiagnosticLevel level;
  final String message;
  final String? hostId;
}

final RegExp _secretPatterns = RegExp(
  r'(Bearer\s+[A-Za-z0-9._\-]+)|((?:token|secret|password|api[_-]?key)\s*[=:]\s*[^\s,;]+)',
  caseSensitive: false,
);

/// Scrubs bearer/token/password fragments before storing or displaying mobile
/// diagnostic log entries.
String scrubMobileDiagnosticText(String raw) {
  return raw.replaceAll(_secretPatterns, '[REDACTED]');
}

/// Manages Xconnect-one mobile hosts with strict per-host secret isolation.
class MobileHostCatalogController extends ChangeNotifier {
  MobileHostCatalogController({
    ShellSecureStore? secureStore,
    String Function()? idGenerator,
    int maxDiagnostics = 80,
  }) : _secureStore = secureStore ?? const FlutterShellSecureStore(),
       _idGenerator = idGenerator ?? const Uuid().v4,
       _maxDiagnostics = maxDiagnostics;

  static const String catalogStorageKey = 'xworkmate.mobile.host_catalog.v1';
  static const String activeHostStorageKey = 'xworkmate.mobile.active_host.v1';
  static const String _tokenPrefix = 'xworkmate.mobile.host_token.';

  final ShellSecureStore _secureStore;
  final String Function() _idGenerator;
  final int _maxDiagnostics;

  final List<XConnectHostNode> _hosts = <XConnectHostNode>[];
  final List<MobileConnectionLogEntry> _diagnostics =
      <MobileConnectionLogEntry>[];
  String? _activeHostId;
  bool _loaded = false;

  List<XConnectHostNode> get hosts =>
      List<XConnectHostNode>.unmodifiable(_hosts);

  List<MobileConnectionLogEntry> get diagnostics =>
      List<MobileConnectionLogEntry>.unmodifiable(_diagnostics);

  bool get isLoaded => _loaded;

  XConnectHostNode? get activeHost {
    if (_activeHostId == null) {
      return null;
    }
    for (final host in _hosts) {
      if (host.id == _activeHostId) {
        return host;
      }
    }
    return null;
  }

  /// Loads saved non-secret host metadata from secure store.
  Future<void> load() async {
    try {
      final raw = await _secureStore.read(catalogStorageKey);
      _hosts.clear();
      if (raw != null && raw.trim().isNotEmpty) {
        final decoded = jsonDecode(raw);
        if (decoded is List) {
          for (final item in decoded) {
            if (item is Map<String, dynamic>) {
              final node = XConnectHostNode.fromJson(item);
              if (node != null) {
                _hosts.add(node);
              }
            }
          }
        }
      }
      final savedActiveId = await _secureStore.read(activeHostStorageKey);
      _activeHostId = _hosts.any((h) => h.id == savedActiveId)
          ? savedActiveId
          : null;
    } catch (error) {
      debugPrint('Failed to load mobile host catalog: $error');
      recordDiagnostic(
        level: MobileDiagnosticLevel.warning,
        message: 'Failed to load saved mobile host catalog.',
      );
    } finally {
      _loaded = true;
      notifyListeners();
    }
  }

  /// Adds a validated `https://` Xconnect-one host and stores its optional
  /// token strictly under a host-scoped secure-storage key.
  Future<XConnectHostNode> addHost({
    required String name,
    required Uri endpointUri,
    String? xconnectNodeId,
    MobilePermissionTier permissionTier = MobilePermissionTier.approve,
    String? authToken,
    bool activate = true,
  }) async {
    final validation = validateMobileHostEndpoint(endpointUri);
    if (!validation.isValid) {
      throw ArgumentError(validation.errorMessage);
    }
    final normalizedName = name.trim().isEmpty
        ? endpointUri.host
        : name.trim();
    final node = XConnectHostNode(
      id: _idGenerator(),
      name: normalizedName,
      endpointUri: endpointUri,
      xconnectNodeId: xconnectNodeId?.trim().isEmpty ?? true
          ? null
          : xconnectNodeId!.trim(),
      permissionTier: permissionTier,
      lastConnectedAt: DateTime.now().toUtc(),
    );
    _hosts.add(node);
    if (activate) {
      _activeHostId = node.id;
    }
    await _persistCatalog();
    final cleanedToken = authToken?.trim();
    if (cleanedToken != null && cleanedToken.isNotEmpty) {
      await _secureStore.write('$_tokenPrefix${node.id}', cleanedToken);
    }
    recordDiagnostic(
      hostId: node.id,
      level: MobileDiagnosticLevel.info,
      message: 'Paired Xconnect-one host ${node.name} (${endpointUri.host}).',
    );
    notifyListeners();
    return node;
  }

  /// Selects an existing host as the active remote target.
  Future<void> selectHost(String hostId) async {
    if (!_hosts.any((host) => host.id == hostId)) {
      return;
    }
    _activeHostId = hostId;
    await _secureStore.write(activeHostStorageKey, hostId);
    final selected = activeHost;
    recordDiagnostic(
      hostId: hostId,
      level: MobileDiagnosticLevel.info,
      message: 'Switched active Xconnect-one host to ${selected?.name ?? hostId}.',
    );
    notifyListeners();
  }

  /// Removes a host and deletes its scoped credential from secure storage.
  Future<void> removeHost(String hostId) async {
    _hosts.removeWhere((host) => host.id == hostId);
    if (_activeHostId == hostId) {
      _activeHostId = _hosts.isEmpty ? null : _hosts.first.id;
    }
    await _secureStore.delete('$_tokenPrefix$hostId');
    await _persistCatalog();
    recordDiagnostic(
      hostId: hostId,
      level: MobileDiagnosticLevel.info,
      message: 'Removed Xconnect-one host and cleared scoped credential.',
    );
    notifyListeners();
  }

  /// Reads the bearer token strictly for [hostId] with zero fallback.
  Future<String?> readHostToken(String hostId) async {
    if (hostId.trim().isEmpty) {
      return null;
    }
    final token = await _secureStore.read('$_tokenPrefix$hostId');
    if (token == null || token.trim().isEmpty) {
      return null;
    }
    return token.trim();
  }

  /// Returns whether the currently selected host has a non-empty auth token.
  Future<bool> hasActiveHostToken() async {
    final host = activeHost;
    if (host == null) {
      return false;
    }
    final token = await readHostToken(host.id);
    return token != null && token.isNotEmpty;
  }

  /// Signs out and clears all persisted per-host tokens and active selection.
  Future<void> signOutAndDisconnect() async {
    for (final host in _hosts) {
      await _secureStore.delete('$_tokenPrefix${host.id}');
    }
    _activeHostId = null;
    await _secureStore.delete(activeHostStorageKey);
    recordDiagnostic(
      level: MobileDiagnosticLevel.info,
      message: 'Signed out and disconnected all Xconnect-one mobile sessions.',
    );
    notifyListeners();
  }

  void recordDiagnostic({
    String? hostId,
    required MobileDiagnosticLevel level,
    required String message,
  }) {
    _diagnostics.insert(
      0,
      MobileConnectionLogEntry(
        timestamp: DateTime.now().toUtc(),
        level: level,
        hostId: hostId,
        message: scrubMobileDiagnosticText(message),
      ),
    );
    if (_diagnostics.length > _maxDiagnostics) {
      _diagnostics.removeRange(_maxDiagnostics, _diagnostics.length);
    }
    notifyListeners();
  }

  Future<void> _persistCatalog() async {
    final payload = jsonEncode(
      _hosts.map((host) => host.toJson()).toList(growable: false),
    );
    await _secureStore.write(catalogStorageKey, payload);
    if (_activeHostId == null) {
      await _secureStore.delete(activeHostStorageKey);
    } else {
      await _secureStore.write(activeHostStorageKey, _activeHostId!);
    }
  }
}
