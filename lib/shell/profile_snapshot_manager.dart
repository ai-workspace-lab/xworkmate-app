import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

/// Exception thrown by [ProfileSnapshotManager] when snapshot validation,
/// rollback, or manifest import fails.
class ProfileSnapshotException implements Exception {
  const ProfileSnapshotException(this.message);

  final String message;

  @override
  String toString() => 'ProfileSnapshotException: $message';
}

/// Immutable summary metadata for a stored `XWorkmateProfileSnapshot v1` entry.
class ProfileSnapshotSummary {
  const ProfileSnapshotSummary({
    required this.snapshotId,
    required this.createdAt,
    required this.trigger,
    this.label,
    this.isLkg = false,
    required this.fingerprint,
    this.files = const <String>[],
    this.pluginCount = 0,
  });

  final String snapshotId;
  final DateTime createdAt;
  final String trigger;
  final String? label;
  final bool isLkg;
  final String fingerprint;
  final List<String> files;
  final int pluginCount;

  ProfileSnapshotSummary copyWith({
    bool? isLkg,
    String? label,
  }) {
    return ProfileSnapshotSummary(
      snapshotId: snapshotId,
      createdAt: createdAt,
      trigger: trigger,
      label: label ?? this.label,
      isLkg: isLkg ?? this.isLkg,
      fingerprint: fingerprint,
      files: files,
      pluginCount: pluginCount,
    );
  }

  Map<String, dynamic> toJson() => <String, dynamic>{
    'snapshotId': snapshotId,
    'createdAt': createdAt.toUtc().toIso8601String(),
    'trigger': trigger,
    if (label != null && label!.isNotEmpty) 'label': label,
    'isLkg': isLkg,
    'fingerprint': fingerprint,
    'files': files,
    'pluginCount': pluginCount,
  };

  static ProfileSnapshotSummary? tryFromJson(Object? raw) {
    if (raw is! Map<String, dynamic>) {
      return null;
    }
    final snapshotId = (raw['snapshotId'] as String?)?.trim();
    final createdAtRaw = (raw['createdAt'] as String?)?.trim();
    final trigger = (raw['trigger'] as String?)?.trim();
    final fingerprint = (raw['fingerprint'] as String?)?.trim() ?? '';
    if (snapshotId == null ||
        snapshotId.isEmpty ||
        createdAtRaw == null ||
        trigger == null ||
        trigger.isEmpty) {
      return null;
    }
    final createdAt = DateTime.tryParse(createdAtRaw);
    if (createdAt == null) {
      return null;
    }
    final rawFiles = raw['files'];
    final files = rawFiles is List
        ? rawFiles.whereType<String>().toList(growable: false)
        : const <String>[];
    final pluginCountRaw = raw['pluginCount'];
    final pluginCount = pluginCountRaw is int ? pluginCountRaw : 0;

    return ProfileSnapshotSummary(
      snapshotId: snapshotId,
      createdAt: createdAt.toUtc(),
      trigger: trigger,
      label: (raw['label'] as String?)?.trim(),
      isLkg: raw['isLkg'] == true,
      fingerprint: fingerprint,
      files: files,
      pluginCount: pluginCount,
    );
  }
}

/// Manages `$userHomeDir/snapshots/` using the `XWorkmateProfileSnapshot v1`
/// schema, redaction gates, LKG tracking, rolling retention, and manifest
/// import/export.
class ProfileSnapshotManager {
  ProfileSnapshotManager({
    required this.userHomeDir,
    this.profileName = 'xworkmate-distro',
    this.maxAutoSnapshots = 10,
    DateTime Function()? clock,
  }) : _clock = clock ?? DateTime.now;

  static const String schemaName = 'XWorkmateProfileSnapshot';
  static const String pluginsManifestSchemaName = 'XWorkmatePluginsManifest';
  static const int schemaVersion = 1;

  /// Explicit allowlist of profile configuration files included in snapshots.
  /// Never includes `.credentials.yaml`, `sessions/`, or cookies.
  static const List<String> profileFileNames = <String>[
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    'compatibility.json',
    'cordis.patch.yml',
    'market-state.json',
  ];

  static const Set<String> _sensitiveKeyTokens = <String>{
    'apikey',
    'token',
    'secret',
    'password',
    'authorization',
    'cookie',
    'privatekey',
    'launchtoken',
    'sessiontoken',
    'accesstoken',
    'refreshtoken',
    'clientsecret',
    'credentials',
  };

  static final RegExp _secretValueRegex = RegExp(
    r'(?:sk-[A-Za-z0-9._-]{4,}|AIza[A-Za-z0-9_-]{6,}|ghp_[A-Za-z0-9]{6,}|xoxb-[A-Za-z0-9-]{6,})',
  );

  static final RegExp _bearerRegex = RegExp(
    r'(Bearer\s+)[A-Za-z0-9._\-+/=]+',
    caseSensitive: false,
  );

  static final RegExp _keyValueTextRegex = RegExp(
    r'((?:api[_-]?key|token|secret|password|authorization|cookie|private[_-]?key)\s*[:=]\s*)(?:"[^"]*"|'
    r"'[^']*'|\S+)",
    caseSensitive: false,
  );

