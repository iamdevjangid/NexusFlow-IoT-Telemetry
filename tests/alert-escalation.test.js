const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { AlertEscalationEngine } = require('../backend/engine/alertEscalationEngine');

describe('AlertEscalationEngine', () => {
  it('deduplicates active alerts and advances across multi-tier escalation thresholds', () => {
    const engine = new AlertEscalationEngine({
      tiers: [
        { tierName: 'L1_OPERATOR', afterMs: 1000, channel: 'ops-console' },
        { tierName: 'L2_SRE', afterMs: 5000, channel: 'pagerduty-sre' },
        { tierName: 'L3_SAFETY_DIRECTOR', afterMs: 10000, channel: 'executive-sms' }
      ]
    });

    const t0 = 1000000;
    const first = engine.trackAlert(
      { deviceId: 'turbofan_1', ruleId: 'rule_turbofan_vibration', severity: 'CRITICAL' },
      t0
    );
    const dup = engine.trackAlert(
      { deviceId: 'turbofan_1', ruleId: 'rule_turbofan_vibration', severity: 'CRITICAL' },
      t0 + 500
    );

    assert.equal(first.alertId, 'turbofan_1::rule_turbofan_vibration');
    assert.equal(dup.occurrences, 2);

    const step1 = engine.evaluateEscalations(t0 + 2000);
    assert.equal(step1.escalated.length, 1);
    assert.equal(step1.escalated[0].tierName, 'L1_OPERATOR');

    const step2 = engine.evaluateEscalations(t0 + 12000);
    assert.equal(step2.escalated.length, 2);
    assert.deepEqual(
      step2.escalated.map((e) => e.tierName),
      ['L2_SRE', 'L3_SAFETY_DIRECTOR']
    );
  });

  it('stops further escalation once an incident is acknowledged', () => {
    const engine = new AlertEscalationEngine({
      tiers: [
        { tierName: 'L1_OPERATOR', afterMs: 1000, channel: 'ops-console' },
        { tierName: 'L2_SRE', afterMs: 5000, channel: 'pagerduty-sre' }
      ]
    });

    const t0 = 2000000;
    engine.trackAlert({ id: 'inc-99', deviceId: 'edge_1', ruleId: 'rule_cpu', severity: 'HIGH' }, t0);
    engine.evaluateEscalations(t0 + 1500);

    const acked = engine.acknowledgeAlert('inc-99', 'dev_jangid', 'Throttling ingestion rate', t0 + 2000);
    assert.equal(acked.status, 'ACKNOWLEDGED');
    assert.equal(acked.acknowledgedBy, 'dev_jangid');

    const afterAck = engine.evaluateEscalations(t0 + 20000);
    assert.equal(afterAck.evaluatedCount, 0);
    assert.equal(afterAck.escalated.length, 0);

    assert.throws(() => engine.acknowledgeAlert('missing-id'), /not found/);
  });

  it('auto-resolves incidents on recovery and validates policy configuration', () => {
    const engine = new AlertEscalationEngine();
    const t0 = 3000000;

    engine.trackAlert({ deviceId: 'solar_1', ruleId: 'rule_freq', severity: 'HIGH' }, t0);
    const resolved = engine.resolveByDeviceRule('solar_1', 'rule_freq', t0 + 4000);

    assert.equal(resolved.length, 1);
    assert.equal(resolved[0].status, 'RESOLVED');
    assert.equal(engine.getSummary('RESOLVED').counts.resolved, 1);

    assert.throws(() => engine.setPolicy([]), /non-empty array/);
    assert.throws(() => engine.setPolicy([{ tierName: 'L1', afterMs: -10 }]), /non-negative/);
  });
});
