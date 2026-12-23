class AlertEscalationEngine {
  constructor(options = {}) {
    this.tiers = [];
    this.incidents = new Map();
    const defaultTiers = options.tiers || [
      { tierName: 'L1_OPERATOR', afterMs: 60000, channel: 'ops-console' },
      { tierName: 'L2_SRE', afterMs: 180000, channel: 'pagerduty-sre' },
      { tierName: 'L3_SAFETY_DIRECTOR', afterMs: 360000, channel: 'executive-sms' }
    ];
    this.setPolicy(defaultTiers);
  }

  setPolicy(tiers) {
    if (!Array.isArray(tiers) || tiers.length === 0) {
      throw new Error('Escalation policy requires a non-empty array of tiers');
    }
    const normalized = tiers.map((t) => {
      if (!t || typeof t.tierName !== 'string' || !t.tierName.trim()) {
        throw new Error('Each escalation tier must define a non-empty tierName');
      }
      const afterMs = Number(t.afterMs);
      if (!Number.isFinite(afterMs) || afterMs < 0) {
        throw new Error('Each escalation tier must define a non-negative numeric afterMs');
      }
      return {
        tierName: t.tierName.trim(),
        afterMs,
        channel: typeof t.channel === 'string' && t.channel.trim() ? t.channel.trim() : 'ops-console'
      };
    });
    normalized.sort((a, b) => a.afterMs - b.afterMs);
    this.tiers = normalized;
    return this.tiers;
  }

  trackAlert(alert, now = Date.now()) {
    if (!alert || typeof alert !== 'object') {
      throw new Error('Alert payload must be an object');
    }
    const deviceId = alert.deviceId ? String(alert.deviceId).trim() : '';
    const ruleId = alert.ruleId ? String(alert.ruleId).trim() : '';
    const alertId = alert.id ? String(alert.id).trim() : (deviceId && ruleId ? `${deviceId}::${ruleId}` : '');

    if (!alertId) {
      throw new Error('Alert must provide id or both deviceId and ruleId');
    }

    const existing = this.incidents.get(alertId);
    if (existing && existing.status === 'OPEN') {
      existing.lastSeenAt = now;
      existing.occurrences += 1;
      existing.severity = alert.severity || existing.severity;
      return existing;
    }

    const record = {
      alertId,
      deviceId: deviceId || 'unknown',
      ruleId: ruleId || 'unknown',
      severity: alert.severity || 'WARNING',
      message: alert.message || '',
      status: 'OPEN',
      openedAt: now,
      lastSeenAt: now,
      occurrences: 1,
      currentTierIndex: -1,
      currentTier: 'UNESCALATED',
      escalationHistory: [],
      acknowledgedBy: null,
      acknowledgedAt: null,
      ackNote: null,
      resolvedAt: null
    };

    this.incidents.set(alertId, record);
    return record;
  }

  evaluateEscalations(now = Date.now()) {
    const escalated = [];
    let evaluatedCount = 0;

    for (const incident of this.incidents.values()) {
      if (incident.status !== 'OPEN') {
        continue;
      }
      evaluatedCount += 1;
      const elapsedMs = Math.max(0, now - incident.openedAt);

      for (let i = incident.currentTierIndex + 1; i < this.tiers.length; i += 1) {
        const tier = this.tiers[i];
        if (elapsedMs >= tier.afterMs) {
          incident.currentTierIndex = i;
          incident.currentTier = tier.tierName;
          const transition = {
            alertId: incident.alertId,
            deviceId: incident.deviceId,
            ruleId: incident.ruleId,
            severity: incident.severity,
            tierName: tier.tierName,
            channel: tier.channel,
            elapsedMs,
            escalatedAt: now
          };
          incident.escalationHistory.push({
            tierName: tier.tierName,
            channel: tier.channel,
            escalatedAt: now
          });
          escalated.push(transition);
        }
      }
    }

    return { evaluatedCount, escalated };
  }

  acknowledgeAlert(alertId, operatorId = 'operator', note = '', now = Date.now()) {
    const key = typeof alertId === 'string' ? alertId.trim() : '';
    const incident = this.incidents.get(key);
    if (!incident) {
      throw new Error(`Incident ${alertId} not found`);
    }
    if (incident.status === 'RESOLVED') {
      throw new Error(`Incident ${alertId} is already resolved`);
    }
    incident.status = 'ACKNOWLEDGED';
    incident.acknowledgedBy = operatorId || 'operator';
    incident.acknowledgedAt = now;
    incident.ackNote = note || '';
    return incident;
  }

  resolveByDeviceRule(deviceId, ruleId, now = Date.now()) {
    const key = `${deviceId}::${ruleId}`;
    const resolved = [];
    for (const incident of this.incidents.values()) {
      if (
        incident.status !== 'RESOLVED' &&
        (incident.alertId === key || (incident.deviceId === deviceId && incident.ruleId === ruleId))
      ) {
        incident.status = 'RESOLVED';
        incident.resolvedAt = now;
        resolved.push(incident);
      }
    }
    return resolved;
  }

  getSummary(statusFilter = null) {
    const all = Array.from(this.incidents.values()).sort((a, b) => b.openedAt - a.openedAt);
    const normalizedFilter = statusFilter ? String(statusFilter).toUpperCase() : null;
    const filtered = normalizedFilter ? all.filter((i) => i.status === normalizedFilter) : all;

    return {
      tiers: this.tiers,
      counts: {
        total: all.length,
        open: all.filter((i) => i.status === 'OPEN').length,
        acknowledged: all.filter((i) => i.status === 'ACKNOWLEDGED').length,
        resolved: all.filter((i) => i.status === 'RESOLVED').length,
        escalated: all.filter((i) => i.currentTierIndex >= 0).length
      },
      incidents: filtered
    };
  }
}

module.exports = { AlertEscalationEngine };
