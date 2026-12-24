const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { RuleBacktestEngine } = require('../backend/engine/ruleBacktestEngine');
const { TelemetryBuffer } = require('../backend/engine/telemetryBuffer');

describe('RuleBacktestEngine', () => {
  it('sorts samples chronologically and tracks triggers and hysteresis recoveries', () => {
    const engine = new RuleBacktestEngine();
    const candidateRule = {
      id: 'cand_vibration_hyst',
      name: 'Vibration Hysteresis Candidate',
      severity: 'CRITICAL',
      condition: { metric: 'vibration_rms', operator: '>', threshold: 15 },
      clearCondition: { metric: 'vibration_rms', operator: '<', threshold: 10 }
    };

    const unorderedSamples = [
      { deviceId: 'turbofan_1', metric: 'vibration_rms', value: 8.5, timestamp: 4000 },
      { deviceId: 'turbofan_1', metric: 'vibration_rms', value: 18.2, timestamp: 2000 },
      { deviceId: 'turbofan_1', metric: 'vibration_rms', value: 12.0, timestamp: 3000 },
      { deviceId: 'turbofan_1', metric: 'vibration_rms', value: 9.0, timestamp: 1000 }
    ];

    const report = engine.runBacktest(candidateRule, unorderedSamples);

    assert.equal(report.samplesEvaluated, 4);
    assert.equal(report.timeWindowMs, 3000);
    assert.equal(report.triggeredCount, 1);
    assert.equal(report.recoveryCount, 1);
    assert.equal(report.firstTriggeredAt, 2000);
    assert.deepEqual(report.affectedDevices, ['turbofan_1']);
  });

  it('compares multiple candidate thresholds and identifies lowest-noise firing rule', () => {
    const engine = new RuleBacktestEngine();
    const samples = [
      { deviceId: 'edge_pc', metric: 'host_cpu_utilization', value: 72, timestamp: 1000 },
      { deviceId: 'edge_pc', metric: 'host_cpu_utilization', value: 83, timestamp: 2000 },
      { deviceId: 'edge_pc', metric: 'host_cpu_utilization', value: 60, timestamp: 3000 },
      { deviceId: 'edge_pc', metric: 'host_cpu_utilization', value: 92, timestamp: 4000 }
    ];

    const comparison = engine.compareCandidates(
      [
        {
          id: 'cpu_gt_75',
          condition: { metric: 'host_cpu_utilization', operator: '>', threshold: 75 }
        },
        {
          id: 'cpu_gt_85',
          condition: { metric: 'host_cpu_utilization', operator: '>', threshold: 85 }
        }
      ],
      samples
    );

    assert.equal(comparison.samplesEvaluated, 4);
    assert.equal(comparison.candidates.find((c) => c.ruleId === 'cpu_gt_75').triggeredCount, 2);
    assert.equal(comparison.candidates.find((c) => c.ruleId === 'cpu_gt_85').triggeredCount, 1);
    assert.equal(comparison.lowestNoiseRuleId, 'cpu_gt_85');
  });

  it('extracts buffered samples from TelemetryBuffer and validates invalid inputs', () => {
    const engine = new RuleBacktestEngine();
    const buffer = new TelemetryBuffer(60000, 100);
    const now = Date.now();
    buffer.push('dev_a', 'temp', 42.1, now - 2000);
    buffer.push('dev_a', 'temp', 44.5, now - 1000);
    buffer.push('dev_b', 'humidity', 55.0, now - 500);

    const extracted = RuleBacktestEngine.extractBufferedSamples(buffer, { deviceId: 'dev_a' });
    assert.equal(extracted.length, 2);
    assert.equal(extracted[0].value, 42.1);

    assert.throws(() => engine.runBacktest({ id: 'bad' }, extracted), /unique id and condition/);
    assert.throws(
      () => engine.runBacktest({ id: 'ok', condition: { metric: 'temp', operator: '>', threshold: 10 } }, []),
      /non-empty array/
    );
    assert.throws(
      () =>
        engine.runBacktest(
          { id: 'ok', condition: { metric: 'temp', operator: '>', threshold: 10 } },
          [{ deviceId: 'dev_a', metric: 'temp', value: 'NaN_value' }]
        ),
      /Invalid numeric value/
    );
  });
});
