import 'dart:convert';
import 'dart:io';
import 'dart:ui' show Rect;

import 'package:file_selector/file_selector.dart' as file_selector;
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'embedded_web_pane.dart';

/// Structured error thrown by [NativeBridgeDispatcher].
@immutable
class NativeBridgeException implements Exception {
  const NativeBridgeException(this.code, this.message);

  final String code;
  final String message;

  Map<String, dynamic> toJson() => <String, dynamic>{
    'code': code,
    'message': message,
  };

  @override
  String toString() => 'NativeBridgeException($code: $message)';
}

/// Structured response serialized back to the WebView bridge caller.
@immutable
class NativeBridgeResponse {
  const NativeBridgeResponse.success({this.id, this.result})
    : ok = true,
      error = null;

  const NativeBridgeResponse.failure({this.id, required this.error})
    : ok = false,
      result = null;

  final Object? id;
  final bool ok;
  final Object? result;
  final NativeBridgeException? error;

  Map<String, dynamic> toJson() => <String, dynamic>{
    'id': id,
    'ok': ok,
    if (ok) 'result': result else 'error': error!.toJson(),
  };

  String toJsonString() => jsonEncode(toJson());
}

/// Abstract key-value secure store scoped to the thin shell.
abstract interface class ShellSecureStore {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> delete(String key);
}

/// Production [ShellSecureStore] backed by [FlutterSecureStorage].
class FlutterShellSecureStore implements ShellSecureStore {
  const FlutterShellSecureStore([
    this._storage = const FlutterSecureStorage(),
  ]);

  final FlutterSecureStorage _storage;

  @override
  Future<String?> read(String key) => _storage.read(key: key);

  @override
  Future<void> write(String key, String value) =>
      _storage.write(key: key, value: value);

  @override
  Future<void> delete(String key) => _storage.delete(key: key);
}

/// Platform info payload returned to `window.xworkmateNative.getPlatformInfo`.
@immutable
class ShellPlatformInfo {
  const ShellPlatformInfo({
    required this.platform,
    required this.appVersion,
    required this.isDesktop,
    required this.topClearancePx,
    required this.leadingClearancePx,
  });

  final String platform;
  final String appVersion;
  final bool isDesktop;
  final double topClearancePx;
  final double leadingClearancePx;

  Map<String, dynamic> toJson() => <String, dynamic>{
    'platform': platform,
    'appVersion': appVersion,
    'isDesktop': isDesktop,
    'topClearancePx': topClearancePx,
    'leadingClearancePx': leadingClearancePx,
  };
}

typedef DirectoryPickerFn = Future<String?> Function({String? initialDirectory});
typedef ExternalUrlLauncherFn = Future<bool> Function(Uri uri);
typedef PlatformInfoProviderFn = Future<ShellPlatformInfo> Function();
typedef FileRevealerFn = Future<void> Function(String targetPath);
typedef SaveExportFileFn = Future<String?> Function({
  required String suggestedName,
  required String content,
  bool isBase64,
});
typedef PickImportFileFn = Future<Map<String, dynamic>?> Function({
  List<String> allowedExtensions,
});
typedef ShowEmbeddedWebPaneFn = Future<void> Function(
  String id,
  Uri url,
  Rect bounds,
);
typedef HideEmbeddedWebPaneFn = Future<void> Function();
typedef ControlEmbeddedWebPaneFn = Future<void> Function(
  String id,
  EmbeddedWebPaneAction action,
  Uri? url,
);

