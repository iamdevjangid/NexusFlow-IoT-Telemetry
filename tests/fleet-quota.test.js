const test = require('node:test');
const assert = require('node:assert');
const { FleetQuotaManager } = require('../backend/engine/fleetQuotaManager');

test('FleetQuotaManager - per-device ingestion quota and burst enforcement', async (t) => {
  await t.test('tracks nominal usage, burst headroom, and hard-cap throttling', () => {
    const manager = new FleetQuotaManager({ windowMs: 10000 });
    manager.setDeviceQuota('turbofan_alpha', { limit: 3, burstAllowance: 2 });

    const r1 = manager.consume('turbofan_alpha', 3, 1000);
    assert.strictEqual(r1.allowed, true);
    assert.strictEqual(r1.status, 'NOMINAL');
    assert.strictEqual(r1.remaining, 2);

    // Enters burst allowance (4 of 5 hardCap)
    const r2 = manager.consume('turbofan_alpha', 1, 2000);
    assert.strictEqual(r2.allowed, true);
    assert.strictEqual(r2.status, 'BURSTING');

    // Exceeds hardCap (4 + 2 > 5)
    const r3 = manager.consume('turbofan_alpha', 2, 3000);
    assert.strictEqual(r3.allowed, false);
    assert.strictEqual(r3.status, 'THROTTLED');

    const summary = manager.getSummary(3000);
    assert.strictEqual(summary.devices[0].breachCount, 1);
  });

  await t.test('resets sliding window capacity after windowMs expires', () => {
    const manager = new FleetQuotaManager({ windowMs: 5000 });
    manager.setDeviceQuota('inverter_beta', { limit: 2, burstAllowance: 0 });

    assert.strictEqual(manager.consume('inverter_beta', 2, 1000).allowed, true);
    assert.strictEqual(manager.consume('inverter_beta', 1, 2000).allowed, false);

    // Past 5s window (1000 + 5001 = 6001)
    const afterExpiry = manager.consume('inverter_beta', 2, 6001);
    assert.strictEqual(afterExpiry.allowed, true);
    assert.strictEqual(afterExpiry.status, 'NOMINAL');
  });

  await t.test('validates quota limits and burst allowances', () => {
    const manager = new FleetQuotaManager();
    assert.throws(() => manager.setDeviceQuota('d1', { limit: 0 }), Error);
    assert.throws(() => manager.setDeviceQuota('d1', { limit: 10, burstAllowance: -1 }), TypeError);
  });
});