  static final RegExp _yamlKeyLineRegex = RegExp(
    r'^(\s*(?:-\s+)?)([^#\s][^:]*?)\s*:\s*(.*)$',
  );

  final String userHomeDir;
  final String profileName;
  final int maxAutoSnapshots;
  final DateTime Function()? _clock;

  int _idSequence = 0;

  String get snapshotsDirPath => _joinPath(userHomeDir, 'snapshots');
  String get indexFilePath => _joinPath(snapshotsDirPath, 'index.json');
  String get profileDirPath =>
      _joinPath(userHomeDir, 'profiles', profileName);

  DateTime _nowUtc() => (_clock?.call() ?? DateTime.now()).toUtc();

  /// Normalizes `link:`, `workspace:`, `file:`, or local filesystem plugin
  /// specifiers to `builtin:<name>` so manifests avoid machine-local paths.
  static String normalizePluginSpec(String pluginName, String rawSpec) {
    final trimmed = rawSpec.trim();
    if (trimmed.isEmpty) {
      return 'builtin:$pluginName';
    }
    final lower = trimmed.toLowerCase();
    final isLocalOrLink =
        lower.startsWith('link:') ||
        lower.startsWith('workspace:') ||
        lower.startsWith('file:') ||
        trimmed.startsWith('/') ||
        trimmed.startsWith('./') ||
        trimmed.startsWith('../') ||
        RegExp(r'^[A-Za-z]:[\\/]').hasMatch(trimmed);
    if (isLocalOrLink) {
      return 'builtin:$pluginName';
    }
    return trimmed;
  }

  /// Strips sensitive credentials and token patterns from text payloads.
  static String redactSensitiveText(String input) {
    var result = input.replaceAllMapped(
      _bearerRegex,
      (m) => '${m.group(1)}[REDACTED]',
    );
    result = result.replaceAllMapped(
      _keyValueTextRegex,
      (m) => '${m.group(1)}[REDACTED]',
    );
    result = result.replaceAll(_secretValueRegex, '[REDACTED]');
    return result;
  }

  /// Redacts sensitive keys and secret values from `cordis.patch.yml` while
  /// preserving YAML structure and non-secret comments/configuration.
  static String redactCordisPatchYaml(String yamlText) {
    final lines = const LineSplitter().convert(yamlText);
    final output = <String>[];
    int? redactedBlockIndent;

    for (final line in lines) {
      final trimmed = line.trim();
      if (trimmed.isEmpty || trimmed.startsWith('#')) {
        output.add(line);
        continue;
      }

      final leadingSpaces = line.length - line.trimLeft().length;
      if (redactedBlockIndent != null) {
        if (leadingSpaces > redactedBlockIndent) {
          output.add('${' ' * leadingSpaces}[REDACTED]');
          continue;
        }
        redactedBlockIndent = null;
      }

      final match = _yamlKeyLineRegex.firstMatch(line);
      if (match != null) {
        final prefix = match.group(1)!;
        final rawKey = match.group(2)!;
        final rest = match.group(3)!;

        if (_isSensitiveKeyName(rawKey)) {
          final cleanRest = rest.trim();
          if (cleanRest.isEmpty ||
              cleanRest == '|' ||
              cleanRest == '>' ||
              cleanRest.startsWith('#')) {
            redactedBlockIndent = leadingSpaces;
            output.add('$prefix$rawKey: "[REDACTED]"');
          } else {
            output.add('$prefix$rawKey: "[REDACTED]"');
          }
          continue;
        }
      }

      output.add(redactSensitiveText(line));
    }

    final endedWithNewline = yamlText.endsWith('\n');
    return endedWithNewline ? '${output.join('\n')}\n' : output.join('\n');
  }

  /// Validates that [value] contains no forbidden secret keys or secret token
  /// patterns anywhere in the JSON structure.
  static void assertNoSensitiveJsonFields(Object? value, {String path = r'$'}) {
    if (value is Map) {
      for (final entry in value.entries) {
        final key = entry.key.toString();
        if (_isSensitiveKeyName(key)) {
          throw ProfileSnapshotException(
            'Forbidden sensitive field "$key" detected at $path.',
          );
        }
        assertNoSensitiveJsonFields(entry.value, path: '$path.$key');
      }
      return;
    }
    if (value is List) {
      for (var i = 0; i < value.length; i++) {
        assertNoSensitiveJsonFields(value[i], path: '$path[$i]');
      }
      return;
    }
    if (value is String) {
      if (_secretValueRegex.hasMatch(value) || _bearerRegex.hasMatch(value)) {
        throw ProfileSnapshotException(
          'Forbidden secret token value detected at $path.',
        );
      }
    }
  }

  static bool _isSensitiveKeyName(String rawKey) {
    final cleaned = rawKey
        .replaceAll('"', '')
        .replaceAll("'", '')
        .replaceAll(RegExp(r'[-_\s]'), '')
        .toLowerCase();
    if (_sensitiveKeyTokens.contains(cleaned)) {
      return true;
    }
    for (final token in _sensitiveKeyTokens) {
      if (cleaned.endsWith(token)) {
        return true;
      }
    }
    return false;
  }

