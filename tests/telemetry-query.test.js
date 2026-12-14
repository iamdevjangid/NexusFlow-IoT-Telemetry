const test = require('node:test');
const assert = require('node:assert');
const { TelemetryQueryEngine } = require('../backend/engine/telemetryQueryEngine');

test('TelemetryQueryEngine - structured multi-criteria query and summarization', async (t) => {
  const dataset = [
    { deviceId: 'turbofan_alpha', metric: 'vibration_rms', value: 4.2, timestamp: 1000 },
    { deviceId: 'turbofan_alpha', metric: 'vibration_rms', value: 19.5, timestamp: 2000 },
    { deviceId: 'turbofan_alpha', metric: 'exhaust_temp', value: 640.0, timestamp: 3000 },
    { deviceId: 'inverter_beta', metric: 'grid_frequency', value: 49.9, timestamp: 4000 },
    { deviceId: 'turbofan_alpha', metric: 'vibration_rms', value: 24.8, timestamp: 5000 }
  ];

  await t.test('filters by deviceId, metric, and value bounds with summary stats', () => {
    const res = TelemetryQueryEngine.execute(dataset, {
      deviceId: 'turbofan_alpha',
      metric: 'vibration_rms',
      minValue: 10.0,
      sortOrder: 'asc'
    });

    assert.strictEqual(res.totalMatched, 2);
    assert.strictEqual(res.records[0].timestamp, 2000);
    assert.strictEqual(res.records[1].value, 24.8);
    assert.strictEqual(res.summary.min, 19.5);
    assert.strictEqual(res.summary.max, 24.8);
    assert.strictEqual(res.summary.avg, 22.15);
  });

  await t.test('respects time range and limit pagination', () => {
    const res = TelemetryQueryEngine.execute(dataset, {
      startTime: 1500,
      endTime: 4500,
      limit: 1,
      sortOrder: 'desc'
    });

    assert.strictEqual(res.totalMatched, 3);
    assert.strictEqual(res.returnedCount, 1);
    assert.strictEqual(res.records[0].timestamp, 4000);
  });

  await t.test('returns empty summary for zero matches and validates dataset type', () => {
    const empty = TelemetryQueryEngine.execute(dataset, { deviceId: 'non_existent' });
    assert.strictEqual(empty.totalMatched, 0);
    assert.strictEqual(empty.summary.avg, null);
    assert.throws(() => TelemetryQueryEngine.execute('invalid'), TypeError);
  });
});
