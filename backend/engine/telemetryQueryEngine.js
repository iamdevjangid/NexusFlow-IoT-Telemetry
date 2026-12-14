/**
 * NexusFlow Structured Time-Series Query & Cross-Filter Engine
 *
 * Queries buffered telemetry samples using multi-criteria predicates
 * (deviceId, metric, time boundaries, value bounds), deterministic sorting,
 * pagination limits, and inline percentile/range aggregations.
 */

class TelemetryQueryEngine {
  static execute(samples, criteria = {}) {
    if (!Array.isArray(samples)) {
      throw new TypeError('samples must be an array');
    }

    const {
      deviceId = null,
      metric = null,
      startTime = null,
      endTime = null,
      minValue = null,
      maxValue = null,
      sortOrder = 'desc',
      limit = 100
    } = criteria;

    let filtered = samples.filter((s) => {
      if (deviceId && s.deviceId !== deviceId) return false;
      if (metric && s.metric !== metric) return false;
      if (typeof startTime === 'number' && s.timestamp < startTime) return false;
      if (typeof endTime === 'number' && s.timestamp > endTime) return false;
      if (typeof minValue === 'number' && s.value < minValue) return false;
      if (typeof maxValue === 'number' && s.value > maxValue) return false;
      return true;
    });

    filtered.sort((a, b) => (sortOrder === 'asc' ? a.timestamp - b.timestamp : b.timestamp - a.timestamp));

    const summary = TelemetryQueryEngine._summarize(filtered);
    const clampedLimit = Math.max(1, Math.min(1000, parseInt(limit, 10) || 100));
    const records = filtered.slice(0, clampedLimit);

    return {
      totalMatched: filtered.length,
      returnedCount: records.length,
      summary,
      records
    };
  }

  static _summarize(rows) {
    const numericVals = rows
      .map((r) => r.value)
      .filter((v) => typeof v === 'number' && !Number.isNaN(v))
      .sort((a, b) => a - b);

    if (numericVals.length === 0) {
      return { count: 0, min: null, max: null, avg: null, p95: null };
    }

    const sum = numericVals.reduce((acc, v) => acc + v, 0);
    const p95Idx = Math.max(0, Math.min(numericVals.length - 1, Math.ceil(0.95 * numericVals.length) - 1));

    return {
      count: numericVals.length,
      min: numericVals[0],
      max: numericVals[numericVals.length - 1],
      avg: parseFloat((sum / numericVals.length).toFixed(4)),
      p95: numericVals[p95Idx]
    };
  }
}

module.exports = { TelemetryQueryEngine };