  /// Creates a new profile snapshot in `$userHomeDir/snapshots/<snapshotId>/`.
  Future<ProfileSnapshotSummary> createSnapshot({
    required String trigger,
    String? label,
  }) async {
    final cleanTrigger = _sanitizeTrigger(trigger);
    final now = _nowUtc();
    final snapshotsDir = Directory(snapshotsDirPath);
    if (!snapshotsDir.existsSync()) {
      snapshotsDir.createSync(recursive: true);
    }

    final snapshotId = _allocateSnapshotId(now, cleanTrigger);
    final snapshotDir = Directory(_joinPath(snapshotsDirPath, snapshotId));
    snapshotDir.createSync(recursive: true);

    final captured = _readAndSanitizeLiveProfileFiles();
    final copiedFiles = <String>[];
    for (final entry in captured.entries) {
      File(_joinPath(snapshotDir.path, entry.key))
          .writeAsStringSync(entry.value);
      copiedFiles.add(entry.key);
    }

    final fingerprint = _computeFingerprint(captured);
    final plugins = _extractNormalizedPlugins(captured['package.json']);
    final bundles = _extractBundles(captured['package.json']);

    final manifest = <String, dynamic>{
      'schema': schemaName,
      'version': schemaVersion,
      'snapshotId': snapshotId,
      'createdAt': now.toIso8601String(),
      'trigger': cleanTrigger,
      if (label != null && label.trim().isNotEmpty) 'label': label.trim(),
      'fingerprint': fingerprint,
      'profileName': profileName,
      'files': copiedFiles,
      'plugins': plugins,
      'bundles': bundles,
    };
    File(_joinPath(snapshotDir.path, 'manifest.json')).writeAsStringSync(
      '${const JsonEncoder.withIndent('  ').convert(manifest)}\n',
    );

    final summary = ProfileSnapshotSummary(
      snapshotId: snapshotId,
      createdAt: now,
      trigger: cleanTrigger,
      label: label?.trim().isEmpty ?? true ? null : label!.trim(),
      isLkg: false,
      fingerprint: fingerprint,
      files: copiedFiles,
      pluginCount: plugins.length,
    );

    final index = _readIndex();
    final updatedSnapshots = <ProfileSnapshotSummary>[
      summary,
      ...index.snapshots,
    ];
    final pruned = _pruneRollingSnapshots(
      updatedSnapshots,
      lkgSnapshotId: index.lkgSnapshotId,
    );
    _writeIndex(
      _SnapshotIndexData(
        lkgSnapshotId: index.lkgSnapshotId,
        snapshots: pruned,
      ),
    );
    return summary;
  }

  /// Captures a new `lkg` snapshot only when live profile files exist and
  /// differ in fingerprint from the current LKG snapshot.
  Future<ProfileSnapshotSummary?> captureLkgIfChanged() async {
    final captured = _readAndSanitizeLiveProfileFiles();
    if (captured.isEmpty) {
      return null;
    }

    final fingerprint = _computeFingerprint(captured);
    final index = _readIndex();
    final currentLkg = _findSnapshot(index.snapshots, index.lkgSnapshotId);
    if (currentLkg != null && currentLkg.fingerprint == fingerprint) {
      return null;
    }

    final created = await createSnapshot(trigger: 'lkg');
    final refreshedIndex = _readIndex();
    final updatedList = refreshedIndex.snapshots
        .map(
          (item) => item.copyWith(isLkg: item.snapshotId == created.snapshotId),
        )
        .toList(growable: false);
    final pruned = _pruneRollingSnapshots(
      updatedList,
      lkgSnapshotId: created.snapshotId,
    );
    _writeIndex(
      _SnapshotIndexData(
        lkgSnapshotId: created.snapshotId,
        snapshots: pruned,
      ),
    );
    return created.copyWith(isLkg: true);
  }

  /// Lists stored snapshots newest-first.
  Future<List<ProfileSnapshotSummary>> listSnapshots() async {
    final index = _readIndex();
    return index.snapshots
        .map(
          (item) => item.copyWith(
            isLkg:
                index.lkgSnapshotId != null &&
                item.snapshotId == index.lkgSnapshotId,
          ),
        )
        .toList(growable: false);
  }

  /// Returns the currently marked Last Known Good snapshot, if any.
  Future<ProfileSnapshotSummary?> getLkgSnapshot() async {
    final index = _readIndex();
    final found = _findSnapshot(index.snapshots, index.lkgSnapshotId);
    return found?.copyWith(isLkg: true);
  }

