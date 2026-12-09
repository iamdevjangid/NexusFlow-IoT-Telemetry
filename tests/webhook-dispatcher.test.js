const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { WebhookDispatcher } = require('../backend/engine/webhookDispatcher');

test('WebhookDispatcher - HMAC signed alert escalation and delivery audit', async (t) => {
  await t.test('signs payloads with HMAC-SHA256 and respects minimum severity gating', async () => {
    const received = [];
    const dispatcher = new WebhookDispatcher({
      transport: async (url, init) => {
        received.push({ url, init });
        return { ok: true, status: 202 };
      }
    });

    dispatcher.registerWebhook({
      id: 'ops_critical_hook',
      url: 'https://hooks.example.internal/nexusflow',
      secret: 'super_secret_key',
      minSeverity: 'CRITICAL'
    });

    // WARNING should be skipped when minSeverity is CRITICAL
    const warnRes = await dispatcher.dispatchAlert({
      deviceId: 'inverter_beta',
      ruleId: 'rule_freq',
      severity: 'WARNING',
      timestamp: 1000
    });
    assert.strictEqual(warnRes.length, 0);
    assert.strictEqual(received.length, 0);

    // CRITICAL should trigger delivery with valid HMAC signature
    const critRes = await dispatcher.dispatchAlert({
      deviceId: 'turbofan_alpha',
      ruleId: 'rule_egt',
      severity: 'CRITICAL',
      timestamp: 2000
    });
    assert.strictEqual(critRes.length, 1);
    assert.strictEqual(critRes[0].status, 'DELIVERED');
    assert.strictEqual(critRes[0].httpStatus, 202);

    const req = received[0];
    const expectedSig = crypto
      .createHmac('sha256', 'super_secret_key')
      .update(req.init.body)
      .digest('hex');
    assert.strictEqual(req.init.headers['X-NexusFlow-Signature'], `sha256=${expectedSig}`);
  });

  await t.test('records transport errors gracefully and supports unregistration', async () => {
    const dispatcher = new WebhookDispatcher({
      transport: async () => {
        throw new Error('ECONNREFUSED');
      }
    });
    dispatcher.registerWebhook({
      id: 'dead_hook',
      url: 'http://127.0.0.1:9999/webhook',
      minSeverity: 'INFO'
    });

    const res = await dispatcher.dispatchAlert({ deviceId: 'dev1', ruleId: 'r1', severity: 'WARNING' });
    assert.strictEqual(res[0].status, 'FAILED');
    assert.strictEqual(res[0].error, 'ECONNREFUSED');
    assert.strictEqual(dispatcher.getDeliveryHistory().length, 1);

    assert.strictEqual(dispatcher.unregisterWebhook('dead_hook'), true);
    assert.strictEqual(dispatcher.listWebhooks().length, 0);
  });

  await t.test('validates webhook registration URLs', () => {
    const dispatcher = new WebhookDispatcher();
    assert.throws(() => dispatcher.registerWebhook({ id: 'bad', url: 'ftp://invalid.url' }), Error);
  });
});
