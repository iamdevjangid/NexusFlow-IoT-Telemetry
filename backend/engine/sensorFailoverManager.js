class SensorFailoverManager {
  constructor() {
    this.pairs = new Map();
  }

  registerPair(config) {
    if (!config || typeof config !== 'object') {
      throw new Error('Failover pair config must be an object');
    }
    const {
      groupId,
      primaryDeviceId,
      backupDeviceId,
      metric,
      staleTimeoutMs = 15000
    } = config;

    if (!groupId || typeof groupId !== 'string' || !groupId.trim()) {
      throw new Error('groupId must be a non-empty string');
    }
    if (!primaryDeviceId || !backupDeviceId || primaryDeviceId === backupDeviceId) {
      throw new Error('primaryDeviceId and backupDeviceId must be distinct non-empty strings');
    }
    if (!metric || typeof metric !== 'string' || !metric.trim()) {
      throw new Error('metric must be a non-empty string');
    }
    const timeout = Number(staleTimeoutMs);
    if (!Number.isFinite(timeout) || timeout <= 0) {
      throw new Error('staleTimeoutMs must be a positive number');
    }

    const pair = {
      groupId: groupId.trim(),
      primaryDeviceId: String(primaryDeviceId).trim(),
      backupDeviceId: String(backupDeviceId).trim(),
      metric: metric.trim(),
      staleTimeoutMs: timeout,
      mode: 'PRIMARY',
      activeDeviceId: String(primaryDeviceId).trim(),
      primary: { lastSeenAt: null, lastValue: null },
      backup: { lastSeenAt: null, lastValue: null },
      transitions: []
    };

    this.pairs.set(pair.groupId, pair);
    return pair;
  }

  recordReading(deviceId, metric, value, timestamp = Date.now()) {
    const numVal = Number(value);
    if (!Number.isFinite(numVal)) return;

    for (const pair of this.pairs.values()) {
      if (pair.metric !== metric) continue;
      if (pair.primaryDeviceId === deviceId) {
        pair.primary.lastSeenAt = timestamp;
        pair.primary.lastValue = numVal;
      } else if (pair.backupDeviceId === deviceId) {
        pair.backup.lastSeenAt = timestamp;
        pair.backup.lastValue = numVal;
      }
    }
  }

  evaluateFailover(now = Date.now()) {
    const switched = [];

    for (const pair of this.pairs.values()) {
      const primaryStale =
        pair.primary.lastSeenAt !== null && now - pair.primary.lastSeenAt > pair.staleTimeoutMs;
      const backupFresh =
        pair.backup.lastSeenAt !== null && now - pair.backup.lastSeenAt <= pair.staleTimeoutMs;

      if (pair.mode === 'PRIMARY' && primaryStale) {
        if (backupFresh) {
          pair.mode = 'FAILOVER_BACKUP';
          pair.activeDeviceId = pair.backupDeviceId;
          const event = {
            groupId: pair.groupId,
            fromDeviceId: pair.primaryDeviceId,
            toDeviceId: pair.backupDeviceId,
            mode: pair.mode,
            reason: 'PRIMARY_STALE_BACKUP_HEALTHY',
            at: now
          };
          pair.transitions.push(event);
          switched.push(event);
        } else {
          pair.mode = 'DEGRADED_NO_QUORUM';
          const event = {
            groupId: pair.groupId,
            fromDeviceId: pair.primaryDeviceId,
            toDeviceId: null,
            mode: pair.mode,
            reason: 'PRIMARY_AND_BACKUP_UNAVAILABLE',
            at: now
          };
          pair.transitions.push(event);
          switched.push(event);
        }
      }
    }

    return { evaluatedCount: this.pairs.size, transitions: switched };
  }

  restorePrimary(groupId, now = Date.now()) {
    const pair = this.pairs.get(groupId);
    if (!pair) {
      throw new Error(`Failover group ${groupId} not found`);
    }
    const prevMode = pair.mode;
    const prevDevice = pair.activeDeviceId;
    pair.mode = 'PRIMARY';
    pair.activeDeviceId = pair.primaryDeviceId;
    if (prevMode !== 'PRIMARY') {
      pair.transitions.push({
        groupId: pair.groupId,
        fromDeviceId: prevDevice,
        toDeviceId: pair.primaryDeviceId,
        mode: 'PRIMARY',
        reason: 'OPERATOR_FAILBACK',
        at: now
      });
    }
    return pair;
  }

  getStatus() {
    const list = Array.from(this.pairs.values()).map((pair) => {
      const effectiveValue =
        pair.activeDeviceId === pair.backupDeviceId ? pair.backup.lastValue : pair.primary.lastValue;
      return {
        groupId: pair.groupId,
        metric: pair.metric,
        mode: pair.mode,
        activeDeviceId: pair.activeDeviceId,
        effectiveValue,
        primaryDeviceId: pair.primaryDeviceId,
        backupDeviceId: pair.backupDeviceId,
        staleTimeoutMs: pair.staleTimeoutMs,
        transitionsCount: pair.transitions.length,
        transitions: pair.transitions
      };
    });

    return {
      pairsCount: list.length,
      failoverActiveCount: list.filter((p) => p.mode === 'FAILOVER_BACKUP').length,
      degradedCount: list.filter((p) => p.mode === 'DEGRADED_NO_QUORUM').length,
      pairs: list
    };
  }
}

module.exports = { SensorFailoverManager };