/// Allowlisted `window.xworkmateNative` message dispatcher.
class NativeBridgeDispatcher {
  NativeBridgeDispatcher({
    ShellSecureStore? secureStore,
    DirectoryPickerFn? pickDirectory,
    ExternalUrlLauncherFn? launchExternalUrl,
    PlatformInfoProviderFn? platformInfoProvider,
    FileRevealerFn? revealFile,
    SaveExportFileFn? saveExportFile,
    PickImportFileFn? pickImportFile,
    VoidCallback? onUiReady,
    VoidCallback? onEnterSafeMode,
    VoidCallback? onTriggerRollbackLkg,
    ShowEmbeddedWebPaneFn? onShowEmbeddedWebPane,
    HideEmbeddedWebPaneFn? onHideEmbeddedWebPane,
    ControlEmbeddedWebPaneFn? onControlEmbeddedWebPane,
    String? operatingSystem,
    this.allowedOrigin,
  }) : _secureStore = secureStore ?? const FlutterShellSecureStore(),
       _pickDirectory = pickDirectory ?? defaultDirectoryPicker,
       _launchExternalUrl = launchExternalUrl ?? defaultExternalUrlLauncher,
       _platformInfoProvider = platformInfoProvider,
       _revealFile = revealFile,
       _saveExportFile = saveExportFile ?? defaultSaveExportFile,
       _pickImportFile = pickImportFile ?? defaultPickImportFile,
       _onUiReady = onUiReady,
       _onEnterSafeMode = onEnterSafeMode,
       _onTriggerRollbackLkg = onTriggerRollbackLkg,
       _onShowEmbeddedWebPane = onShowEmbeddedWebPane,
       _onHideEmbeddedWebPane = onHideEmbeddedWebPane,
       _onControlEmbeddedWebPane = onControlEmbeddedWebPane,
       _operatingSystem = operatingSystem ?? Platform.operatingSystem;

  static const String jsChannelName = 'XWorkmateNativeBridge';
  static const String secureKeyPrefix = 'xworkmate.dsh.';

  static const Set<String> allowedMethods = <String>{
    'pickDirectory',
    'openExternalUrl',
    'getPlatformInfo',
    'secureStoreGet',
    'secureStoreSet',
    'secureStoreDelete',
    'revealInFinder',
    'reportUiReady',
    'saveExportFile',
    'pickImportFile',
    'enterSafeMode',
    'triggerRollbackLkg',
    'showEmbeddedWebPane',
    'hideEmbeddedWebPane',
    'controlEmbeddedWebPane',
  };

  /// Optional expected origin (`http://127.0.0.1:<port>` or `https://...`)
  /// enforced when [dispatch] receives a [sourceOrigin].
  final Uri? allowedOrigin;

  final ShellSecureStore _secureStore;
  final DirectoryPickerFn _pickDirectory;
  final ExternalUrlLauncherFn _launchExternalUrl;
  final PlatformInfoProviderFn? _platformInfoProvider;
  final FileRevealerFn? _revealFile;
  final SaveExportFileFn _saveExportFile;
  final PickImportFileFn _pickImportFile;
  VoidCallback? _onUiReady;
  VoidCallback? _onEnterSafeMode;
  VoidCallback? _onTriggerRollbackLkg;
  ShowEmbeddedWebPaneFn? _onShowEmbeddedWebPane;
  HideEmbeddedWebPaneFn? _onHideEmbeddedWebPane;
  ControlEmbeddedWebPaneFn? _onControlEmbeddedWebPane;
  final String _operatingSystem;

  /// Binds lifecycle recovery callbacks when they were not explicitly supplied
  /// at construction time.
  void bindLifecycleHandlers({
    VoidCallback? onUiReady,
    VoidCallback? onEnterSafeMode,
    VoidCallback? onTriggerRollbackLkg,
  }) {
    _onUiReady ??= onUiReady;
    _onEnterSafeMode ??= onEnterSafeMode;
    _onTriggerRollbackLkg ??= onTriggerRollbackLkg;
  }

  /// Binds handlers for managing native embedded external web panes.
  void bindEmbeddedWebPaneHandlers({
    ShowEmbeddedWebPaneFn? onShowEmbeddedWebPane,
    HideEmbeddedWebPaneFn? onHideEmbeddedWebPane,
    ControlEmbeddedWebPaneFn? onControlEmbeddedWebPane,
  }) {
    _onShowEmbeddedWebPane = onShowEmbeddedWebPane;
    _onHideEmbeddedWebPane = onHideEmbeddedWebPane;
    _onControlEmbeddedWebPane = onControlEmbeddedWebPane;
  }

  bool get isDesktop =>
      _operatingSystem == 'macos' ||
      _operatingSystem == 'linux' ||
      _operatingSystem == 'windows';

