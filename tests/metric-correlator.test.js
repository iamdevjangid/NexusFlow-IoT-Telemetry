const test = require('node:test');
const assert = require('node:assert');
const { MetricCorrelator } = require('../backend/engine/metricCorrelator');

test('MetricCorrelator - Pearson correlation coefficient analysis', async (t) => {
  await t.test('detects strong positive and strong negative linear correlations', () => {
    const pos = MetricCorrelator.pearson([10, 20, 30, 40, 50], [100, 200, 300, 400, 500]);
    assert.strictEqual(pos.correlation, 1);
    assert.strictEqual(pos.strength, 'STRONG_POSITIVE');

    const neg = MetricCorrelator.pearson([1, 2, 3, 4, 5], [50, 40, 30, 20, 10]);
    assert.strictEqual(neg.correlation, -1);
    assert.strictEqual(neg.strength, 'STRONG_NEGATIVE');
  });

  await t.test('handles insufficient data and zero-variance streams cleanly', () => {
    assert.strictEqual(MetricCorrelator.pearson([1, 2], [3, 4]).strength, 'INSUFFICIENT_DATA');
    assert.strictEqual(MetricCorrelator.pearson([5, 5, 5, 5], [1, 2, 3, 4]).strength, 'NO_VARIANCE');
    assert.throws(() => MetricCorrelator.pearson('bad', []), TypeError);
  });
});
