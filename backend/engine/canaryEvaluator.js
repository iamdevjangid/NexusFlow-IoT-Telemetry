/**
 * NexusFlow Rule Policy Shadow & Canary Evaluator
 *
 * Evaluates candidate threshold rules in non-intrusive shadow mode against live
 * telemetry streams without emitting production alerts, tracking trigger rates
 * so operators can verify rules before promoting them to production.
 */

class CanaryEvaluator {
  constructor() {
    this.canaries = new Map(); // Map<id, { id, metric, operator, threshold, evaluations, hits, lastHitAt }>
  }

  registerCanary({ id, metric, operator = '>', threshold }) {
    if (!id || !metric || typeof threshold !== 'number' || Number.isNaN(threshold)) {
      throw new Error('id, metric, and numeric threshold are required');
    }
    if (!['>', '>=', '<', '<=', '=='].includes(operator)) {
      throw new Error(`Unsupported operator: ${operator}`);
    }

    const entry = {
      id,
      metric,
      operator,
      threshold,
      evaluations: 0,
      hits: 0,
      lastHitAt: null,
      createdAt: Date.now()
    };
    this.canaries.set(id, entry);
    return { ...entry };
  }

  removeCanary(id) {
    return this.canaries.delete(id);
  }

  _compare(value, operator, threshold) {
    switch (operator) {
      case '>': return value > threshold;
      case '>=': return value >= threshold;
      case '<': return value < threshold;
      case '<=': return value <= threshold;
      case '==': return value === threshold;
      default: return false;
    }
  }

  evaluateShadow(metric, value, timestamp = Date.now()) {
    if (typeof value !== 'number' || Number.isNaN(value)) return [];
    const triggered = [];

    for (const c of this.canaries.values()) {
      if (c.metric !== metric) continue;
      c.evaluations++;
      if (this._compare(value, c.operator, c.threshold)) {
        c.hits++;
        c.lastHitAt = timestamp;
        triggered.push(c.id);
      }
    }
    return triggered;
  }

  getSummary() {
    return Array.from(this.canaries.values()).map((c) => ({
      ...c,
      hitRatePct: c.evaluations > 0 ? parseFloat(((c.hits / c.evaluations) * 100).toFixed(2)) : 0
    }));
  }
}

module.exports = { CanaryEvaluator };