  static Future<String?> defaultDirectoryPicker({String? initialDirectory}) {
    return file_selector.getDirectoryPath(
      initialDirectory: initialDirectory,
      confirmButtonText: 'Select',
    );
  }

  /// Opens a user-driven save dialog and writes [content] as UTF-8 or base64.
  static Future<String?> defaultSaveExportFile({
    required String suggestedName,
    required String content,
    bool isBase64 = false,
  }) async {
    final bytes = isBase64 ? base64Decode(content) : utf8.encode(content);
    final location = await file_selector.getSaveLocation(
      suggestedName: suggestedName,
      confirmButtonText: 'Save',
    );
    if (location == null) {
      return null;
    }
    await File(location.path).writeAsBytes(bytes, flush: true);
    return location.path;
  }

  /// Opens a user-driven file picker for `.json`/`.zip` import payloads.
  static Future<Map<String, dynamic>?> defaultPickImportFile({
    List<String> allowedExtensions = const <String>['json', 'zip'],
  }) async {
    final file = await file_selector.openFile(
      acceptedTypeGroups: <file_selector.XTypeGroup>[
        file_selector.XTypeGroup(
          label: 'XWorkmate Import Files',
          extensions: allowedExtensions,
        ),
      ],
      confirmButtonText: 'Import',
    );
    if (file == null) {
      return null;
    }
    final bytes = await file.readAsBytes();
    final isZip = file.name.toLowerCase().endsWith('.zip');
    if (isZip) {
      return <String, dynamic>{
        'path': file.path,
        'name': file.name,
        'content': base64Encode(bytes),
        'encoding': 'base64',
      };
    }
    return <String, dynamic>{
      'path': file.path,
      'name': file.name,
      'content': utf8.decode(bytes),
      'encoding': 'utf8',
    };
  }

