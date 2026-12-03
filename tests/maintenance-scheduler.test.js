const test = require('node:test');
const assert = require('node:assert');
const { MaintenanceScheduler } = require('../backend/engine/maintenanceScheduler');

test('MaintenanceScheduler - planned downtime windows and suppression policy', async (t) => {
  await t.test('suppresses non-critical alerts during active maintenance window', () => {
    const scheduler = new MaintenanceScheduler();
    const t0 = 100000;
    scheduler.scheduleWindow({
      id: 'maint_turbofan_01',
      deviceId: 'turbofan_alpha',
      reason: 'Bearing lubrication & sensor zeroing',
      startTime: t0,
      endTime: t0 + 60000,
      suppressCritical: false
    });

    const warnEval = scheduler.evaluateSuppression(
      { deviceId: 'turbofan_alpha', ruleId: 'rule_vib', severity: 'WARNING' },
      t0 + 5000
    );
    assert.strictEqual(warnEval.suppressed, true);
    assert.strictEqual(warnEval.windowId, 'maint_turbofan_01');
    assert.strictEqual(scheduler.getSuppressedAudit().length, 1);

    // Critical alerts bypass unless suppressCritical=true
    const critEval = scheduler.evaluateSuppression(
      { deviceId: 'turbofan_alpha', ruleId: 'rule_egt', severity: 'CRITICAL' },
      t0 + 6000
    );
    assert.strictEqual(critEval.suppressed, false);
  });

  await t.test('supports fleet-wide wildcard windows and cancellation', () => {
    const scheduler = new MaintenanceScheduler();
    const t0 = 200000;
    scheduler.scheduleWindow({
      id: 'maint_fleet_patch',
      deviceId: '*',
      startTime: t0,
      endTime: t0 + 30000,
      suppressCritical: true
    });

    assert.strictEqual(
      scheduler.evaluateSuppression({ deviceId: 'inverter_beta', severity: 'CRITICAL' }, t0 + 1000).suppressed,
      true
    );

    assert.strictEqual(scheduler.cancelWindow('maint_fleet_patch'), true);
    assert.strictEqual(
      scheduler.evaluateSuppression({ deviceId: 'inverter_beta', severity: 'CRITICAL' }, t0 + 2000).suppressed,
      false
    );
  });

  await t.test('validates maintenance time boundaries', () => {
    const scheduler = new MaintenanceScheduler();
    assert.throws(() => scheduler.scheduleWindow({ id: 'bad', startTime: 5000, endTime: 4000 }), Error);
  });
});
