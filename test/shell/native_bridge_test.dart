import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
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
  });
}
