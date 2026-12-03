/**
 * NexusFlow Maintenance Window & Alert Suppression Scheduler
 *
 * Manages planned downtime windows for industrial edge nodes and fleet clusters,
 * automatically tagging/suppressing routine alerts during scheduled maintenance
 * while preserving a full audit trail.
 */

class MaintenanceScheduler {
  constructor() {
    this.windows = new Map(); // Map<windowId, MaintenanceWindow>
    this.suppressedAudit = [];
    this.maxAuditEntries = 200;
  }

  /**
   * Schedule a maintenance window for a device (or '*' for fleet-wide)
   */
  scheduleWindow({ id, deviceId = '*', reason = 'Planned calibration/service', startTime, endTime, suppressCritical = false }) {
    if (!id || typeof startTime !== 'number' || typeof endTime !== 'number') {
      throw new Error('id, numeric startTime, and numeric endTime are required');
    }
    if (endTime <= startTime) {
      throw new Error('endTime must be strictly greater than startTime');
    }

    const windowDef = {
      id,
      deviceId,
      reason,
      startTime,
      endTime,
      suppressCritical: Boolean(suppressCritical),
      createdAt: Date.now(),
      cancelled: false
    };
    this.windows.set(id, windowDef);
    return windowDef;
  }

  cancelWindow(id) {
    const win = this.windows.get(id);
    if (!win) return false;
    win.cancelled = true;
    return true;
  }

  /**
   * Determine if a device is currently inside an active maintenance window
   */
  isUnderMaintenance(deviceId, timestamp = Date.now()) {
    for (const win of this.windows.values()) {
      if (win.cancelled) continue;
      if (timestamp >= win.startTime && timestamp <= win.endTime) {
        if (win.deviceId === '*' || win.deviceId === deviceId) {
          return win;
        }
      }
    }
    return null;
  }

  /**
   * Evaluate whether an alert should be suppressed due to maintenance policy
   */
  evaluateSuppression(alert, timestamp = Date.now()) {
    const win = this.isUnderMaintenance(alert.deviceId, timestamp);
    if (!win) {
      return { suppressed: false, windowId: null };
    }

    if (alert.severity === 'CRITICAL' && !win.suppressCritical) {
      return { suppressed: false, windowId: win.id, note: 'Critical severity bypasses maintenance suppression' };
    }

    this.suppressedAudit.push({
      windowId: win.id,
      deviceId: alert.deviceId,
      ruleId: alert.ruleId,
      severity: alert.severity,
      suppressedAt: timestamp
    });
    if (this.suppressedAudit.length > this.maxAuditEntries) {
      this.suppressedAudit.shift();
    }

    return { suppressed: true, windowId: win.id, reason: win.reason };
  }

  getActiveWindows(timestamp = Date.now()) {
    const active = [];
    for (const win of this.windows.values()) {
      if (!win.cancelled && timestamp <= win.endTime) {
        active.push({
          ...win,
          isCurrentlyActive: timestamp >= win.startTime && timestamp <= win.endTime
        });
      }
    }
    return active;
  }

  getSuppressedAudit(limit = 50) {
    return this.suppressedAudit.slice(-limit).reverse();
  }
}

module.exports = { MaintenanceScheduler };
