'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const {
  DEFAULT_XCONNECT_GATEWAY_URL,
  DEFAULT_XCONNECT_CONTROLLER_URL,
  validateGatewayUrl,
  createXConnectGatewayAdapter,
} = require(path.join(ROOT, 'lib', 'xconnect', 'gateway-adapter.cjs'));
const { pairingPayload } = require(path.join(ROOT, 'lib', 'relay', 'pairing-payload.cjs'));

test('validateGatewayUrl accepts https URLs and rejects http/ftp/credentials/empty', () => {
  const valid = validateGatewayUrl('https://bridge.svc.plus/acp/rpc/');
  assert.equal(valid.valid, true);
  assert.equal(valid.url, 'https://bridge.svc.plus/acp/rpc');
  assert.equal(valid.error, null);

  const invalidHttp = validateGatewayUrl('http://bridge.svc.plus/acp/rpc');
  assert.equal(invalidHttp.valid, false);
  assert.ok(invalidHttp.error);

  const invalidEmpty = validateGatewayUrl('   ');
  assert.equal(invalidEmpty.valid, false);
  assert.ok(invalidEmpty.error);

  const invalidCreds = validateGatewayUrl('https://user:pass@bridge.svc.plus/acp/rpc');
  assert.equal(invalidCreds.valid, false);
});

test('createXConnectGatewayAdapter exposes ACP RPC & Xconnect-one routes and handles disabled state', async () => {
  let state = { xconnectGatewayEnabled: false, xconnectGatewayUrl: DEFAULT_XCONNECT_GATEWAY_URL };
  const mockCtx = {
    get(key) {
      if (key === 'xconnectOne') {
        return {
          getStatus: () => ({
            enabled: true,
            connected: true,
            controllerUrl: DEFAULT_XCONNECT_CONTROLLER_URL,
            gatewayUrl: 'https://edge.svc.plus/acp/rpc',
            summary: 'connected to xconnect-one',
          }),
        };
      }
      if (key === 'bridgeConnector') {
        return {
          getState: () => ({ status: 'disconnected', endpoint: DEFAULT_XCONNECT_GATEWAY_URL }),
        };
      }
      return null;
    },
  };

  const adapter = createXConnectGatewayAdapter({
    ctx: mockCtx,
    getState: () => state,
  });

  const snap = adapter.statusSnapshot();
  assert.equal(snap.configured, true);
  assert.equal(snap.enabled, false);
  assert.equal(snap.status, 'disabled');
  assert.equal(snap.controllerUrl, DEFAULT_XCONNECT_CONTROLLER_URL);
  assert.deepEqual(adapter.gatewayRoutes(), []);

  const disabledCheck = await adapter.checkHealth();
  assert.equal(disabledCheck.enabled, false);
  assert.equal(disabledCheck.status, 'disabled');

  state = { xconnectGatewayEnabled: true, xconnectGatewayUrl: DEFAULT_XCONNECT_GATEWAY_URL };
  const activeSnap = adapter.statusSnapshot();
  assert.equal(activeSnap.enabled, true);
  assert.equal(activeSnap.connected, true);
  assert.equal(activeSnap.status, 'connected');
  assert.equal(activeSnap.overlayAvailable, true);
  assert.equal(activeSnap.overlayConnected, true);

  const routes = adapter.gatewayRoutes();
  assert.equal(routes.length, 2);
  assert.equal(routes[0].name, 'XConnect Gateway');
  assert.equal(routes[1].name, 'Xconnect-one');
});

test('pairingPayload emits XConnect Gateway routes without legacy wnluo/cloudflare domains', () => {
  const { payload } = pairingPayload({
    name: 'test-host',
    instanceId: 'inst-1',
    pairingCode: '123456',
    pairingTicket: 'ticket-1',
    relayUrl: 'https://relay.example.com',
    lanEnabled: true,
    lanPort: 51887,
    xconnectGatewayEnabled: true,
    xconnectGatewayUrl: 'https://bridge.svc.plus/acp/rpc',
  }, 51887);
  const routes = payload.routes.map((r) => `${r.transport}:${r.url}`);
  assert.ok(routes.includes('http:https://bridge.svc.plus/acp/rpc'));
  assert.ok(!JSON.stringify(payload).includes('wnluo.com'));
  assert.ok(!JSON.stringify(payload).includes('trycloudflare.com'));
});

test('control.js defaults CONTROL_BASE_URL to bridge.svc.plus instead of ai-hub.wnluo.com', () => {
  const controlSrc = fs.readFileSync(path.join(ROOT, 'lib', 'relay', 'control.js'), 'utf8');
  assert.ok(controlSrc.includes('https://bridge.svc.plus/acp/rpc'));
  assert.ok(!controlSrc.includes('ai-hub.wnluo.com'));
});
