const test = require('node:test');
const assert = require('node:assert');
const { ShadowTwinManager } = require('../backend/engine/shadowTwinManager');

test('ShadowTwinManager - digital shadow reported/desired delta synchronization', async (t) => {
  await t.test('tracks reported updates, desired targets, and calculates delta drift', () => {
    const twins = new ShadowTwinManager();
    twins.setDesiredState('cold_storage_gamma', { storage_temp: -20.0 });
    let snap = twins.getShadow('cold_storage_gamma');
    assert.strictEqual(snap.inSync, false);
    assert.strictEqual(snap.delta.storage_temp.status, 'PENDING_TELEMETRY');

    // Reported deviates by +2.5°C
    twins.updateReported('cold_storage_gamma', 'storage_temp', -17.5, 1000);
    snap = twins.getShadow('cold_storage_gamma');
    assert.strictEqual(snap.inSync, false);
    assert.strictEqual(snap.delta.storage_temp.divergence, 2.5);
    assert.strictEqual(snap.delta.storage_temp.status, 'DRIFTING');

    // Reported converges to exact setpoint -> synchronized
    twins.updateReported('cold_storage_gamma', 'storage_temp', -20.0, 2000);
    snap = twins.getShadow('cold_storage_gamma');
    assert.strictEqual(snap.inSync, true);
    assert.deepStrictEqual(snap.delta, {});
  });

  await t.test('lists all active shadows and validates desired patches', () => {
    const twins = new ShadowTwinManager();
    twins.updateReported('turbofan_alpha', 'vibration_rms', 4.1, 1000);
    assert.strictEqual(twins.listShadows().length, 1);
    assert.throws(() => twins.setDesiredState('turbofan_alpha', null), TypeError);
  });
});
