const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ShiftHandoverEngine } = require('../backend/engine/shiftHandoverEngine');
const { AlertEscalationEngine } = require('../backend/engine/alertEscalationEngine');
const { DiagnosticPlaybookEngine } = require('../backend/engine/diagnosticPlaybookEngine');
const { HealthScoreEngine } = require('../backend/engine/healthScoreEngine');
const { SlaTracker } = require('../backend/engine/slaTracker');

describe('ShiftHandoverEngine', () => {
  it('compiles active incidents enriched with playbook commands and markdown briefing', () => {
    const handover = new ShiftHandoverEngine();
    const escalation = new AlertEscalationEngine();
    const playbooks = new DiagnosticPlaybookEngine();
    const health = new HealthScoreEngine();
    const sla = new SlaTracker();

    sla.recordLatency(4.2, true);
    playbooks.registerPlaybook({
      ruleId: 'rule_turbofan_vibration',
      title: 'Turbofan Bearing Resonance Mitigation',
      priority: 'CRITICAL',
      recommendedCommand: 'REDUCE_TURBOFAN_THRUST',
      steps: ['Inspect vibration residual', 'Reduce thrust']
    });

    escalation.trackAlert({
      deviceId: 'turbofan_1',
      ruleId: 'rule_turbofan_vibration',
      severity: 'CRITICAL'
    });
    health.recordAlertPenalty('turbofan_1', 'CRITICAL');

    const mockPipeline = {
      getDevices: () => [{ deviceId: 'turbofan_1' }, { deviceId: 'edge_pc' }],
      getStats: () => ({ totalIngested: 420, totalAlerts: 3 })
    };

    const report = handover.generateReport({
      pipeline: mockPipeline,
      escalationEngine: escalation,
      healthScoreEngine: health,
      slaTracker: sla,
      circuitBreaker: { getStatus: () => ({ state: 'CLOSED' }) },
      dlq: { getMetrics: () => ({ currentDepth: 0 }) },
      playbookEngine: playbooks,
      outgoingOperator: 'dev_jangid',
      incomingOperator: 'oncall_night',
      notes: 'Monitor turbofan_1 bearing RMS overnight'
    });

    assert.equal(report.fleetSummary.devicesCount, 2);
    assert.equal(report.activeIncidentsCount, 1);
    assert.equal(report.activeIncidents[0].recommendedCommand, 'REDUCE_TURBOFAN_THRUST');
    assert.match(report.markdown, /dev_jangid -> \*\*Incoming:\*\* oncall_night/);
    assert.match(report.markdown, /REDUCE_TURBOFAN_THRUST/);
    assert.equal(handover.listReports().length, 1);
  });

  it('throws on invalid pipeline dependency and enforces history limit', () => {
    const handover = new ShiftHandoverEngine({ maxHistory: 2 });
    assert.throws(() => handover.generateReport({ pipeline: null }), /valid TelemetryPipeline/);

    const mockPipeline = {
      getDevices: () => [],
      getStats: () => ({ totalIngested: 0, totalAlerts: 0 })
    };

    handover.generateReport({ pipeline: mockPipeline, outgoingOperator: 'op1' });
    handover.generateReport({ pipeline: mockPipeline, outgoingOperator: 'op2' });
    handover.generateReport({ pipeline: mockPipeline, outgoingOperator: 'op3' });

    const saved = handover.listReports(10);
    assert.equal(saved.length, 2);
    assert.equal(saved[0].outgoingOperator, 'op3');
  });
});
