const test = require('node:test');
const assert = require('node:assert');
const { IncidentCorrelator } = require('../backend/engine/incidentCorrelator');

test('IncidentCorrelator - alert clustering and root-cause promotion', async (t) => {
  await t.test('clusters temporally adjacent alerts on the same device and suppresses noise', () => {
    const correlator = new IncidentCorrelator({ correlationWindowMs: 10000 });
    const base = 100000;

    const c1 = correlator.ingestAlert({ deviceId: 'turbofan_alpha', ruleId: 'rule_vib', severity: 'WARNING', timestamp: base });
    assert.strictEqual(c1.alertCount, 1);
    assert.strictEqual(c1.suppressedNoiseCount, 0);

    const c2 = correlator.ingestAlert({ deviceId: 'turbofan_alpha', ruleId: 'rule_egt', severity: 'CRITICAL', timestamp: base + 2000 });
    assert.strictEqual(c2.alertCount, 2);
    assert.strictEqual(c2.suppressedNoiseCount, 1);
    assert.strictEqual(c2.highestSeverity, 'CRITICAL');
    assert.strictEqual(c2.blastRadius, 1);
  });

  await t.test('correlates cascading downstream failures and promotes upstream root cause', () => {
    const correlator = new IncidentCorrelator({ correlationWindowMs: 10000 });
    correlator.addDependency('edge_gateway_host_pc', 'turbofan_alpha');
    correlator.addDependency('edge_gateway_host_pc', 'inverter_beta');

    const t0 = 500000;
    correlator.ingestAlert({ deviceId: 'turbofan_alpha', ruleId: 'rule_vib', severity: 'WARNING', timestamp: t0 });
    const merged = correlator.ingestAlert({ deviceId: 'edge_gateway_host_pc', ruleId: 'rule_cpu', severity: 'CRITICAL', timestamp: t0 + 1500 });

    assert.strictEqual(merged.rootCauseDeviceId, 'edge_gateway_host_pc');
    assert.strictEqual(merged.rootCauseRuleId, 'rule_cpu');
    assert.strictEqual(merged.blastRadius, 2);
  });

  await t.test('opens separate incident outside correlation window', () => {
    const correlator = new IncidentCorrelator({ correlationWindowMs: 5000 });
    correlator.ingestAlert({ deviceId: 'inverter_beta', ruleId: 'rule_freq', severity: 'WARNING', timestamp: 10000 });
    correlator.ingestAlert({ deviceId: 'inverter_beta', ruleId: 'rule_freq', severity: 'WARNING', timestamp: 25000 });

    const list = correlator.getCorrelatedIncidents();
    assert.strictEqual(list.length, 2);
  });
});
