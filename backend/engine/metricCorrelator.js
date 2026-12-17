/**
 * NexusFlow Cross-Metric Pearson Correlation Engine
 *
 * Computes pairwise Pearson correlation coefficients r in [-1, 1] across two
 * buffered telemetry streams for the same asset, enabling automated root-cause
 * coupling analysis (e.g., core_rpm vs exhaust_temp, vibration_rms vs cpu_load).
 */

class MetricCorrelator {
  static pearson(seriesA, seriesB) {
    if (!Array.isArray(seriesA) || !Array.isArray(seriesB)) {
      throw new TypeError('seriesA and seriesB must be arrays');
    }
    const n = Math.min(seriesA.length, seriesB.length);
    if (n < 3) {
      return { sampleSize: n, correlation: null, strength: 'INSUFFICIENT_DATA' };
    }

    const a = seriesA.slice(-n);
    const b = seriesB.slice(-n);

    const meanA = a.reduce((s, v) => s + v, 0) / n;
    const meanB = b.reduce((s, v) => s + v, 0) / n;

    let num = 0;
    let denA = 0;
    let denB = 0;
    for (let i = 0; i < n; i++) {
      const da = a[i] - meanA;
      const db = b[i] - meanB;
      num += da * db;
      denA += da * da;
      denB += db * db;
    }

    const denom = Math.sqrt(denA * denB);
    if (denom === 0) {
      return { sampleSize: n, correlation: 0, strength: 'NO_VARIANCE' };
    }

    const r = parseFloat(Math.max(-1, Math.min(1, num / denom)).toFixed(4));
    const absR = Math.abs(r);
    let strength = 'NEGLIGIBLE';
    if (absR >= 0.75) strength = r > 0 ? 'STRONG_POSITIVE' : 'STRONG_NEGATIVE';
    else if (absR >= 0.4) strength = r > 0 ? 'MODERATE_POSITIVE' : 'MODERATE_NEGATIVE';
    else if (absR >= 0.2) strength = r > 0 ? 'WEAK_POSITIVE' : 'WEAK_NEGATIVE';

    return { sampleSize: n, correlation: r, strength };
  }
}

module.exports = { MetricCorrelator };
