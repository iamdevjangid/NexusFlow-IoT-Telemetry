const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DiagnosticPlaybookEngine } = require('../backend/engine/diagnosticPlaybookEngine');

describe('DiagnosticPlaybookEngine', () => {
  it('registers and resolves a playbook for a known AST ruleId', () => {
    const engine = new DiagnosticPlaybookEngine();
    const saved = engine.registerPlaybook({
      ruleId: 'rule_turbofan_vibration',
      title: 'Turbofan Rotor Bearing Inspection',
      priority: 'CRITICAL',
      estimatedMttrMinutes: 20,
      recommendedCommand: 'THROTTLE_TURBINE_RPM',
      steps: [
        'Inspect vibration_rms Kalman residual trend over last 60s',
        'Dispatch throttle command via CommandBus if peak exceeds 15 mm/s',
        'Schedule physical borescope inspection on shaft bearing'
      ]
    });

    assert.equal(saved.ruleId, 'rule_turbofan_vibration');
    assert.equal(saved.priority, 'CRITICAL');
    assert.equal(engine.listPlaybooks().length, 1);

    const rec = engine.recommendForRule('rule_turbofan_vibration', { assetId: 'turbofan_1' });
    assert.equal(rec.matched, true);
    assert.equal(rec.playbook.recommendedCommand, 'THROTTLE_TURBINE_RPM');
    assert.equal(rec.context.assetId, 'turbofan_1');
  });

  it('returns a safe general triage fallback for unregistered rules', () => {
    const engine = new DiagnosticPlaybookEngine();
    const rec = engine.recommendForRule('rule_custom_unmapped', { severity: 'WARNING' });

    assert.equal(rec.matched, false);
    assert.equal(rec.playbook.fallback, true);
    assert.equal(rec.playbook.ruleId, 'rule_custom_unmapped');
    assert.ok(rec.playbook.steps.length >= 3);
  });

  it('validates required fields and priority values', () => {
    const engine = new DiagnosticPlaybookEngine();

    assert.throws(
      () => engine.registerPlaybook({ ruleId: '', title: 'Invalid', steps: ['step 1'] }),
      /ruleId must be a non-empty string/
    );

    assert.throws(
      () => engine.registerPlaybook({ ruleId: 'r1', title: 'Invalid', steps: [] }),
      /steps must be a non-empty array/
    );

    assert.throws(
      () =>
        engine.registerPlaybook({
          ruleId: 'r1',
          title: 'Invalid Priority',
          priority: 'URGENT',
          steps: ['Check logs']
        }),
      /priority must be one of/
    );
  });
});
