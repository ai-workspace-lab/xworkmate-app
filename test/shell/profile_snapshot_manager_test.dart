import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:xworkmate/shell/profile_snapshot_manager.dart';

String _join(String a, String b, [String? c, String? d]) {
  var result = '$a${Platform.pathSeparator}$b';
  if (c != null) result = '$result${Platform.pathSeparator}$c';
  if (d != null) result = '$result${Platform.pathSeparator}$d';
  return result;
}

void main() {
  group('ProfileSnapshotManager', () {
    late Directory tempRoot;
    late Directory homeDir;
    late Directory profileDir;
    late DateTime currentTime;
    late ProfileSnapshotManager manager;

    setUp(() {
      tempRoot = Directory.systemTemp.createTempSync('xworkmate_snapshot_test_');
      homeDir = Directory(_join(tempRoot.path, 'dsh-home'))
        ..createSync(recursive: true);
      profileDir = Directory(_join(homeDir.path, 'profiles', 'xworkmate-distro'))
        ..createSync(recursive: true);
      currentTime = DateTime.utc(2026, 12, 11, 3, 0, 0);
      manager = ProfileSnapshotManager(
        userHomeDir: homeDir.path,
        clock: () {
          currentTime = currentTime.add(const Duration(seconds: 1));
          return currentTime;
        },
      );
    });

    tearDown(() {
      if (tempRoot.existsSync()) {
        tempRoot.deleteSync(recursive: true);
      }
    });

    void seedProfileFiles({
      String extraPlugin = 'dshmarket',
      String extraSpec = '1.85.1',
      String patchYaml = '''
- id: better-sidebar
  config:
    agentOpenTools: true
''',
    }) {
      File(_join(profileDir.path, 'package.json')).writeAsStringSync(
        jsonEncode(<String, dynamic>{
          'name': 'xworkmate-distro-profile',
          'private': true,
          'dependencies': <String, dynamic>{
            '@ai-workspace-lab/xworkmate-ui':
                'link:/Users/alice/dsh-runtime/profile/node_modules/@ai-workspace-lab/xworkmate-ui',
            extraPlugin: extraSpec,
          },
          'dsh': <String, dynamic>{
            'profile': <String, dynamic>{
              'bundles': <String>[
                '@ai-workspace-lab/xworkmate-ui',
                extraPlugin,
              ],
            },
          },
        }),
      );
      File(_join(profileDir.path, 'pnpm-lock.yaml'))
          .writeAsStringSync("lockfileVersion: '9.0'\n");
      File(_join(profileDir.path, 'pnpm-workspace.yaml'))
          .writeAsStringSync("packages:\n  - 'packages/*'\n");
      File(_join(profileDir.path, 'compatibility.json'))
          .writeAsStringSync('{"dshmarket@1.85.1":["0.2.2-rc.5"]}\n');
      File(_join(profileDir.path, 'cordis.patch.yml'))
          .writeAsStringSync(patchYaml);
      File(_join(profileDir.path, 'market-state.json'))
          .writeAsStringSync('{"installed":["$extraPlugin"]}\n');

      // Forbidden secret artifacts that must never be copied into snapshots.
      File(_join(profileDir.path, '.credentials.yaml'))
          .writeAsStringSync('token: super-secret-credential\n');
      final sessionsDir = Directory(_join(homeDir.path, 'sessions'))
        ..createSync(recursive: true);
      File(_join(sessionsDir.path, 'chat-1.json'))
          .writeAsStringSync('{"secret":"session"}');
      File(_join(homeDir.path, 'cookies.sqlite'))
          .writeAsStringSync('cookie-jar');
    }

    test('createSnapshot stores v1 files, normalizes link: specs, redacts secrets, and skips credentials', () async {
      seedProfileFiles(
        patchYaml: '''
- id: custom-provider
  config:
    apiKey: sk-proj-abc12345
    token: ghp_1234567890abcdef
    secret: my-top-secret
    password: hunter2password
    authorization: Bearer verySecretJwtToken
    cookie: sid=xyz
    privateKey: |
      -----BEGIN PRIVATE KEY-----
      SECRETKEYBODY
    geminiKey: AIzaSyDummyKeyValue12345
    slackToken: xoxb-123456-abcdef
    enabled: true
''',
      );

      final summary = await manager.createSnapshot(
        trigger: 'manual',
        label: 'Baseline',
      );

      final snapDir = Directory(
        _join(homeDir.path, 'snapshots', summary.snapshotId),
      );
      expect(snapDir.existsSync(), isTrue);
      expect(
        File(_join(snapDir.path, '.credentials.yaml')).existsSync(),
        isFalse,
      );
      expect(Directory(_join(snapDir.path, 'sessions')).existsSync(), isFalse);
      expect(File(_join(snapDir.path, 'cookies.sqlite')).existsSync(), isFalse);

      final manifest = jsonDecode(
        File(_join(snapDir.path, 'manifest.json')).readAsStringSync(),
      ) as Map<String, dynamic>;
      expect(manifest['schema'], 'XWorkmateProfileSnapshot');
      expect(manifest['version'], 1);
      final plugins = manifest['plugins'] as List<dynamic>;
      final uiPlugin = plugins
          .cast<Map<String, dynamic>>()
          .firstWhere((p) => p['name'] == '@ai-workspace-lab/xworkmate-ui');
      expect(uiPlugin['spec'], 'builtin:@ai-workspace-lab/xworkmate-ui');
      expect(uiPlugin['spec'].toString(), isNot(contains('/Users/alice')));

      final redactedPatch = File(_join(snapDir.path, 'cordis.patch.yml'))
          .readAsStringSync();
      for (final leaked in const <String>[
        'sk-proj-abc12345',
        'ghp_1234567890abcdef',
        'my-top-secret',
        'hunter2password',
        'verySecretJwtToken',
        'sid=xyz',
        'SECRETKEYBODY',
        'AIzaSyDummyKeyValue12345',
        'xoxb-123456-abcdef',
      ]) {
        expect(redactedPatch, isNot(contains(leaked)));
      }
      expect(redactedPatch, contains('enabled: true'));
      expect(redactedPatch, contains('[REDACTED]'));
    });

    test('captureLkgIfChanged deduplicates unchanged states and updates LKG on change', () async {
      seedProfileFiles();

      final first = await manager.captureLkgIfChanged();
      expect(first, isNotNull);
      expect(first!.isLkg, isTrue);

      final second = await manager.captureLkgIfChanged();
      expect(second, isNull);

      seedProfileFiles(extraPlugin: 'dsh-deja', extraSpec: '0.25.2');
      final third = await manager.captureLkgIfChanged();
      expect(third, isNotNull);
      expect(third!.snapshotId, isNot(equals(first.snapshotId)));

      final currentLkg = await manager.getLkgSnapshot();
      expect(currentLkg?.snapshotId, third.snapshotId);
    });

    test('rollbackToSnapshot captures pre-rollback safety snapshot and restores profile cleanly', () async {
      seedProfileFiles(extraPlugin: 'dshmarket', extraSpec: '1.85.1');
      final good = await manager.captureLkgIfChanged();
      expect(good, isNotNull);

      // Simulate broken plugin upgrade that also leaves a stray market-state file.
      seedProfileFiles(
        extraPlugin: 'broken-plugin',
        extraSpec: '9.9.9',
        patchYaml: '- id: broken\n  disabled: false\n',
      );
      final brokenLock = File(_join(profileDir.path, 'pnpm-lock.yaml'))
        ..writeAsStringSync('corrupted');

      final restored = await manager.rollbackToSnapshot(good!.snapshotId);
      expect(restored.snapshotId, good.snapshotId);
      expect(
        File(_join(profileDir.path, 'package.json')).readAsStringSync(),
        contains('dshmarket'),
      );
      expect(
        File(_join(profileDir.path, 'package.json')).readAsStringSync(),
        isNot(contains('broken-plugin')),
      );
      expect(brokenLock.readAsStringSync(), contains("lockfileVersion: '9.0'"));

      final list = await manager.listSnapshots();
      expect(list.any((s) => s.trigger == 'pre-rollback'), isTrue);
    });

    test('rolling retention keeps last 10 automatic snapshots and never prunes manual or active lkg', () async {
      seedProfileFiles();
      final lkg = await manager.captureLkgIfChanged();
      expect(lkg, isNotNull);

      final manual = await manager.createSnapshot(
        trigger: 'manual',
        label: 'Pinned manual',
      );

      for (var i = 0; i < 14; i++) {
        await manager.createSnapshot(trigger: 'auto', label: 'auto-$i');
      }

      final remaining = await manager.listSnapshots();
      final autoRemaining = remaining
          .where((s) => s.trigger != 'manual' && s.snapshotId != lkg!.snapshotId)
          .toList();
      expect(autoRemaining, hasLength(10));
      expect(remaining.any((s) => s.snapshotId == manual.snapshotId), isTrue);
      expect(remaining.any((s) => s.snapshotId == lkg!.snapshotId), isTrue);
    });

    test('exportDiagnosticsBundle writes valid redacted archive without credentials or sessions', () async {
      seedProfileFiles(
        patchYaml: '- id: provider\n  config:\n    apiKey: sk-live-secret-999\n',
      );
      await manager.captureLkgIfChanged();

      final zipPath = _join(tempRoot.path, 'exports', 'diagnostics.zip');
      await manager.exportDiagnosticsBundle(
        logs: <String>[
          'DSH_AUTH_TOKEN=super-secret-launch-token',
          'Authorization: Bearer jwt-secret-123',
          'Using ghp_1234567890abcdef token',
        ],
        destinationPath: zipPath,
      );

      final zipFile = File(zipPath);
      expect(zipFile.existsSync(), isTrue);
      final bytes = zipFile.readAsBytesSync();
      // ZIP local file header magic PK\x03\x04
      expect(bytes.sublist(0, 4), <int>[0x50, 0x4b, 0x03, 0x04]);

      final pyResult = Process.runSync('python3', <String>[
        '-c',
        '''
import zipfile, sys
with zipfile.ZipFile(sys.argv[1]) as zf:
    assert zf.testzip() is None
    names = zf.namelist()
    assert "runtime-logs.txt" in names
    assert "profile/cordis.patch.yml" in names
    assert not any(".credentials.yaml" in n or "sessions" in n or "cookies" in n for n in names)
    logs = zf.read("runtime-logs.txt").decode()
    patch = zf.read("profile/cordis.patch.yml").decode()
    for s in ["super-secret-launch-token", "jwt-secret-123", "ghp_1234567890abcdef", "sk-live-secret-999"]:
        assert s not in logs and s not in patch, f"Leaked {s}"
''',
        zipPath,
      ]);
      expect(pyResult.exitCode, 0, reason: '${pyResult.stdout}\n${pyResult.stderr}');
    });

    test('exportPluginsManifestJson and importPluginsManifestJson validate schema, block secrets, and create pre-import snapshot', () async {
      seedProfileFiles();
      final exportedJson = await manager.exportPluginsManifestJson();
      final exportedMap = jsonDecode(exportedJson) as Map<String, dynamic>;
      expect(exportedMap['schema'], 'XWorkmatePluginsManifest');
      expect(exportedMap['version'], 1);
      final exportedPlugins = exportedMap['plugins'] as Map<String, dynamic>;
      expect(
        exportedPlugins['@ai-workspace-lab/xworkmate-ui'],
        'builtin:@ai-workspace-lab/xworkmate-ui',
      );
      expect(exportedPlugins['dshmarket'], '1.85.1');

      // Secret rejection gate
      final secretManifest = jsonEncode(<String, dynamic>{
        'schema': 'XWorkmatePluginsManifest',
        'version': 1,
        'plugins': <String, dynamic>{
          'evil-plugin': '1.0.0',
          'apiKey': 'sk-secret-key-1234',
        },
      });
      await expectLater(
        () => manager.importPluginsManifestJson(secretManifest),
        throwsA(isA<ProfileSnapshotException>()),
      );

      final secretValueManifest = jsonEncode(<String, dynamic>{
        'schema': 'XWorkmatePluginsManifest',
        'version': 1,
        'plugins': <String, dynamic>{'valid-name': '1.0.0'},
        'cordisPatch': 'config:\n  key: AIzaSySecretKey12345\n',
      });
      await expectLater(
        () => manager.importPluginsManifestJson(secretValueManifest),
        throwsA(isA<ProfileSnapshotException>()),
      );

      // Valid merge import
      final mergeManifest = jsonEncode(<String, dynamic>{
        'schema': 'XWorkmatePluginsManifest',
        'version': 1,
        'plugins': <String, dynamic>{
          'new-plugin': '2.0.0',
        },
      });
      final preImport = await manager.importPluginsManifestJson(mergeManifest);
      expect(preImport.trigger, 'pre-import');

      final updatedPkg = jsonDecode(
        File(_join(profileDir.path, 'package.json')).readAsStringSync(),
      ) as Map<String, dynamic>;
      final deps = updatedPkg['dependencies'] as Map<String, dynamic>;
      expect(deps['dshmarket'], '1.85.1');
      expect(deps['new-plugin'], '2.0.0');

      // Mirror mode removes non-listed plugins while preserving builtin path binding
      final mirrorManifest = jsonEncode(<String, dynamic>{
        'schema': 'XWorkmatePluginsManifest',
        'version': 1,
        'plugins': <String, dynamic>{
          '@ai-workspace-lab/xworkmate-ui':
              'builtin:@ai-workspace-lab/xworkmate-ui',
          'mirrored-only': '3.1.0',
        },
      });
      await manager.importPluginsManifestJson(mirrorManifest, mirror: true);
      final mirroredPkg = jsonDecode(
        File(_join(profileDir.path, 'package.json')).readAsStringSync(),
      ) as Map<String, dynamic>;
      final mirroredDeps = mirroredPkg['dependencies'] as Map<String, dynamic>;
      expect(mirroredDeps.containsKey('dshmarket'), isFalse);
      expect(mirroredDeps.containsKey('new-plugin'), isFalse);
      expect(mirroredDeps['mirrored-only'], '3.1.0');
      expect(
        mirroredDeps['@ai-workspace-lab/xworkmate-ui'],
        startsWith('link:'),
      );
    });
  });
}
