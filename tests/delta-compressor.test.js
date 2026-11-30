const test = require('node:test');
const assert = require('node:assert');
const { DeltaCompressor } = require('../backend/engine/deltaCompressor');

test('DeltaCompressor - Gorilla-style time series compression', async (t) => {
  await t.test('handles empty and single-point edge cases gracefully', () => {
    assert.strictEqual(DeltaCompressor.compressSeries([]).compressedBytes, 0);
    const single = DeltaCompressor.compressSeries([{ timestamp: 1000, value: 42.0 }]);
    assert.strictEqual(single.originalBytes, 16);
    assert.strictEqual(single.ratio, 1.0);
  });

  await t.test('compresses steady periodic stream and achieves significant bandwidth savings', () => {
    // 50 periodic samples with 1000ms intervals and slow drift
    const points = [];
    for (let i = 0; i < 50; i++) {
      points.push({
        timestamp: 100000 + i * 1000,
        value: parseFloat((25.0 + Math.sin(i / 5.0) * 2.0).toFixed(4))
      });
    }

    const compressed = DeltaCompressor.compressSeries(points);
    assert.ok(compressed.savingsPct > 50, `Savings ${compressed.savingsPct}% should exceed 50%`);
    assert.ok(compressed.compressedBytes < compressed.originalBytes);

    // Decompress and verify lossless fidelity
    const restored = DeltaCompressor.decompressSeries(compressed.encoded);
    assert.strictEqual(restored.length, points.length);
    for (let i = 0; i < points.length; i++) {
      assert.strictEqual(restored[i].timestamp, points[i].timestamp);
      assert.ok(Math.abs(restored[i].value - points[i].value) < 0.0001);
    }
  });
});