  /// Restores the profile files from [snapshotId] after taking a `pre-rollback`
  /// safety snapshot of the current live profile.
  Future<ProfileSnapshotSummary> rollbackToSnapshot(String snapshotId) async {
    _validateSnapshotId(snapshotId);
    final index = _readIndex();
    final target = _findSnapshot(index.snapshots, snapshotId);
    final snapshotDir = Directory(_joinPath(snapshotsDirPath, snapshotId));
    if (target == null || !snapshotDir.existsSync()) {
      throw ProfileSnapshotException('Snapshot "$snapshotId" was not found.');
    }

    // Always capture a safety snapshot of current live files before modifying them.
    if (_readAndSanitizeLiveProfileFiles().isNotEmpty) {
      await createSnapshot(
        trigger: 'pre-rollback',
        label: 'Before rollback to $snapshotId',
      );
    }

    final targetProfileDir = Directory(profileDirPath);
    if (!targetProfileDir.existsSync()) {
      targetProfileDir.createSync(recursive: true);
    }

    for (final fileName in profileFileNames) {
      final snapshotFile = File(_joinPath(snapshotDir.path, fileName));
      final liveFile = File(_joinPath(targetProfileDir.path, fileName));
      if (snapshotFile.existsSync()) {
        var content = snapshotFile.readAsStringSync();
        if (fileName == 'cordis.patch.yml') {
          content = redactCordisPatchYaml(content);
        }
        liveFile.writeAsStringSync(content);
      } else if (liveFile.existsSync()) {
        liveFile.deleteSync();
      }
    }

    return target.copyWith(
      isLkg:
          index.lkgSnapshotId != null &&
          target.snapshotId == index.lkgSnapshotId,
    );
  }

  /// Exports a redacted diagnostic bundle (runtime logs + sanitized profile
  /// files + snapshot index) as a ZIP archive (or JSON if `.json` suffix).
  Future<void> exportDiagnosticsBundle({
    required List<String> logs,
    required String destinationPath,
  }) async {
    final destFile = File(destinationPath);
    if (!destFile.parent.existsSync()) {
      destFile.parent.createSync(recursive: true);
    }

    final redactedLogs = logs.map(redactSensitiveText).toList(growable: false);
    final liveFiles = _readAndSanitizeLiveProfileFiles();
    final plugins = _extractNormalizedPlugins(liveFiles['package.json']);
    final indexFile = File(indexFilePath);
    final indexText = indexFile.existsSync() ? indexFile.readAsStringSync() : '{}';

    final manifest = <String, dynamic>{
      'schema': schemaName,
      'version': schemaVersion,
      'exportedAt': _nowUtc().toIso8601String(),
      'profileName': profileName,
      'plugins': plugins,
      'files': liveFiles.keys.toList(growable: false),
    };

    if (destinationPath.toLowerCase().endsWith('.json')) {
      final payload = <String, dynamic>{
        'manifest': manifest,
        'logs': redactedLogs,
        'snapshotIndex': _tryDecodeJson(indexText) ?? <String, dynamic>{},
        'profileFiles': liveFiles,
      };
      destFile.writeAsStringSync(
        '${const JsonEncoder.withIndent('  ').convert(payload)}\n',
      );
      return;
    }

    final entries = <String, Uint8List>{
      'manifest.json': Uint8List.fromList(
        utf8.encode('${const JsonEncoder.withIndent('  ').convert(manifest)}\n'),
      ),
      'runtime-logs.txt': Uint8List.fromList(
        utf8.encode(
          redactedLogs.isEmpty ? '' : '${redactedLogs.join('\n')}\n',
        ),
      ),
      'snapshot-index.json': Uint8List.fromList(utf8.encode(indexText)),
      for (final entry in liveFiles.entries)
        'profile/${entry.key}': Uint8List.fromList(utf8.encode(entry.value)),
    };

    final zipBytes = _ZipArchiveWriter.encode(entries);
    destFile.writeAsBytesSync(zipBytes, flush: true);
  }

  /// Exports the active plugin manifest as normalized, secret-free JSON.
  Future<String> exportPluginsManifestJson() async {
    final liveFiles = _readAndSanitizeLiveProfileFiles();
    final plugins = _extractNormalizedPlugins(liveFiles['package.json']);
    final bundles = _extractBundles(liveFiles['package.json']);
    final compatibility = _tryDecodeJson(liveFiles['compatibility.json']);
    final cordisPatch = liveFiles['cordis.patch.yml'];
    final marketState = _tryDecodeJson(liveFiles['market-state.json']);

    final payload = <String, dynamic>{
      'schema': pluginsManifestSchemaName,
      'version': schemaVersion,
      'exportedAt': _nowUtc().toIso8601String(),
      'profileName': profileName,
      'plugins': <String, String>{
        for (final p in plugins) p['name'] as String: p['spec'] as String,
      },
      'bundles': bundles,
      'compatibility': ?compatibility,
      'cordisPatch': ?cordisPatch,
      'marketState': ?marketState,
    };
    return '${const JsonEncoder.withIndent('  ').convert(payload)}\n';
  }

