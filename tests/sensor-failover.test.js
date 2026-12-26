const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { SensorFailoverManager } = require('../backend/engine/sensorFailoverManager');

describe('SensorFailoverManager', () => {
  it('switches to fresh backup sensor when primary goes stale and supports manual failback', () => {
    const manager = new SensorFailoverManager();
    manager.registerPair({
      groupId: 'turbofan_vib_pair',
      primaryDeviceId: 'turbofan_1',
      backupDeviceId: 'turbofan_1_aux',
      metric: 'vibration_rms',
      staleTimeoutMs: 5000
    });

    const t0 = 1000000;
    manager.recordReading('turbofan_1', 'vibration_rms', 4.2, t0);
    manager.recordReading('turbofan_1_aux', 'vibration_rms', 4.3, t0 + 4000);

    const result = manager.evaluateFailover(t0 + 6000);
    assert.equal(result.transitions.length, 1);
    assert.equal(result.transitions[0].toDeviceId, 'turbofan_1_aux');

    const status = manager.getStatus();
    assert.equal(status.failoverActiveCount, 1);
    assert.equal(status.pairs[0].activeDeviceId, 'turbofan_1_aux');
    assert.equal(status.pairs[0].effectiveValue, 4.3);

    const restored = manager.restorePrimary('turbofan_vib_pair', t0 + 7000);
    assert.equal(restored.mode, 'PRIMARY');
    assert.equal(restored.activeDeviceId, 'turbofan_1');
  });

  it('flags DEGRADED_NO_QUORUM when both primary and backup are stale', () => {
    const manager = new SensorFailoverManager();
    manager.registerPair({
      groupId: 'grid_freq_pair',
      primaryDeviceId: 'solar_inv_1',
      backupDeviceId: 'solar_inv_2',
      metric: 'frequency',
      staleTimeoutMs: 3000
    });

    const t0 = 2000000;
    manager.recordReading('solar_inv_1', 'frequency', 50.01, t0);

    const res = manager.evaluateFailover(t0 + 5000);
    assert.equal(res.transitions[0].mode, 'DEGRADED_NO_QUORUM');
    assert.equal(manager.getStatus().degradedCount, 1);
  });

  it('validates failover pair configuration and missing group failback', () => {
    const manager = new SensorFailoverManager();

    assert.throws(
      () =>
        manager.registerPair({
          groupId: 'bad',
          primaryDeviceId: 'same',
          backupDeviceId: 'same',
          metric: 'temp'
        }),
      /distinct/
    );

    assert.throws(
      () =>
        manager.registerPair({
          groupId: 'bad_timeout',
          primaryDeviceId: 'a',
          backupDeviceId: 'b',
          metric: 'temp',
          staleTimeoutMs: -5
        }),
      /positive number/
    );

    assert.throws(() => manager.restorePrimary('unknown_group'), /not found/);
  });
});
