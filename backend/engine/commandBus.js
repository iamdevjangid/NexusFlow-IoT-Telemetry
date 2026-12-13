/**
 * NexusFlow Bi-Directional Edge Actuator Command Bus
 *
 * Manages downlink command dispatch to edge IoT gateways and field devices,
 * tracking lifecycle state transitions (PENDING -> ACKNOWLEDGED -> COMPLETED | FAILED | EXPIRED)
 * with TTL expiration and full audit history.
 */

const crypto = require('crypto');

class CommandBus {
  constructor(options = {}) {
    this.defaultTtlMs = options.defaultTtlMs || 60000;
    this.maxHistory = options.maxHistory || 300;
    this.commands = new Map(); // Map<commandId, CommandRecord>
    this.order = [];
  }

  dispatch({ deviceId, action, params = {}, ttlMs = this.defaultTtlMs, issuedBy = 'operator' }, now = Date.now()) {
    if (!deviceId || !action) {
      throw new Error('deviceId and action are required to dispatch an actuator command');
    }
    if (typeof ttlMs !== 'number' || ttlMs <= 0) {
      throw new TypeError('ttlMs must be a positive number');
    }

    const commandId = `CMD-${now}-${crypto.randomBytes(4).toString('hex')}`;
    const record = {
      commandId,
      deviceId,
      action,
      params,
      issuedBy,
      status: 'PENDING',
      createdAt: now,
      expiresAt: now + ttlMs,
      acknowledgedAt: null,
      completedAt: null,
      result: null
    };

    this.commands.set(commandId, record);
    this.order.push(commandId);
    if (this.order.length > this.maxHistory) {
      const oldestId = this.order.shift();
      this.commands.delete(oldestId);
    }

    return { ...record };
  }

  _pruneExpired(now = Date.now()) {
    for (const cmd of this.commands.values()) {
      if ((cmd.status === 'PENDING' || cmd.status === 'ACKNOWLEDGED') && now > cmd.expiresAt) {
        cmd.status = 'EXPIRED';
      }
    }
  }

  getPendingForDevice(deviceId, now = Date.now()) {
    this._pruneExpired(now);
    const pending = [];
    for (const cmd of this.commands.values()) {
      if (cmd.deviceId === deviceId && cmd.status === 'PENDING') {
        pending.push({ ...cmd });
      }
    }
    return pending;
  }

  acknowledge(commandId, { status = 'COMPLETED', result = null } = {}, now = Date.now()) {
    this._pruneExpired(now);
    const cmd = this.commands.get(commandId);
    if (!cmd) {
      throw new Error(`Command ${commandId} not found`);
    }
    if (cmd.status === 'EXPIRED') {
      throw new Error(`Command ${commandId} has expired`);
    }

    const normalized = status.toUpperCase();
    if (!['ACKNOWLEDGED', 'COMPLETED', 'FAILED'].includes(normalized)) {
      throw new Error(`Unsupported command acknowledgement status: ${status}`);
    }

    if (!cmd.acknowledgedAt) {
      cmd.acknowledgedAt = now;
    }
    cmd.status = normalized;
    if (normalized === 'COMPLETED' || normalized === 'FAILED') {
      cmd.completedAt = now;
      cmd.result = result;
    }

    return { ...cmd };
  }

  getHistory(deviceId = null, limit = 50, now = Date.now()) {
    this._pruneExpired(now);
    const all = Array.from(this.commands.values());
    const filtered = deviceId ? all.filter((c) => c.deviceId === deviceId) : all;
    return filtered.slice(-limit).reverse().map((c) => ({ ...c }));
  }
}

module.exports = { CommandBus };