  /// Validates and imports a plugins manifest JSON payload, creating a
  /// `pre-import` snapshot first and rejecting any forbidden secret fields.
  Future<ProfileSnapshotSummary> importPluginsManifestJson(
    String jsonText, {
    bool mirror = false,
  }) async {
    final Object? decoded;
    try {
      decoded = jsonDecode(jsonText);
    } on FormatException catch (error) {
      throw ProfileSnapshotException('Invalid JSON manifest: ${error.message}');
    }
    if (decoded is! Map<String, dynamic>) {
      throw const ProfileSnapshotException(
        'Manifest root must be a JSON object.',
      );
    }

    final schema = decoded['schema'];
    final version = decoded['version'];
    if ((schema != pluginsManifestSchemaName && schema != schemaName) ||
        version != schemaVersion) {
      throw const ProfileSnapshotException(
        'Unsupported manifest schema or version (expected v1).',
      );
    }

    assertNoSensitiveJsonFields(decoded);

    final importedPlugins = _parseImportedPlugins(decoded['plugins']);
    final preImportSnapshot = await createSnapshot(
      trigger: 'pre-import',
      label: mirror ? 'Before mirror import' : 'Before manifest import',
    );

    final targetProfileDir = Directory(profileDirPath);
    if (!targetProfileDir.existsSync()) {
      targetProfileDir.createSync(recursive: true);
    }

    final pkgFile = File(_joinPath(targetProfileDir.path, 'package.json'));
    final existingPkg = pkgFile.existsSync()
        ? (_tryDecodeJson(pkgFile.readAsStringSync()) ?? <String, dynamic>{})
        : <String, dynamic>{
            'name': 'xworkmate-distro-profile',
            'private': true,
          };

    final existingDepsRaw = existingPkg['dependencies'];
    final existingDeps = existingDepsRaw is Map
        ? <String, String>{
            for (final entry in existingDepsRaw.entries)
              entry.key.toString(): entry.value.toString(),
          }
        : <String, String>{};

    final nextDeps = <String, String>{};
    if (mirror) {
      // Keep existing local/builtin bindings for packages listed as builtin:*,
      // and mirror exact imported plugin set.
      for (final entry in importedPlugins.entries) {
        final name = entry.key;
        final spec = entry.value;
        if (spec.startsWith('builtin:') && existingDeps.containsKey(name)) {
          nextDeps[name] = existingDeps[name]!;
        } else {
          nextDeps[name] = spec;
        }
      }
    } else {
      nextDeps.addAll(existingDeps);
      for (final entry in importedPlugins.entries) {
        final name = entry.key;
        final spec = entry.value;
        if (spec.startsWith('builtin:') && existingDeps.containsKey(name)) {
          continue;
        }
        nextDeps[name] = spec;
      }
    }

    existingPkg['dependencies'] = nextDeps;

    final rawBundles = decoded['bundles'];
    if (rawBundles is List) {
      final importedBundles = rawBundles.whereType<String>().toList();
      final dshRaw = existingPkg['dsh'];
      final dshMap = dshRaw is Map
          ? Map<String, dynamic>.from(dshRaw)
          : <String, dynamic>{};
      final profileRaw = dshMap['profile'];
      final profileMap = profileRaw is Map
          ? Map<String, dynamic>.from(profileRaw)
          : <String, dynamic>{};

      if (mirror) {
        profileMap['bundles'] = importedBundles;
      } else {
        final existingBundles = profileMap['bundles'] is List
            ? List<String>.from(
                (profileMap['bundles'] as List).whereType<String>(),
              )
            : <String>[];
        for (final bundle in importedBundles) {
          if (!existingBundles.contains(bundle)) {
            existingBundles.add(bundle);
          }
        }
        profileMap['bundles'] = existingBundles;
      }
      dshMap['profile'] = profileMap;
      existingPkg['dsh'] = dshMap;
    }

    pkgFile.writeAsStringSync(
      '${const JsonEncoder.withIndent('  ').convert(existingPkg)}\n',
    );

    final compat = decoded['compatibility'];
    if (compat is Map<String, dynamic>) {
      File(_joinPath(targetProfileDir.path, 'compatibility.json'))
          .writeAsStringSync(
        '${const JsonEncoder.withIndent('  ').convert(compat)}\n',
      );
    }

    final cordisPatch = decoded['cordisPatch'];
    if (cordisPatch is String && cordisPatch.trim().isNotEmpty) {
      File(_joinPath(targetProfileDir.path, 'cordis.patch.yml'))
          .writeAsStringSync(redactCordisPatchYaml(cordisPatch));
    }

    final marketState = decoded['marketState'];
    if (marketState is Map<String, dynamic>) {
      File(_joinPath(targetProfileDir.path, 'market-state.json'))
          .writeAsStringSync(
        '${const JsonEncoder.withIndent('  ').convert(marketState)}\n',
      );
    }

    return preImportSnapshot;
  }

  Map<String, String> _parseImportedPlugins(Object? rawPlugins) {
    final result = <String, String>{};
    if (rawPlugins is Map) {
      for (final entry in rawPlugins.entries) {
        final name = entry.key.toString().trim();
        final spec = entry.value.toString().trim();
        if (name.isEmpty || spec.isEmpty) {
          throw const ProfileSnapshotException(
            'Plugin entry name and version spec must be non-empty.',
          );
        }
        result[name] = spec;
      }
      return result;
    }
    if (rawPlugins is List) {
      for (final item in rawPlugins) {
        if (item is! Map) {
          throw const ProfileSnapshotException(
            'Plugin list entries must be JSON objects.',
          );
        }
        final name = (item['name'] as String?)?.trim() ?? '';
        final spec = (item['spec'] as String?)?.trim() ?? '';
        if (name.isEmpty || spec.isEmpty) {
          throw const ProfileSnapshotException(
            'Plugin entry name and spec must be non-empty.',
          );
        }
        result[name] = spec;
      }
      return result;
    }
    throw const ProfileSnapshotException(
      'Manifest must include a valid "plugins" map or list.',
    );
  }

