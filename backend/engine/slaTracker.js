/**
 * NexusFlow SLA Availability & Latency Percentile Tracker
 *
 * Computes rolling p50, p95, and p99 pipeline/HTTP latency percentiles,
 * tracks availability ratio, and monitors SLO error-budget consumption.
 */

class SlaTracker {
  constructor(options = {}) {
    this.targetSloAvailability = options.targetSloAvailability || 0.999; // 99.9% SLO
    this.latencyThresholdMs = options.latencyThresholdMs || 50.0;
    this.maxSamples = options.maxSamples || 500;
    this.latenciesMs = [];
    this.totalRequests = 0;
    this.failedRequests = 0;
  }

  recordLatency(durationMs, isSuccess = true) {
    if (typeof durationMs !== 'number' || Number.isNaN(durationMs) || durationMs < 0) {
      throw new TypeError('durationMs must be a non-negative number');
    }

    this.totalRequests++;
    if (!isSuccess) {
      this.failedRequests++;
    }

    this.latenciesMs.push(durationMs);
    if (this.latenciesMs.length > this.maxSamples) {
      this.latenciesMs.shift();
    }
  }

  _percentile(sorted, p) {
    if (sorted.length === 0) return 0;
    const idx = Math.ceil((p / 100) * sorted.length) - 1;
    return parseFloat(sorted[Math.max(0, Math.min(sorted.length - 1, idx))].toFixed(3));
  }

  getSlaReport() {
    const sorted = [...this.latenciesMs].sort((a, b) => a - b);
    const availability = this.totalRequests === 0
      ? 1.0
      : (this.totalRequests - this.failedRequests) / this.totalRequests;

    const allowedErrorBudget = 1.0 - this.targetSloAvailability;
    const actualErrorRatio = 1.0 - availability;
    const errorBudgetConsumedPct = allowedErrorBudget > 0
      ? parseFloat(Math.min(100, (actualErrorRatio / allowedErrorBudget) * 100).toFixed(2))
      : 0;

    const p95 = this._percentile(sorted, 95);
    const p99 = this._percentile(sorted, 99);

    return {
      totalRequests: this.totalRequests,
      failedRequests: this.failedRequests,
      availabilityPct: parseFloat((availability * 100).toFixed(4)),
      targetSloPct: parseFloat((this.targetSloAvailability * 100).toFixed(2)),
      errorBudgetConsumedPct,
      latencyMs: {
        p50: this._percentile(sorted, 50),
        p95,
        p99,
        max: sorted.length > 0 ? parseFloat(sorted[sorted.length - 1].toFixed(3)) : 0
      },
      sloStatus: availability >= this.targetSloAvailability && p95 <= this.latencyThresholdMs
        ? 'HEALTHY'
        : 'AT_RISK'
    };
  }

  reset() {
    this.latenciesMs = [];
    this.totalRequests = 0;
    this.failedRequests = 0;
  }
}

module.exports = { SlaTracker };