  static Future<bool> defaultExternalUrlLauncher(Uri uri) {
    return launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  static Future<void> defaultFileRevealer(
    String targetPath, {
    String? operatingSystem,
  }) async {
    final os = operatingSystem ?? Platform.operatingSystem;
    switch (os) {
      case 'macos':
        await Process.start(
          'open',
          <String>['-R', targetPath],
          mode: ProcessStartMode.detached,
        );
      case 'linux':
        await Process.start(
          'xdg-open',
          <String>[File(targetPath).parent.path],
          mode: ProcessStartMode.detached,
        );
      case 'windows':
        await Process.start(
          'explorer.exe',
          <String>['/select,$targetPath'],
          mode: ProcessStartMode.detached,
        );
      default:
        throw NativeBridgeException(
          'unsupported_platform',
          'revealInFinder is not supported on $os.',
        );
    }
  }

  /// Validates that [rawUrl] is strictly an `https://` URL without embedded
  /// credentials (`user:pass@`) or whitespace/control characters.
  static Uri validateExternalHttpsUri(String? rawUrl) {
    if (rawUrl == null) {
      throw const NativeBridgeException('invalid_url', 'URL is required.');
    }
    final trimmed = rawUrl.trim();
    if (trimmed.isEmpty || RegExp(r'[\s\x00-\x1F\x7F]').hasMatch(trimmed)) {
      throw const NativeBridgeException(
        'invalid_url',
        'URL must not be empty or contain whitespace/control characters.',
      );
    }
    final uri = Uri.tryParse(trimmed);
    if (uri == null || !uri.hasScheme) {
      throw const NativeBridgeException('invalid_url', 'Malformed URL.');
    }
    if (uri.scheme.toLowerCase() != 'https') {
      throw NativeBridgeException(
        'invalid_url_scheme',
        'Only https:// URLs are allowed (got ${uri.scheme}).',
      );
    }
    if (uri.host.isEmpty) {
      throw const NativeBridgeException(
        'invalid_url',
        'URL host must not be empty.',
      );
    }
    if (uri.userInfo.isNotEmpty) {
      throw const NativeBridgeException(
        'invalid_url_credentials',
        'URLs with embedded userinfo credentials are not allowed.',
      );
    }
    return uri;
  }

  /// Validates that [key] is strictly scoped under [secureKeyPrefix].
  static String validateSecureStoreKey(String? key) {
    if (key == null || key.isEmpty) {
      throw const NativeBridgeException(
        'invalid_key',
        'Secure store key must not be empty.',
      );
    }
    if (!key.startsWith(secureKeyPrefix) ||
        key.length <= secureKeyPrefix.length) {
      throw const NativeBridgeException(
        'invalid_key',
        'Secure store key must start with "$secureKeyPrefix".',
      );
    }
    if (RegExp(r'[\s\x00-\x1F\x7F]').hasMatch(key)) {
      throw const NativeBridgeException(
        'invalid_key',
        'Secure store key must not contain whitespace or control characters.',
      );
    }
    return key;
  }

  /// Validates and launches an external `https://` URL without internal headers.
  Future<bool> openExternalUrl(String? rawUrl) async {
    final uri = validateExternalHttpsUri(rawUrl);
    return _launchExternalUrl(uri);
  }

  /// Dispatches a JSON-encoded bridge message from `window.xworkmateNative`.
  Future<NativeBridgeResponse> dispatch(
    String rawMessage, {
    Uri? sourceOrigin,
  }) async {
    Object? requestId;
    try {
      if (allowedOrigin != null && sourceOrigin != null) {
        if (sourceOrigin.origin != allowedOrigin!.origin) {
          throw NativeBridgeException(
            'origin_not_allowed',
            'Origin ${sourceOrigin.origin} is not permitted.',
          );
        }
      }

      final decoded = jsonDecode(rawMessage);
      if (decoded is! Map<String, dynamic>) {
        throw const NativeBridgeException(
          'invalid_message',
          'Bridge payload must be a JSON object.',
        );
      }

      requestId = decoded['id'];
      final method = decoded['method'];
      if (method is! String || method.isEmpty) {
        throw const NativeBridgeException(
          'invalid_method',
          'Bridge method must be a non-empty string.',
        );
      }
      if (!allowedMethods.contains(method)) {
        throw NativeBridgeException(
          'method_not_allowed',
          'Method "$method" is not in the native bridge allowlist.',
        );
      }

      final rawParams = decoded['params'];
      final params = rawParams is Map<String, dynamic>
          ? rawParams
          : const <String, dynamic>{};

      final result = await _invokeAllowedMethod(method, params);
      return NativeBridgeResponse.success(id: requestId, result: result);
    } on NativeBridgeException catch (error) {
      return NativeBridgeResponse.failure(id: requestId, error: error);
    } on FormatException catch (error) {
      return NativeBridgeResponse.failure(
        id: requestId,
        error: NativeBridgeException('invalid_json', error.message),
      );
    } catch (error) {
      return NativeBridgeResponse.failure(
        id: requestId,
        error: NativeBridgeException('internal_error', error.toString()),
      );
    }
  }

  Future<Object?> _invokeAllowedMethod(
    String method,
    Map<String, dynamic> params,
  ) async {
    switch (method) {
      case 'pickDirectory':
        final initialDirectory = params['initialDirectory'] as String?;
        final selected = await _pickDirectory(
          initialDirectory: initialDirectory,
        );
        return <String, dynamic>{'path': selected};

      case 'openExternalUrl':
        final url = params['url'] as String?;
        final launched = await openExternalUrl(url);
        return <String, dynamic>{'launched': launched};

      case 'getPlatformInfo':
        final info = await _resolvePlatformInfo();
        return info.toJson();

      case 'secureStoreGet':
        final key = validateSecureStoreKey(params['key'] as String?);
        final value = await _secureStore.read(key);
        return <String, dynamic>{'value': value};

      case 'secureStoreSet':
        final key = validateSecureStoreKey(params['key'] as String?);
        final value = params['value'];
        if (value is! String) {
          throw const NativeBridgeException(
            'invalid_value',
            'secureStoreSet requires a string value.',
          );
        }
        await _secureStore.write(key, value);
        return <String, dynamic>{'saved': true};

      case 'secureStoreDelete':
        final key = validateSecureStoreKey(params['key'] as String?);
        await _secureStore.delete(key);
        return <String, dynamic>{'deleted': true};

      case 'revealInFinder':
        if (!isDesktop) {
          throw NativeBridgeException(
            'unsupported_platform',
            'revealInFinder is only supported on desktop platforms (current: $_operatingSystem).',
          );
        }
        final targetPath = params['path'];
        if (targetPath is! String ||
            targetPath.trim().isEmpty ||
            targetPath.contains('\x00')) {
          throw const NativeBridgeException(
            'invalid_path',
            'revealInFinder requires a valid non-empty file path.',
          );
        }
        final revealer =
            _revealFile ??
            (path) => defaultFileRevealer(
              path,
              operatingSystem: _operatingSystem,
            );
        await revealer(targetPath);
        return <String, dynamic>{'revealed': true};

      case 'reportUiReady':
        _onUiReady?.call();
        return <String, dynamic>{'acknowledged': true};

      case 'saveExportFile':
        final rawName = params['suggestedName'];
        final suggestedName = rawName is String && rawName.trim().isNotEmpty
            ? rawName.trim()
            : 'xworkmate-export.json';
        if (suggestedName.contains('/') ||
            suggestedName.contains(r'\') ||
            suggestedName.contains('..') ||
            suggestedName.contains('\x00')) {
          throw const NativeBridgeException(
            'invalid_filename',
            'saveExportFile suggestedName must be a plain filename.',
          );
        }
        final content = params['content'];
        if (content is! String) {
          throw const NativeBridgeException(
            'invalid_content',
            'saveExportFile requires a string content.',
          );
        }
        final isBase64 =
            params['isBase64'] == true || params['encoding'] == 'base64';
        if (isBase64) {
          try {
            base64Decode(content);
          } on FormatException {
            throw const NativeBridgeException(
              'invalid_content',
              'saveExportFile received invalid base64 content.',
            );
          }
        }
        final savedPath = await _saveExportFile(
          suggestedName: suggestedName,
          content: content,
          isBase64: isBase64,
        );
        return <String, dynamic>{
          'path': savedPath,
          'saved': savedPath != null,
        };

      case 'pickImportFile':
        const defaultExtensions = <String>['json', 'zip'];
        final rawExts = params['allowedExtensions'] ?? params['extensions'];
        var allowedExtensions = defaultExtensions;
        if (rawExts is List) {
          final filtered = rawExts
              .whereType<String>()
              .map((ext) => ext.trim().toLowerCase().replaceFirst('.', ''))
              .where((ext) => ext == 'json' || ext == 'zip')
              .toSet()
              .toList(growable: false);
          if (filtered.isEmpty) {
            throw const NativeBridgeException(
              'invalid_extensions',
              'pickImportFile only supports .json and .zip files.',
            );
          }
          allowedExtensions = filtered;
        }
        final picked = await _pickImportFile(
          allowedExtensions: allowedExtensions,
        );
        return picked ??
            const <String, dynamic>{
              'path': null,
              'content': null,
            };

      case 'enterSafeMode':
        _onEnterSafeMode?.call();
        return <String, dynamic>{'triggered': true};

      case 'triggerRollbackLkg':
        _onTriggerRollbackLkg?.call();
        return <String, dynamic>{'triggered': true};

      case 'showEmbeddedWebPane':
        try {
          final id = validateEmbeddedWebPaneId(params['id'] as String?);
          final uri = validateEmbeddedWebPaneUri(id, params['url'] as String?);
          final bounds = validateEmbeddedWebPaneBounds(
            left: params['left'],
            top: params['top'],
            width: params['width'],
            height: params['height'],
          );
          await _onShowEmbeddedWebPane?.call(id, uri, bounds);
          return <String, dynamic>{'shown': true};
        } on EmbeddedWebPaneValidationException catch (error) {
          throw NativeBridgeException(error.code, error.message);
        }

      case 'hideEmbeddedWebPane':
        await _onHideEmbeddedWebPane?.call();
        return <String, dynamic>{'hidden': true};

      case 'controlEmbeddedWebPane':
        try {
          final id = validateEmbeddedWebPaneId(params['id'] as String?);
          final action = validateEmbeddedWebPaneAction(
            params['action'] as String?,
          );
          final uri = action == EmbeddedWebPaneAction.navigate
              ? validateEmbeddedWebPaneUri(id, params['url'] as String?)
              : null;
          await _onControlEmbeddedWebPane?.call(id, action, uri);
          return <String, dynamic>{'handled': true};
        } on EmbeddedWebPaneValidationException catch (error) {
          throw NativeBridgeException(error.code, error.message);
        }

      default:
        throw NativeBridgeException(
          'method_not_allowed',
          'Method "$method" is not allowed.',
        );
    }
  }

  Future<ShellPlatformInfo> _resolvePlatformInfo() async {
    if (_platformInfoProvider != null) {
      return _platformInfoProvider();
    }
    String appVersion = '0.0.0';
    try {
      final info = await PackageInfo.fromPlatform();
      if (info.version.isNotEmpty) {
        appVersion = info.buildNumber.isNotEmpty
            ? '${info.version}+${info.buildNumber}'
            : info.version;
      }
    } catch (_) {
      // Fallback version when platform channel is unavailable.
    }
    return ShellPlatformInfo(
      platform: _operatingSystem,
      appVersion: appVersion,
      isDesktop: isDesktop,
      topClearancePx: 0,
      leadingClearancePx: 0,
    );
  }

  /// Minimal JavaScript shim exposing `window.xworkmateNative` on top of the
  /// Flutter [jsChannelName] channel. Injected only into the trusted origin.
  static const String bootstrapJavaScript = r'''
(function() {
  if (window.xworkmateNative && window.xworkmateNative.__xworkmateInitialized) {
    return;
  }
  const pending = new Map();
  let nextId = 1;

  window.__xworkmateNativeReceive = function(payload) {
    const entry = pending.get(payload && payload.id);
    if (!entry) return;
    pending.delete(payload.id);
    if (payload.ok) {
      entry.resolve(payload.result);
    } else {
      const err = new Error((payload.error && payload.error.message) || 'Native bridge error');
      err.code = payload.error && payload.error.code;
      entry.reject(err);
    }
  };

  function invoke(method, params) {
    return new Promise(function(resolve, reject) {
      if (!window.XWorkmateNativeBridge || typeof window.XWorkmateNativeBridge.postMessage !== 'function') {
        reject(new Error('XWorkmateNativeBridge channel unavailable'));
        return;
      }
      const id = nextId++;
      pending.set(id, { resolve: resolve, reject: reject });
      window.XWorkmateNativeBridge.postMessage(JSON.stringify({
        id: id,
        method: method,
        params: params || {}
      }));
    });
  }

  window.xworkmateNative = Object.freeze({
    __xworkmateInitialized: true,
    pickDirectory: function(params) { return invoke('pickDirectory', params); },
    openExternalUrl: function(url) { return invoke('openExternalUrl', { url: url }); },
    getPlatformInfo: function() { return invoke('getPlatformInfo', {}); },
    secureStoreGet: function(key) { return invoke('secureStoreGet', { key: key }); },
    secureStoreSet: function(key, value) { return invoke('secureStoreSet', { key: key, value: value }); },
    secureStoreDelete: function(key) { return invoke('secureStoreDelete', { key: key }); },
    revealInFinder: function(path) { return invoke('revealInFinder', { path: path }); },
    reportUiReady: function() { return invoke('reportUiReady', {}); },
    saveExportFile: function(params) { return invoke('saveExportFile', params); },
    pickImportFile: function(params) { return invoke('pickImportFile', params); },
    enterSafeMode: function() { return invoke('enterSafeMode', {}); },
    triggerRollbackLkg: function() { return invoke('triggerRollbackLkg', {}); },
    showEmbeddedWebPane: function(params) { return invoke('showEmbeddedWebPane', params); },
    hideEmbeddedWebPane: function() { return invoke('hideEmbeddedWebPane', {}); },
    controlEmbeddedWebPane: function(params) { return invoke('controlEmbeddedWebPane', params); }
  });
})();
''';
}
