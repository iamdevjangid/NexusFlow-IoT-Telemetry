const test = require('node:test');
const assert = require('node:assert');
const { AuditTrailLogger } = require('../backend/engine/auditTrailLogger');

test('AuditTrailLogger - cryptographic hash-chained operational ledger', async (t) => {
  await t.test('chains consecutive audit entries and verifies integrity', () => {
    const ledger = new AuditTrailLogger();
    const e0 = ledger.record('RULE_REGISTERED', 'admin', { ruleId: 'rule_cpu_high' });
    const e1 = ledger.record('ANOMALY_INJECTED', 'operator', { deviceId: 'turbofan_alpha', value: 24.8 });
    const e2 = ledger.record('CIRCUIT_BREAKER_RESET', 'system', { state: 'CLOSED' });

    assert.strictEqual(e1.prevHash, e0.hash);
    assert.strictEqual(e2.prevHash, e1.hash);

    const check = ledger.verifyChainIntegrity();
    assert.strictEqual(check.valid, true);
    assert.strictEqual(check.verifiedCount, 3);
    assert.strictEqual(check.headHash, e2.hash);
  });

  await t.test('detects tampering inside retained audit chain', () => {
    const ledger = new AuditTrailLogger();
    ledger.record('MAINTENANCE_SCHEDULED', 'engineer', { windowId: 'win_1' });
    const target = ledger.record('PAYLOAD_SIGNED', 'gateway', { deviceId: 'inverter_beta' });
    ledger.record('STREAM_PAUSED', 'operator', {});

    // Tamper with middle entry metadata
    target.metadata.deviceId = 'spoofed_node';

    const check = ledger.verifyChainIntegrity();
    assert.strictEqual(check.valid, false);
    assert.strictEqual(check.tamperedIndex, target.index);
    assert.strictEqual(check.reason, 'ENTRY_DIGEST_MISMATCH');
  });

  await t.test('supports filtered queries and enforces valid action names', () => {
    const ledger = new AuditTrailLogger();
    ledger.record('ALERT_DISPATCHED', 'engine', { ruleId: 'r1' });
    ledger.record('RULE_DELETED', 'admin', { ruleId: 'r1' });

    assert.strictEqual(ledger.getTrail(10, 'RULE_DELETED').length, 1);
    assert.throws(() => ledger.record(''), Error);
  });
});