  Map<String, String> _readAndSanitizeLiveProfileFiles() {
    final result = <String, String>{};
    for (final fileName in profileFileNames) {
      var file = File(_joinPath(profileDirPath, fileName));
      if (!file.existsSync() && fileName == 'market-state.json') {
        final rootFallback = File(_joinPath(userHomeDir, fileName));
        if (rootFallback.existsSync()) {
          file = rootFallback;
        }
      }
      if (!file.existsSync()) {
        continue;
      }
      var content = file.readAsStringSync();
      if (fileName == 'cordis.patch.yml') {
        content = redactCordisPatchYaml(content);
      }
      result[fileName] = content;
    }
    return result;
  }

  List<Map<String, dynamic>> _extractNormalizedPlugins(String? packageJsonText) {
    final decoded = _tryDecodeJson(packageJsonText);
    if (decoded == null) {
      return const <Map<String, dynamic>>[];
    }
    final deps = decoded['dependencies'];
    if (deps is! Map) {
      return const <Map<String, dynamic>>[];
    }
    final names = deps.keys.map((k) => k.toString()).toList()..sort();
    return names.map((name) {
      final rawSpec = deps[name]?.toString() ?? '';
      final normalized = normalizePluginSpec(name, rawSpec);
      return <String, dynamic>{
        'name': name,
        'spec': normalized,
        'builtin': normalized.startsWith('builtin:'),
      };
    }).toList(growable: false);
  }

  List<String> _extractBundles(String? packageJsonText) {
    final decoded = _tryDecodeJson(packageJsonText);
    if (decoded == null) {
      return const <String>[];
    }
    final dsh = decoded['dsh'];
    if (dsh is! Map) {
      return const <String>[];
    }
    final profile = dsh['profile'];
    if (profile is! Map) {
      return const <String>[];
    }
    final bundles = profile['bundles'];
    if (bundles is! List) {
      return const <String>[];
    }
    return bundles.whereType<String>().toList(growable: false);
  }

  String _computeFingerprint(Map<String, String> files) {
    final keys = files.keys.toList()..sort();
    final buffer = StringBuffer();
    for (final key in keys) {
      buffer.write(key);
      buffer.write('\x00');
      buffer.write(files[key]);
      buffer.write('\x00');
    }
    return _Sha256.digestHex(utf8.encode(buffer.toString()));
  }

  String _allocateSnapshotId(DateTime timestamp, String trigger) {
    final y = timestamp.year.toString().padLeft(4, '0');
    final m = timestamp.month.toString().padLeft(2, '0');
    final d = timestamp.day.toString().padLeft(2, '0');
    final hh = timestamp.hour.toString().padLeft(2, '0');
    final mm = timestamp.minute.toString().padLeft(2, '0');
    final ss = timestamp.second.toString().padLeft(2, '0');
    final ms = timestamp.millisecond.toString().padLeft(3, '0');
    var candidate = '$y$m${d}T$hh$mm$ss${ms}Z-$trigger';
    while (Directory(_joinPath(snapshotsDirPath, candidate)).existsSync()) {
      _idSequence += 1;
      candidate = '$y$m${d}T$hh$mm$ss${ms}Z-$trigger-$_idSequence';
    }
    return candidate;
  }

