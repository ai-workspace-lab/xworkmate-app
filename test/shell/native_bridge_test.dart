import 'dart:convert';
import 'dart:ui' show Rect;

import 'package:flutter_test/flutter_test.dart';
import 'package:xworkmate/shell/embedded_web_pane.dart';
import 'package:xworkmate/shell/native_bridge.dart';

class FakeSecureStore implements ShellSecureStore {
  final Map<String, String> values = <String, String>{};

  @override
  Future<void> delete(String key) async {
    values.remove(key);
  }

  @override
  Future<String?> read(String key) async => values[key];

  @override
  Future<void> write(String key, String value) async {
    values[key] = value;
  }
}

void main() {
  group('NativeBridgeDispatcher', () {
    late FakeSecureStore secureStore;
    late List<Uri> launchedUrls;
    late List<String> revealedPaths;
    late NativeBridgeDispatcher dispatcher;

    setUp(() {
      secureStore = FakeSecureStore();
      launchedUrls = <Uri>[];
      revealedPaths = <String>[];
      dispatcher = NativeBridgeDispatcher(
        secureStore: secureStore,
        pickDirectory: ({initialDirectory}) async =>
            initialDirectory ?? '/Users/demo/Workspace',
        launchExternalUrl: (uri) async {
          launchedUrls.add(uri);
          return true;
        },
        platformInfoProvider: () async => const ShellPlatformInfo(
          platform: 'macos',
          appVersion: '1.2.0+1',
          isDesktop: true,
          topClearancePx: 0,
          leadingClearancePx: 0,
        ),
        revealFile: (path) async => revealedPaths.add(path),
        operatingSystem: 'macos',
        allowedOrigin: Uri.parse('http://127.0.0.1:49152'),
      );
    });

    test('rejects unknown/non-allowlisted methods and origin mismatches', () async {
      final unknownRes = await dispatcher.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 1,
          'method': 'execArbitraryShell',
          'params': <String, dynamic>{'cmd': 'whoami'},
        }),
        sourceOrigin: Uri.parse('http://127.0.0.1:49152'),
      );
      expect(unknownRes.ok, isFalse);
      expect(unknownRes.error?.code, 'method_not_allowed');

      final crossOriginRes = await dispatcher.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 2,
          'method': 'getPlatformInfo',
        }),
        sourceOrigin: Uri.parse('https://evil.example.com'),
      );
      expect(crossOriginRes.ok, isFalse);
      expect(crossOriginRes.error?.code, 'origin_not_allowed');
    });

    test('openExternalUrl allows https:// and rejects non-https or embedded credentials', () async {
      final invalidUrls = <String>[
        'file:///etc/passwd',
        'javascript:alert(1)',
        'http://accounts.svc.plus/login',
        'https://user:pass@accounts.svc.plus/login',
        'https://user@accounts.svc.plus/login',
        'data:text/html,<script>alert(1)</script>',
        '',
        'https://accounts.svc.plus/path with space',
      ];

      for (final rawUrl in invalidUrls) {
        final res = await dispatcher.dispatch(
          jsonEncode(<String, dynamic>{
            'id': 'bad-$rawUrl',
            'method': 'openExternalUrl',
            'params': <String, dynamic>{'url': rawUrl},
          }),
        );
        expect(res.ok, isFalse, reason: 'Expected rejection for $rawUrl');
      }
      expect(launchedUrls, isEmpty);

      final validRes = await dispatcher.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 'good',
          'method': 'openExternalUrl',
          'params': <String, dynamic>{
            'url': 'https://accounts.svc.plus/oauth/authorize?client_id=dsh',
          },
        }),
      );
      expect(validRes.ok, isTrue);
      expect(validRes.result, <String, dynamic>{'launched': true});
      expect(
        launchedUrls.single,
        Uri.parse('https://accounts.svc.plus/oauth/authorize?client_id=dsh'),
      );
    });

    test('secureStore methods enforce xworkmate.dsh. prefix and support CRUD', () async {
      for (final badKey in const <String>[
        '',
        'token',
        'xworkmate.other.token',
        'xworkmate.dsh.',
        'xworkmate.dsh.bad key',
      ]) {
        final res = await dispatcher.dispatch(
          jsonEncode(<String, dynamic>{
            'id': 'set-$badKey',
            'method': 'secureStoreSet',
            'params': <String, dynamic>{'key': badKey, 'value': 'v'},
          }),
        );
        expect(res.ok, isFalse, reason: 'Expected rejection for key "$badKey"');
        expect(res.error?.code, 'invalid_key');
      }

      final setRes = await dispatcher.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 10,
          'method': 'secureStoreSet',
          'params': <String, dynamic>{
            'key': 'xworkmate.dsh.session_token',
            'value': 'jwt-abc',
          },
        }),
      );
      expect(setRes.ok, isTrue);
      expect(secureStore.values['xworkmate.dsh.session_token'], 'jwt-abc');

      final getRes = await dispatcher.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 11,
          'method': 'secureStoreGet',
          'params': <String, dynamic>{'key': 'xworkmate.dsh.session_token'},
        }),
      );
      expect(getRes.ok, isTrue);
      expect(getRes.result, <String, dynamic>{'value': 'jwt-abc'});

      final delRes = await dispatcher.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 12,
          'method': 'secureStoreDelete',
          'params': <String, dynamic>{'key': 'xworkmate.dsh.session_token'},
        }),
      );
      expect(delRes.ok, isTrue);
      expect(secureStore.values.containsKey('xworkmate.dsh.session_token'), isFalse);
    });

    test('pickDirectory, getPlatformInfo, and revealInFinder behave as expected', () async {
      final pickRes = await dispatcher.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 20,
          'method': 'pickDirectory',
          'params': <String, dynamic>{'initialDirectory': '/Users/demo/Code'},
        }),
      );
      expect(pickRes.ok, isTrue);
      expect(pickRes.result, <String, dynamic>{'path': '/Users/demo/Code'});

      final infoRes = await dispatcher.dispatch(
        jsonEncode(<String, dynamic>{'id': 21, 'method': 'getPlatformInfo'}),
      );
      expect(infoRes.ok, isTrue);
      expect(infoRes.result, <String, dynamic>{
        'platform': 'macos',
        'appVersion': '1.2.0+1',
        'isDesktop': true,
        'topClearancePx': 0.0,
        'leadingClearancePx': 0.0,
      });

      final revealRes = await dispatcher.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 22,
          'method': 'revealInFinder',
          'params': <String, dynamic>{'path': '/Users/demo/output.md'},
        }),
      );
      expect(revealRes.ok, isTrue);
      expect(revealedPaths, <String>['/Users/demo/output.md']);

      // Mobile rejects revealInFinder
      final mobileDispatcher = NativeBridgeDispatcher(
        secureStore: secureStore,
        operatingSystem: 'ios',
      );
      final mobileReveal = await mobileDispatcher.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 23,
          'method': 'revealInFinder',
          'params': <String, dynamic>{'path': '/tmp/file.txt'},
        }),
      );
      expect(mobileReveal.ok, isFalse);
      expect(mobileReveal.error?.code, 'unsupported_platform');
    });

    test('reportUiReady, enterSafeMode, and triggerRollbackLkg invoke callbacks and appear in bootstrap JS', () async {
      var uiReadyCount = 0;
      var safeModeCount = 0;
      var rollbackLkgCount = 0;

      final recoveryBridge = NativeBridgeDispatcher(
        secureStore: secureStore,
        onUiReady: () => uiReadyCount++,
        onEnterSafeMode: () => safeModeCount++,
        onTriggerRollbackLkg: () => rollbackLkgCount++,
        operatingSystem: 'macos',
      );

      final uiReadyRes = await recoveryBridge.dispatch(
        jsonEncode(<String, dynamic>{'id': 30, 'method': 'reportUiReady'}),
      );
      expect(uiReadyRes.ok, isTrue);
      expect(uiReadyRes.result, <String, dynamic>{'acknowledged': true});
      expect(uiReadyCount, 1);

      final safeModeRes = await recoveryBridge.dispatch(
        jsonEncode(<String, dynamic>{'id': 31, 'method': 'enterSafeMode'}),
      );
      expect(safeModeRes.ok, isTrue);
      expect(safeModeRes.result, <String, dynamic>{'triggered': true});
      expect(safeModeCount, 1);

      final rollbackRes = await recoveryBridge.dispatch(
        jsonEncode(<String, dynamic>{'id': 32, 'method': 'triggerRollbackLkg'}),
      );
      expect(rollbackRes.ok, isTrue);
      expect(rollbackRes.result, <String, dynamic>{'triggered': true});
      expect(rollbackLkgCount, 1);

      for (final fnName in const <String>[
        'reportUiReady',
        'saveExportFile',
        'pickImportFile',
        'enterSafeMode',
        'triggerRollbackLkg',
      ]) {
        expect(NativeBridgeDispatcher.bootstrapJavaScript, contains(fnName));
      }
    });

    test('saveExportFile and pickImportFile validate inputs and delegate cleanly', () async {
      String? savedFileName;
      String? savedContent;
      bool? savedIsBase64;
      List<String>? requestedExts;

      final fileBridge = NativeBridgeDispatcher(
        secureStore: secureStore,
        saveExportFile: ({
          required suggestedName,
          required content,
          isBase64 = false,
        }) async {
          savedFileName = suggestedName;
          savedContent = content;
          savedIsBase64 = isBase64;
          return '/Users/demo/Downloads/$suggestedName';
        },
        pickImportFile: ({allowedExtensions = const <String>['json', 'zip']}) async {
          requestedExts = allowedExtensions;
          return <String, dynamic>{
            'path': '/Users/demo/Downloads/plugins.json',
            'content': '{"schema":"XWorkmatePluginsManifest","version":1}',
            'encoding': 'utf8',
          };
        },
        operatingSystem: 'macos',
      );

      final exportRes = await fileBridge.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 40,
          'method': 'saveExportFile',
          'params': <String, dynamic>{
            'suggestedName': 'plugins-manifest.json',
            'content': '{"ok":true}',
          },
        }),
      );
      expect(exportRes.ok, isTrue);
      expect(exportRes.result, <String, dynamic>{
        'path': '/Users/demo/Downloads/plugins-manifest.json',
        'saved': true,
      });
      expect(savedFileName, 'plugins-manifest.json');
      expect(savedContent, '{"ok":true}');
      expect(savedIsBase64, isFalse);

      final badFilename = await fileBridge.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 41,
          'method': 'saveExportFile',
          'params': <String, dynamic>{
            'suggestedName': '../escape.json',
            'content': '{}',
          },
        }),
      );
      expect(badFilename.ok, isFalse);
      expect(badFilename.error?.code, 'invalid_filename');

      final badBase64 = await fileBridge.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 42,
          'method': 'saveExportFile',
          'params': <String, dynamic>{
            'suggestedName': 'diag.zip',
            'content': 'not-valid-base64!!!',
            'isBase64': true,
          },
        }),
      );
      expect(badBase64.ok, isFalse);
      expect(badBase64.error?.code, 'invalid_content');

      final importRes = await fileBridge.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 43,
          'method': 'pickImportFile',
          'params': <String, dynamic>{
            'allowedExtensions': <String>['.json', 'exe'],
          },
        }),
      );
      expect(importRes.ok, isTrue);
      expect(requestedExts, <String>['json']);
      expect(
        (importRes.result as Map<String, dynamic>)['path'],
        '/Users/demo/Downloads/plugins.json',
      );

      final badExts = await fileBridge.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 44,
          'method': 'pickImportFile',
          'params': <String, dynamic>{
            'allowedExtensions': <String>['sh'],
          },
        }),
      );
      expect(badExts.ok, isFalse);
      expect(badExts.error?.code, 'invalid_extensions');
    });

    test('embedded web pane methods enforce pane allowlists, HTTPS URLs, bounds, and actions', () async {
      final shown = <Map<String, Object?>>[];
      var hiddenCount = 0;
      final controlled = <Map<String, Object?>>[];

      final paneBridge = NativeBridgeDispatcher(
        onShowEmbeddedWebPane: (id, url, bounds) async {
          shown.add(<String, Object?>{'id': id, 'url': url, 'bounds': bounds});
        },
        onHideEmbeddedWebPane: () async {
          hiddenCount += 1;
        },
        onControlEmbeddedWebPane: (id, action, url) async {
          controlled.add(<String, Object?>{'id': id, 'action': action, 'url': url});
        },
        operatingSystem: 'macos',
      );

      final showBeakro = await paneBridge.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 50,
          'method': 'showEmbeddedWebPane',
          'params': <String, dynamic>{
            'id': 'beakro',
            'url': 'https://beakro.guance.com/',
            'left': 72,
            'top': 50,
            'width': 900,
            'height': 700,
          },
        }),
      );
      expect(showBeakro.ok, isTrue);
      expect(showBeakro.result, <String, dynamic>{'shown': true});
      expect(shown.single['id'], 'beakro');
      expect(shown.single['url'], Uri.parse('https://beakro.guance.com/'));
      expect(shown.single['bounds'], const Rect.fromLTWH(72, 50, 900, 700));

      final showSlack = await paneBridge.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 51,
          'method': 'showEmbeddedWebPane',
          'params': <String, dynamic>{
            'id': 'slack',
            'url': 'https://app.slack.com/client',
            'left': 72,
            'top': 50,
            'width': 900,
            'height': 700,
          },
        }),
      );
      expect(showSlack.ok, isTrue);

      final controlReload = await paneBridge.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 52,
          'method': 'controlEmbeddedWebPane',
          'params': <String, dynamic>{
            'id': 'slack',
            'action': 'reload',
          },
        }),
      );
      expect(controlReload.ok, isTrue);
      expect(controlled.single['action'], EmbeddedWebPaneAction.reload);

      final hideRes = await paneBridge.dispatch(
        jsonEncode(<String, dynamic>{
          'id': 53,
          'method': 'hideEmbeddedWebPane',
        }),
      );
      expect(hideRes.ok, isTrue);
      expect(hideRes.result, <String, dynamic>{'hidden': true});
      expect(hiddenCount, 1);

      final rejections = <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'bad-pane',
          'method': 'showEmbeddedWebPane',
          'params': <String, dynamic>{
            'id': 'unknown',
            'url': 'https://beakro.guance.com/',
            'left': 0,
            'top': 0,
            'width': 100,
            'height': 100,
          },
        },
        <String, dynamic>{
          'id': 'bad-host',
          'method': 'showEmbeddedWebPane',
          'params': <String, dynamic>{
            'id': 'beakro',
            'url': 'https://evil.example.com/',
            'left': 0,
            'top': 0,
            'width': 100,
            'height': 100,
          },
        },
        <String, dynamic>{
          'id': 'cross-pane-host',
          'method': 'showEmbeddedWebPane',
          'params': <String, dynamic>{
            'id': 'beakro',
            'url': 'https://app.slack.com/client',
            'left': 0,
            'top': 0,
            'width': 100,
            'height': 100,
          },
        },
        <String, dynamic>{
          'id': 'bad-scheme',
          'method': 'showEmbeddedWebPane',
          'params': <String, dynamic>{
            'id': 'slack',
            'url': 'http://app.slack.com/client',
            'left': 0,
            'top': 0,
            'width': 100,
            'height': 100,
          },
        },
        <String, dynamic>{
          'id': 'bad-bounds',
          'method': 'showEmbeddedWebPane',
          'params': <String, dynamic>{
            'id': 'slack',
            'url': 'https://app.slack.com/client',
            'left': 0,
            'top': 0,
            'width': 0,
            'height': 100,
          },
        },
        <String, dynamic>{
          'id': 'bad-action',
          'method': 'controlEmbeddedWebPane',
          'params': <String, dynamic>{
            'id': 'slack',
            'action': 'evalJs',
          },
        },
      ];

      for (final payload in rejections) {
        final res = await paneBridge.dispatch(jsonEncode(payload));
        expect(res.ok, isFalse, reason: 'Expected rejection for ${payload['id']}');
      }
    });
  });
}
