/**
 * NexusFlow Edge Security & Cryptographic Payload Integrity Verifier
 * 
 * Provides end-to-end telemetry authenticity, tamper resistance, and anti-replay protection:
 * - HMAC-SHA256 cryptographic signature generation and constant-time verification
 * - Nonce cache to detect and reject telemetry replay attacks
 * - Monotonic timestamp clock drift validation (sliding acceptance window)
 * - KeyRing manager supporting multi-tenant secret keys and seamless key rotation
 */

const crypto = require('crypto');

class PayloadIntegrityVerifier {
  constructor(options = {}) {
    this.toleranceMs = options.toleranceMs || 30000; // 30-second clock drift tolerance
    this.nonceCacheLimit = options.nonceCacheLimit || 5000;
    this.keyRing = new Map(); // Map<keyId, secretKey>
    this.seenNonces = new Set(); // Set of `${deviceId}:${nonce}`
    this.nonceTimestamps = []; // Array<{ key, timestamp }> for TTL pruning

    // Default development secret
    this.registerKey('default_key', options.defaultSecret || 'nexusflow_industrial_edge_secret_key_2026');
  }

  /**
   * Register or rotate a shared HMAC secret key
   */
  registerKey(keyId, secret) {
    if (!keyId || !secret) {
      throw new Error('Key ID and Secret must be non-empty strings');
    }
    this.keyRing.set(keyId, secret);
  }

  /**
   * Revoke an expired secret key
   */
  revokeKey(keyId) {
    return this.keyRing.delete(keyId);
  }

  /**
   * Canonicalize payload for deterministic hashing
   */
  _canonicalizePayload(payload) {
    const { deviceId, metric, value, timestamp, nonce } = payload;
    return `${deviceId}|${metric}|${Number(value).toFixed(4)}|${timestamp}|${nonce || ''}`;
  }

  /**
   * Sign a telemetry payload with HMAC-SHA256
   */
  signPayload(payload, keyId = 'default_key') {
    const secret = this.keyRing.get(keyId);
    if (!secret) {
      throw new Error(`Key ID '${keyId}' not found in KeyRing`);
    }

    const nonce = payload.nonce || crypto.randomBytes(8).toString('hex');
    const timestamp = payload.timestamp || Date.now();
    const payloadWithMeta = { ...payload, nonce, timestamp, keyId };
    const canonical = this._canonicalizePayload(payloadWithMeta);

    const signature = crypto
      .createHmac('sha256', secret)
      .update(canonical)
      .digest('hex');

    return {
      ...payloadWithMeta,
      signature
    };
  }

  /**
   * Verify authenticity, signature, timestamp freshness, and nonce uniqueness
   * Returns: { valid: boolean, reason?: string }
   */
  verify(signedPayload) {
    if (!signedPayload || typeof signedPayload !== 'object') {
      return { valid: false, reason: 'INVALID_PAYLOAD_STRUCTURE' };
    }

    const { deviceId, signature, keyId = 'default_key', timestamp, nonce } = signedPayload;

    if (!deviceId || !signature || !timestamp) {
      return { valid: false, reason: 'MISSING_SECURITY_HEADERS' };
    }

    // 1. Secret Key Lookup
    const secret = this.keyRing.get(keyId);
    if (!secret) {
      return { valid: false, reason: 'UNKNOWN_OR_REVOKED_KEY' };
    }

    // 2. Clock Drift & Window Validation
    const now = Date.now();
    const drift = Math.abs(now - timestamp);
    if (drift > this.toleranceMs) {
      return { valid: false, reason: 'TIMESTAMP_OUT_OF_WINDOW', driftMs: drift };
    }

    // 3. Nonce Replay Check
    if (nonce) {
      const nonceKey = `${deviceId}:${nonce}`;
      if (this.seenNonces.has(nonceKey)) {
        return { valid: false, reason: 'REPLAY_ATTACK_DETECTED' };
      }
      this._recordNonce(nonceKey, now);
    }

    // 4. Constant-Time Signature Comparison
    const canonical = this._canonicalizePayload(signedPayload);
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(canonical)
      .digest('hex');

    const sigBuffer = Buffer.from(signature, 'hex');
    const expectedBuffer = Buffer.from(expectedSig, 'hex');

    if (sigBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
      return { valid: false, reason: 'SIGNATURE_MISMATCH' };
    }

    return { valid: true };
  }

  _recordNonce(nonceKey, now) {
    this.seenNonces.add(nonceKey);
    this.nonceTimestamps.push({ key: nonceKey, timestamp: now });

    if (this.seenNonces.size > this.nonceCacheLimit) {
      this._pruneNonces(now);
    }
  }

  _pruneNonces(now) {
    const cutoff = now - this.toleranceMs;
    while (this.nonceTimestamps.length > 0 && this.nonceTimestamps[0].timestamp < cutoff) {
      const oldest = this.nonceTimestamps.shift();
      this.seenNonces.delete(oldest.key);
    }
  }

  clear() {
    this.seenNonces.clear();
    this.nonceTimestamps = [];
  }
}

module.exports = { PayloadIntegrityVerifier };
