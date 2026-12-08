/**
 * NexusFlow Dynamic Baseline & Adaptive Threshold Advisor
 *
 * Uses online sample distribution (mean and standard deviation) across recent
 * telemetry windows to recommend statistically calibrated WARNING (+2.5σ)
 * and CRITICAL (+3.5σ) AST rule thresholds along with hysteresis deadbands.
 */

class ThresholdAdvisor {
  constructor(options = {}) {
    this.minSamples = options.minSamples || 10;
    this.maxHistory = options.maxHistory || 200;
    this.series = new Map(); // Map<`${deviceId}:${metric}`, number[]>
  }

  recordSample(deviceId, metric, value) {
    if (!deviceId || !metric || typeof value !== 'number' || Number.isNaN(value)) {
      return;
    }
    const key = `${deviceId}:${metric}`;
    if (!this.series.has(key)) {
      this.series.set(key, []);
    }
    const list = this.series.get(key);
    list.push(value);
    if (list.length > this.maxHistory) {
      list.shift();
    }
  }

  recommendThresholds(deviceId, metric) {
    const key = `${deviceId}:${metric}`;
    const values = this.series.get(key) || [];

    if (values.length < this.minSamples) {
      return {
        deviceId,
        metric,
        status: 'LEARNING',
        samplesCollected: values.length,
        minSamplesRequired: this.minSamples,
        recommendation: null
      };
    }

    const n = values.length;
    const mean = values.reduce((acc, v) => acc + v, 0) / n;
    const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1);
    const stddev = Math.sqrt(variance);
    const effectiveStd = Math.max(stddev, Math.abs(mean) * 0.02, 0.1);

    const upperWarning = parseFloat((mean + 2.5 * effectiveStd).toFixed(2));
    const upperCritical = parseFloat((mean + 3.5 * effectiveStd).toFixed(2));
    const lowerWarning = parseFloat((mean - 2.5 * effectiveStd).toFixed(2));
    const hysteresisDeadband = parseFloat(Math.max(0.2, effectiveStd * 0.75).toFixed(2));

    return {
      deviceId,
      metric,
      status: 'READY',
      samplesCollected: n,
      baseline: {
        mean: parseFloat(mean.toFixed(3)),
        stddev: parseFloat(stddev.toFixed(3)),
        min: Math.min(...values),
        max: Math.max(...values)
      },
      recommendation: {
        upperWarning,
        upperCritical,
        lowerWarning,
        hysteresisDeadband
      }
    };
  }

  getAllRecommendations() {
    const results = [];
    for (const key of this.series.keys()) {
      const [deviceId, metric] = key.split(':');
      results.push(this.recommendThresholds(deviceId, metric));
    }
    return results;
  }

  clear() {
    this.series.clear();
  }
}

module.exports = { ThresholdAdvisor };
