/**
 * NexusFlow Tamper-Evident Operational Audit Trail Ledger
 *
 * Maintains a SHA-256 hash-chained immutable ledger of critical system operations
 * (rule mutations, fault injections, maintenance windows, circuit breaker trips)
 * with cryptographic chain verification for regulatory compliance.
 */

const crypto = require('crypto');

class AuditTrailLogger {
  constructor(options = {}) {
    this.maxEntries = options.maxEntries || 500;
    this.entries = [];
    this.genesisHash = '0000000000000000000000000000000000000000000000000000000000000000';
  }

  _computeHash(index, timestamp, action, actor, metadata, prevHash) {
    const canonical = JSON.stringify({ index, timestamp, action, actor, metadata, prevHash });
    return crypto.createHash('sha256').update(canonical).digest('hex');
  }

  /**
   * Append a cryptographically chained operational audit record
   */
  record(action, actor = 'system', metadata = {}) {
    if (!action || typeof action !== 'string') {
      throw new Error('Audit action must be a non-empty string');
    }

    const index = this.entries.length === 0
      ? 0
      : this.entries[this.entries.length - 1].index + 1;
    const prevHash = this.entries.length === 0
      ? this.genesisHash
      : this.entries[this.entries.length - 1].hash;
    const timestamp = Date.now();
    const hash = this._computeHash(index, timestamp, action, actor, metadata, prevHash);

    const entry = {
      index,
      timestamp,
      action,
      actor,
      metadata,
      prevHash,
      hash
    };

    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }

    return entry;
  }

  /**
   * Verify cryptographic integrity across the entire retained chain
   */
  verifyChainIntegrity() {
    for (let i = 0; i < this.entries.length; i++) {
      const curr = this.entries[i];
      if (i > 0 && curr.prevHash !== this.entries[i - 1].hash) {
        return { valid: false, tamperedIndex: curr.index, reason: 'PREV_HASH_LINK_BROKEN' };
      }
      const expected = this._computeHash(
        curr.index,
        curr.timestamp,
        curr.action,
        curr.actor,
        curr.metadata,
        curr.prevHash
      );
      if (curr.hash !== expected) {
        return { valid: false, tamperedIndex: curr.index, reason: 'ENTRY_DIGEST_MISMATCH' };
      }
    }

    return {
      valid: true,
      verifiedCount: this.entries.length,
      headHash: this.entries.length > 0 ? this.entries[this.entries.length - 1].hash : this.genesisHash
    };
  }

  getTrail(limit = 50, actionFilter = null) {
    let list = this.entries;
    if (actionFilter) {
      list = list.filter((e) => e.action === actionFilter);
    }
    return list.slice(-limit).reverse();
  }
}

module.exports = { AuditTrailLogger };