  String _sanitizeTrigger(String trigger) {
    final cleaned = trigger
        .trim()
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9_-]+'), '-');
    return cleaned.isEmpty ? 'auto' : cleaned;
  }

  void _validateSnapshotId(String snapshotId) {
    if (snapshotId.trim().isEmpty ||
        snapshotId.contains('/') ||
        snapshotId.contains(r'\') ||
        snapshotId.contains('..') ||
        snapshotId.contains('\x00')) {
      throw ProfileSnapshotException('Invalid snapshot ID "$snapshotId".');
    }
  }

  List<ProfileSnapshotSummary> _pruneRollingSnapshots(
    List<ProfileSnapshotSummary> snapshots, {
    required String? lkgSnapshotId,
  }) {
    final sorted = List<ProfileSnapshotSummary>.from(snapshots)
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));

    final kept = <ProfileSnapshotSummary>[];
    var autoCount = 0;

    for (final item in sorted) {
      final isProtected =
          item.trigger == 'manual' ||
          (lkgSnapshotId != null && item.snapshotId == lkgSnapshotId);
      if (isProtected) {
        kept.add(item);
        continue;
      }
      if (autoCount < maxAutoSnapshots) {
        autoCount += 1;
        kept.add(item);
      } else {
        final obsoleteDir = Directory(
          _joinPath(snapshotsDirPath, item.snapshotId),
        );
        if (obsoleteDir.existsSync()) {
          obsoleteDir.deleteSync(recursive: true);
        }
      }
    }
    return kept;
  }

  ProfileSnapshotSummary? _findSnapshot(
    List<ProfileSnapshotSummary> snapshots,
    String? snapshotId,
  ) {
    if (snapshotId == null || snapshotId.isEmpty) {
      return null;
    }
    for (final item in snapshots) {
      if (item.snapshotId == snapshotId) {
        return item;
      }
    }
    return null;
  }

  _SnapshotIndexData _readIndex() {
    final file = File(indexFilePath);
    if (!file.existsSync()) {
      return const _SnapshotIndexData(
        lkgSnapshotId: null,
        snapshots: <ProfileSnapshotSummary>[],
      );
    }
    final decoded = _tryDecodeJson(file.readAsStringSync());
    if (decoded == null) {
      return const _SnapshotIndexData(
        lkgSnapshotId: null,
        snapshots: <ProfileSnapshotSummary>[],
      );
    }
    final lkgId = (decoded['lkgSnapshotId'] as String?)?.trim();
    final rawList = decoded['snapshots'];
    final snapshots = <ProfileSnapshotSummary>[];
    if (rawList is List) {
      for (final item in rawList) {
        final summary = ProfileSnapshotSummary.tryFromJson(item);
        if (summary != null) {
          snapshots.add(summary);
        }
      }
    }
    snapshots.sort((a, b) => b.createdAt.compareTo(a.createdAt));
    return _SnapshotIndexData(
      lkgSnapshotId: lkgId?.isEmpty ?? true ? null : lkgId,
      snapshots: snapshots,
    );
  }

  void _writeIndex(_SnapshotIndexData index) {
    final dir = Directory(snapshotsDirPath);
    if (!dir.existsSync()) {
      dir.createSync(recursive: true);
    }
    final payload = <String, dynamic>{
      'schema': schemaName,
      'version': schemaVersion,
      'lkgSnapshotId': index.lkgSnapshotId,
      'snapshots': index.snapshots
          .map(
            (s) => s
                .copyWith(
                  isLkg:
                      index.lkgSnapshotId != null &&
                      s.snapshotId == index.lkgSnapshotId,
                )
                .toJson(),
          )
          .toList(growable: false),
    };
    File(indexFilePath).writeAsStringSync(
      '${const JsonEncoder.withIndent('  ').convert(payload)}\n',
    );
  }

  static Map<String, dynamic>? _tryDecodeJson(String? text) {
    if (text == null || text.trim().isEmpty) {
      return null;
    }
    try {
      final decoded = jsonDecode(text);
      return decoded is Map<String, dynamic> ? decoded : null;
    } on FormatException {
      return null;
    }
  }

  static String _joinPath(String base, String child, [String? third]) {
    final sep = Platform.pathSeparator;
    final parts = <String>[base, child, ?third];
    var result = parts.first;
    for (var i = 1; i < parts.length; i++) {
      final segment = parts[i];
      if (result.endsWith(sep) || result.endsWith('/')) {
        result = '$result$segment';
      } else {
        result = '$result$sep$segment';
      }
    }
    return result;
  }
}

class _SnapshotIndexData {
  const _SnapshotIndexData({
    required this.lkgSnapshotId,
    required this.snapshots,
  });

  final String? lkgSnapshotId;
  final List<ProfileSnapshotSummary> snapshots;
}

/// Pure-Dart FIPS 180-4 SHA-256 helper (avoids adding external dependencies).
class _Sha256 {
  static const List<int> _k = <int>[
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  static String digestHex(List<int> data) {
    final bitLen = data.length * 8;
    final padded = BytesBuilder(copy: false)
      ..add(data)
      ..addByte(0x80);
    while ((padded.length % 64) != 56) {
      padded.addByte(0);
    }
    final lenBytes = ByteData(8)..setUint64(0, bitLen, Endian.big);
    padded.add(lenBytes.buffer.asUint8List());
    final bytes = padded.toBytes();
    final view = ByteData.sublistView(bytes);

    final h = <int>[
      0x6a09e667,
      0xbb67ae85,
      0x3c6ef372,
      0xa54ff53a,
      0x510e527f,
      0x9b05688c,
      0x1f83d9ab,
      0x5be0cd19,
    ];
    final w = List<int>.filled(64, 0);

    for (var offset = 0; offset < bytes.length; offset += 64) {
      for (var i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, Endian.big);
      }
      for (var i = 16; i < 64; i++) {
        final s0 = _rotr(w[i - 15], 7) ^ _rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
        final s1 = _rotr(w[i - 2], 17) ^ _rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) & 0xffffffff;
      }

      var a = h[0];
      var b = h[1];
      var c = h[2];
      var d = h[3];
      var e = h[4];
      var f = h[5];
      var g = h[6];
      var hh = h[7];

      for (var i = 0; i < 64; i++) {
        final s1 = _rotr(e, 6) ^ _rotr(e, 11) ^ _rotr(e, 25);
        final ch = (e & f) ^ ((~e & 0xffffffff) & g);
        final temp1 = (hh + s1 + ch + _k[i] + w[i]) & 0xffffffff;
        final s0 = _rotr(a, 2) ^ _rotr(a, 13) ^ _rotr(a, 22);
        final maj = (a & b) ^ (a & c) ^ (b & c);
        final temp2 = (s0 + maj) & 0xffffffff;

        hh = g;
        g = f;
        f = e;
        e = (d + temp1) & 0xffffffff;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) & 0xffffffff;
      }

