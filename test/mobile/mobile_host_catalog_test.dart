import 'package:flutter_test/flutter_test.dart';
import 'package:xworkmate/mobile/mobile_host_catalog.dart';
import 'package:xworkmate/shell/native_bridge.dart';

class _InMemoryShellSecureStore implements ShellSecureStore {
  final Map<String, String> data = <String, String>{};

  @override
  Future<String?> read(String key) async => data[key];

  @override
  Future<void> write(String key, String value) async {
    data[key] = value;
  }

  @override
  Future<void> delete(String key) async {
    data.remove(key);
  }
}

void main() {
  group('validateMobileHostEndpoint', () {
    test('accepts strict https endpoint without embedded credentials', () {
      final result = validateMobileHostEndpoint(
        Uri.parse('https://mac-studio.xconnect.internal:8443'),
      );
      expect(result.isValid, isTrue);
      expect(result.errorMessage, isNull);
    });

    test('rejects plaintext http and ws schemes to prevent silent TLS downgrade', () {
      expect(
        validateMobileHostEndpoint(Uri.parse('http://10.66.0.2:6768')).isValid,
        isFalse,
      );
      expect(
        validateMobileHostEndpoint(Uri.parse('ws://10.66.0.2:6768')).isValid,
        isFalse,
      );
    });

    test('rejects endpoints with embedded userInfo credentials', () {
      final result = validateMobileHostEndpoint(
        Uri.parse('https://user:secret@mac-studio.xconnect.internal'),
      );
      expect(result.isValid, isFalse);
      expect(result.errorMessage, contains('https://'));
    });
  });

  group('parseXConnectPairingUri', () {
    test('parses JSON pairing payload with endpoint, nodeId, tier, and token', () {
      const payload = '''
{
  "name": "Mac Studio Office",
  "endpoint": "https://mac-office.xconnect.internal",
  "nodeId": "xc-node-01",
  "permissionTier": "approve",
  "inviteToken": "tok_ephemeral_123"
}
''';
      final parsed = parseXConnectPairingUri(payload);
      expect(parsed, isNotNull);
      expect(parsed!.name, 'Mac Studio Office');
      expect(parsed.endpointUri, Uri.parse('https://mac-office.xconnect.internal'));
      expect(parsed.xconnectNodeId, 'xc-node-01');
      expect(parsed.permissionTier, MobilePermissionTier.approve);
      expect(parsed.authToken, 'tok_ephemeral_123');
    });

    test('parses xworkmate://pair URI and rejects insecure http endpoints', () {
      final valid = parseXConnectPairingUri(
        'xworkmate://pair?name=DevBox&endpoint=https%3A%2F%2Fdev.xconnect.internal&node=xc-2&tier=readonly',
      );
      expect(valid, isNotNull);
      expect(valid!.name, 'DevBox');
      expect(valid.permissionTier, MobilePermissionTier.readonly);

      final insecure = parseXConnectPairingUri(
        'xworkmate://pair?name=Bad&endpoint=http%3A%2F%2F10.0.0.2%3A6768',
      );
      expect(insecure, isNull);
    });
  });

  group('MobileHostCatalogController', () {
    test('stores host metadata separately from secure per-host tokens', () async {
      final store = _InMemoryShellSecureStore();
      final controller = MobileHostCatalogController(secureStore: store);

      final node = await controller.addHost(
        name: 'MacBook Pro',
        endpointUri: Uri.parse('https://mbp.xconnect.internal'),
        xconnectNodeId: 'xc-mbp-1',
        permissionTier: MobilePermissionTier.approve,
        authToken: 'super-secret-bridge-token',
      );

      expect(controller.hosts, hasLength(1));
      expect(controller.activeHost?.id, node.id);

      // Catalog metadata must never contain raw secret token values.
      final rawCatalog = store.data[MobileHostCatalogController.catalogStorageKey];
      expect(rawCatalog, isNotNull);
      expect(rawCatalog, isNot(contains('super-secret-bridge-token')));

      // Token is strictly scoped to its host key in secure storage.
      expect(
        await controller.readHostToken(node.id),
        'super-secret-bridge-token',
      );
      expect(await controller.readHostToken('other-host-id'), isNull);
    });

    test('missing token keeps active host disconnected and never falls back to another host', () async {
      final store = _InMemoryShellSecureStore();
      final controller = MobileHostCatalogController(secureStore: store);

      final hostA = await controller.addHost(
        name: 'Host A',
        endpointUri: Uri.parse('https://a.xconnect.internal'),
        authToken: 'token-a',
      );
      final hostB = await controller.addHost(
        name: 'Host B',
        endpointUri: Uri.parse('https://b.xconnect.internal'),
      );

      expect(await controller.hasActiveHostToken(), isFalse);
      expect(controller.activeHost?.id, hostB.id);
      expect(await controller.readHostToken(hostB.id), isNull);

      await controller.selectHost(hostA.id);
      expect(await controller.hasActiveHostToken(), isTrue);
      expect(await controller.readHostToken(hostA.id), 'token-a');
    });

    test('signOutAndDisconnect clears active selection and deletes stored tokens', () async {
      final store = _InMemoryShellSecureStore();
      final controller = MobileHostCatalogController(secureStore: store);

      final host = await controller.addHost(
        name: 'Office Mac',
        endpointUri: Uri.parse('https://office.xconnect.internal'),
        authToken: 'secret-token-xyz',
      );

      await controller.signOutAndDisconnect();

      expect(controller.activeHost, isNull);
      expect(await controller.readHostToken(host.id), isNull);
      expect(
        store.data.values.any((value) => value.contains('secret-token-xyz')),
        isFalse,
      );
    });

    test('scrubs secret values from connection diagnostic log entries', () {
      final store = _InMemoryShellSecureStore();
      final controller = MobileHostCatalogController(secureStore: store);

      controller.recordDiagnostic(
        hostId: 'h1',
        level: MobileDiagnosticLevel.error,
        message: 'Handshake failed with Bearer abcdef123456 token=topsecret999',
      );

      expect(controller.diagnostics, hasLength(1));
      expect(controller.diagnostics.first.message, isNot(contains('abcdef123456')));
      expect(controller.diagnostics.first.message, isNot(contains('topsecret999')));
      expect(controller.diagnostics.first.message, contains('[REDACTED]'));
    });
  });
}
