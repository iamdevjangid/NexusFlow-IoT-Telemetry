/**
 * NexusFlow Time-Series Retention, TTL & Archival Rollup Policy Manager
 *
 * Manages per-metric retention windows, compacts expired high-frequency telemetry
 * into hourly/bucketed statistical summaries (min, max, avg, count), and tracks
 * memory compaction sweeps across long-running edge deployments.
 */

class RetentionPolicyManager {
  constructor(options = {}) {
    this.defaultHotTtlMs = options.defaultHotTtlMs || 3600000; // 1 hour default hot retention
    this.policies = new Map(); // Map<metric, { hotTtlMs, rollupBucketMs, archiveExpired }>
    this.archivedRollups = [];
    this.sweepStats = {
      totalSweeps: 0,
      totalExpiredCompacted: 0,
      totalPurgedRaw: 0,
      lastSweepAt: null
    };
  }

  setPolicy(metric, { hotTtlMs, rollupBucketMs = 60000, archiveExpired = true } = {}) {
    if (!metric || typeof hotTtlMs !== 'number' || hotTtlMs <= 0) {
      throw new Error('metric and positive numeric hotTtlMs are required');
    }
    const policy = {
      metric,
      hotTtlMs,
      rollupBucketMs,
      archiveExpired: Boolean(archiveExpired),
      updatedAt: Date.now()
    };
    this.policies.set(metric, policy);
    return policy;
  }

  getPolicy(metric) {
    return this.policies.get(metric) || {
      metric,
      hotTtlMs: this.defaultHotTtlMs,
      rollupBucketMs: 60000,
      archiveExpired: true
    };
  }

  /**
   * Partition samples into retained hot samples vs compacted archival rollups
   */
  applySweep(samples, now = Date.now()) {
    if (!Array.isArray(samples)) {
      throw new TypeError('samples must be an array');
    }

    const retained = [];
    const expiredGroups = new Map(); // Map<`${metric}:${bucketStart}`, { deviceId, metric, bucketStart, values }>

    for (const s of samples) {
      const policy = this.getPolicy(s.metric);
      const ageMs = now - (s.timestamp || 0);

      if (ageMs <= policy.hotTtlMs) {
        retained.push(s);
      } else {
        this.sweepStats.totalPurgedRaw++;
        if (policy.archiveExpired && typeof s.value === 'number') {
          const bucketStart = Math.floor(s.timestamp / policy.rollupBucketMs) * policy.rollupBucketMs;
          const groupKey = `${s.deviceId || '*'}:${s.metric}:${bucketStart}`;
          if (!expiredGroups.has(groupKey)) {
            expiredGroups.set(groupKey, {
              deviceId: s.deviceId || '*',
              metric: s.metric,
              bucketStart,
              values: []
            });
          }
          expiredGroups.get(groupKey).values.push(s.value);
        }
      }
    }

    const newRollups = [];
    for (const grp of expiredGroups.values()) {
      const count = grp.values.length;
      const sum = grp.values.reduce((acc, v) => acc + v, 0);
      const rollup = {
        deviceId: grp.deviceId,
        metric: grp.metric,
        bucketStart: grp.bucketStart,
        count,
        min: Math.min(...grp.values),
        max: Math.max(...grp.values),
        avg: parseFloat((sum / count).toFixed(4))
      };
      newRollups.push(rollup);
      this.archivedRollups.push(rollup);
      this.sweepStats.totalExpiredCompacted += count;
    }

    this.sweepStats.totalSweeps++;
    this.sweepStats.lastSweepAt = now;

    return {
      retainedCount: retained.length,
      purgedRawCount: samples.length - retained.length,
      rollupsCreated: newRollups.length,
      retained,
      rollups: newRollups
    };
  }

  listPolicies() {
    return Array.from(this.policies.values());
  }

  getStatus() {
    return {
      defaultHotTtlMs: this.defaultHotTtlMs,
      customPoliciesCount: this.policies.size,
      policies: this.listPolicies(),
      archivedRollupsCount: this.archivedRollups.length,
      sweepStats: { ...this.sweepStats }
    };
  }
}

module.exports = { RetentionPolicyManager };
