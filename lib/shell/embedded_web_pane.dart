import 'dart:collection';
import 'dart:ui' show Rect;

import 'package:flutter/foundation.dart';

/// Supported actions for controlling an embedded external web pane.
enum EmbeddedWebPaneAction {
  reload,
  goBack,
  goForward,
  navigate,
}

/// Validation failure raised by embedded web pane helpers.
@immutable
class EmbeddedWebPaneValidationException implements Exception {
  const EmbeddedWebPaneValidationException(this.code, this.message);

  final String code;
  final String message;

  @override
  String toString() => 'EmbeddedWebPaneValidationException($code: $message)';
}

/// Allowlisted host suffixes per embedded workspace pane ID.
const Map<String, List<String>> embeddedWebPaneHostAllowlist = <String, List<String>>{
  'beakro': <String>['guance.com'],
  'slack': <String>['slack.com'],
};

/// Validates that [rawId] is a supported embedded web pane identifier.
String validateEmbeddedWebPaneId(String? rawId) {
  final id = rawId?.trim() ?? '';
  if (!embeddedWebPaneHostAllowlist.containsKey(id)) {
    throw EmbeddedWebPaneValidationException(
      'invalid_pane_id',
      'Unsupported embedded web pane "$rawId".',
    );
  }
  return id;
}

/// Validates that [rawUrl] is an `https://` URI without embedded credentials
/// whose host matches the allowlist for [paneId].
Uri validateEmbeddedWebPaneUri(String paneId, String? rawUrl) {
  final normalizedId = validateEmbeddedWebPaneId(paneId);
  if (rawUrl == null) {
    throw const EmbeddedWebPaneValidationException(
      'invalid_url',
      'URL is required.',
    );
  }
  final trimmed = rawUrl.trim();
  if (trimmed.isEmpty || RegExp(r'[\s\x00-\x1F\x7F]').hasMatch(trimmed)) {
    throw const EmbeddedWebPaneValidationException(
      'invalid_url',
      'URL must not be empty or contain whitespace/control characters.',
    );
  }
  final uri = Uri.tryParse(trimmed);
  if (uri == null || !uri.hasScheme) {
    throw const EmbeddedWebPaneValidationException('invalid_url', 'Malformed URL.');
  }
  if (uri.scheme.toLowerCase() != 'https') {
    throw EmbeddedWebPaneValidationException(
      'invalid_url_scheme',
      'Only https:// URLs are allowed (got ${uri.scheme}).',
    );
  }
  if (uri.host.isEmpty) {
    throw const EmbeddedWebPaneValidationException(
      'invalid_url',
      'URL host must not be empty.',
    );
  }
  if (uri.userInfo.isNotEmpty) {
    throw const EmbeddedWebPaneValidationException(
      'invalid_url_credentials',
      'URLs with embedded userinfo credentials are not allowed.',
    );
  }

  final host = uri.host.toLowerCase();
  final allowedSuffixes = embeddedWebPaneHostAllowlist[normalizedId]!;
  final matchesHost = allowedSuffixes.any(
    (suffix) => host == suffix || host.endsWith('.$suffix'),
  );
  if (!matchesHost) {
    throw EmbeddedWebPaneValidationException(
      'host_not_allowed',
      'Host "$host" is not allowed for embedded pane "$normalizedId".',
    );
  }
  return uri;
}

/// Validates finite viewport bounds for positioning an embedded web pane.
Rect validateEmbeddedWebPaneBounds({
  required Object? left,
  required Object? top,
  required Object? width,
  required Object? height,
}) {
  double parseFinite(Object? raw, String field) {
    if (raw is! num || !raw.isFinite) {
      throw EmbeddedWebPaneValidationException(
        'invalid_bounds',
        'Bounds "$field" must be a finite number.',
      );
    }
    return raw.toDouble();
  }

  final l = parseFinite(left, 'left');
  final t = parseFinite(top, 'top');
  final w = parseFinite(width, 'width');
  final h = parseFinite(height, 'height');
  if (l < 0 || t < 0 || w <= 0 || h <= 0) {
    throw const EmbeddedWebPaneValidationException(
      'invalid_bounds',
      'Bounds require left >= 0, top >= 0, width > 0, and height > 0.',
    );
  }
  return Rect.fromLTWH(l, t, w, h);
}

/// Validates an embedded web pane control action name.
EmbeddedWebPaneAction validateEmbeddedWebPaneAction(String? rawAction) {
  switch (rawAction?.trim()) {
    case 'reload':
      return EmbeddedWebPaneAction.reload;
    case 'goBack':
      return EmbeddedWebPaneAction.goBack;
    case 'goForward':
      return EmbeddedWebPaneAction.goForward;
    case 'navigate':
      return EmbeddedWebPaneAction.navigate;
    default:
      throw EmbeddedWebPaneValidationException(
        'invalid_action',
        'Unsupported embedded web pane action "$rawAction".',
      );
  }
}

typedef EmbeddedWebPaneControlHandler = Future<void> Function(
  String id,
  EmbeddedWebPaneAction action,
  Uri? url,
);

/// Coordinates visibility, viewport bounds, and navigation state for external
/// embedded web panes (`beakro`, `slack`) hosted alongside the DSH WebView.
class EmbeddedWebPaneController extends ChangeNotifier {
  final Map<String, Uri> _paneUrls = <String, Uri>{};
  String? _activePaneId;
  Rect? _activeBounds;
  EmbeddedWebPaneControlHandler? _controlHandler;

  String? get activePaneId => _activePaneId;
  Rect? get activeBounds => _activeBounds;
  Map<String, Uri> get paneUrls => UnmodifiableMapView<String, Uri>(_paneUrls);

  Uri? urlFor(String paneId) => _paneUrls[paneId];

  void bindControlHandler(EmbeddedWebPaneControlHandler? handler) {
    _controlHandler = handler;
  }

  void showPane({
    required String id,
    required Uri url,
    required Rect bounds,
  }) {
    final prevUrl = _paneUrls[id];
    final unchanged =
        _activePaneId == id && _activeBounds == bounds && prevUrl == url;
    _paneUrls[id] = url;
    _activePaneId = id;
    _activeBounds = bounds;
    if (!unchanged) {
      notifyListeners();
    }
  }

  void hidePane() {
    if (_activePaneId == null && _activeBounds == null) {
      return;
    }
    _activePaneId = null;
    _activeBounds = null;
    notifyListeners();
  }

  Future<void> controlPane({
    required String id,
    required EmbeddedWebPaneAction action,
    Uri? url,
  }) async {
    if (action == EmbeddedWebPaneAction.navigate && url != null) {
      final changed = _paneUrls[id] != url;
      _paneUrls[id] = url;
      if (changed) {
        notifyListeners();
      }
    }
    final handler = _controlHandler;
    if (handler != null) {
      await handler(id, action, url);
    }
  }
}