      h[0] = (h[0] + a) & 0xffffffff;
      h[1] = (h[1] + b) & 0xffffffff;
      h[2] = (h[2] + c) & 0xffffffff;
      h[3] = (h[3] + d) & 0xffffffff;
      h[4] = (h[4] + e) & 0xffffffff;
      h[5] = (h[5] + f) & 0xffffffff;
      h[6] = (h[6] + g) & 0xffffffff;
      h[7] = (h[7] + hh) & 0xffffffff;
    }

    final out = StringBuffer();
    for (final word in h) {
      out.write(word.toRadixString(16).padLeft(8, '0'));
    }
    return out.toString();
  }

  static int _rotr(int x, int n) =>
      ((x >> n) | ((x << (32 - n)) & 0xffffffff)) & 0xffffffff;
}

/// Minimal pure-Dart ZIP archive encoder using raw deflate (`dart:io` ZLibCodec).
class _ZipArchiveWriter {
  static Uint8List encode(Map<String, Uint8List> files) {
    final output = BytesBuilder();
    final centralDirectory = BytesBuilder();
    final codec = ZLibCodec(raw: true);
    var entryCount = 0;

    for (final entry in files.entries) {
      final nameBytes = utf8.encode(entry.key);
      final rawBytes = entry.value;
      final compressedBytes = Uint8List.fromList(codec.encode(rawBytes));
      final useDeflate = compressedBytes.length < rawBytes.length;
      final payload = useDeflate ? compressedBytes : rawBytes;
      final method = useDeflate ? 8 : 0;
      final crc = _crc32(rawBytes);
      final localHeaderOffset = output.length;

      final localHeader = ByteData(30);
      localHeader.setUint32(0, 0x04034b50, Endian.little);
      localHeader.setUint16(4, 20, Endian.little);
      localHeader.setUint16(6, 0x0800, Endian.little); // UTF-8 filename flag
      localHeader.setUint16(8, method, Endian.little);
      localHeader.setUint16(10, 0, Endian.little);
      localHeader.setUint16(12, 0, Endian.little);
      localHeader.setUint32(14, crc, Endian.little);
      localHeader.setUint32(18, payload.length, Endian.little);
      localHeader.setUint32(22, rawBytes.length, Endian.little);
      localHeader.setUint16(26, nameBytes.length, Endian.little);
      localHeader.setUint16(28, 0, Endian.little);

      output.add(localHeader.buffer.asUint8List());
      output.add(nameBytes);
      output.add(payload);

      final centralHeader = ByteData(46);
      centralHeader.setUint32(0, 0x02014b50, Endian.little);
      centralHeader.setUint16(4, 20, Endian.little);
      centralHeader.setUint16(6, 20, Endian.little);
      centralHeader.setUint16(8, 0x0800, Endian.little);
      centralHeader.setUint16(10, method, Endian.little);
      centralHeader.setUint16(12, 0, Endian.little);
      centralHeader.setUint16(14, 0, Endian.little);
      centralHeader.setUint32(16, crc, Endian.little);
      centralHeader.setUint32(20, payload.length, Endian.little);
      centralHeader.setUint32(24, rawBytes.length, Endian.little);
      centralHeader.setUint16(28, nameBytes.length, Endian.little);
      centralHeader.setUint16(30, 0, Endian.little);
      centralHeader.setUint16(32, 0, Endian.little);
      centralHeader.setUint16(34, 0, Endian.little);
      centralHeader.setUint16(36, 0, Endian.little);
      centralHeader.setUint32(38, 0, Endian.little);
      centralHeader.setUint32(42, localHeaderOffset, Endian.little);

      centralDirectory.add(centralHeader.buffer.asUint8List());
      centralDirectory.add(nameBytes);
      entryCount += 1;
    }

    final centralOffset = output.length;
    final centralBytes = centralDirectory.toBytes();
    output.add(centralBytes);

    final eocd = ByteData(22);
    eocd.setUint32(0, 0x06054b50, Endian.little);
    eocd.setUint16(4, 0, Endian.little);
    eocd.setUint16(6, 0, Endian.little);
    eocd.setUint16(8, entryCount, Endian.little);
    eocd.setUint16(10, entryCount, Endian.little);
    eocd.setUint32(12, centralBytes.length, Endian.little);
    eocd.setUint32(16, centralOffset, Endian.little);
    eocd.setUint16(20, 0, Endian.little);
    output.add(eocd.buffer.asUint8List());

    return output.toBytes();
  }

  static int _crc32(Uint8List bytes) {
    var crc = 0xffffffff;
    for (final byte in bytes) {
      crc ^= byte;
      for (var i = 0; i < 8; i++) {
        final mask = -(crc & 1);
        crc = (crc >> 1) ^ (0xedb88320 & mask);
      }
    }
    return (~crc) & 0xffffffff;
  }
}
