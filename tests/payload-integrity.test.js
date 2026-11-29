const test = require('node:test');
const assert = require('node:assert');
const { PayloadIntegrityVerifier } = require('../backend/engine/payloadIntegrityVerifier');

test('PayloadIntegrityVerifier - cryptographic security and anti-replay', async (t) => {
  const verifier = new PayloadIntegrityVerifier({ toleranceMs: 5000 });

  await t.test('generates valid HMAC signature and verifies successfully', () => {
    const raw = {
      deviceId: 'turbofan_alpha',
      metric: 'vibration_rms',
      value: 12.45,
      timestamp: Date.now()
    };
    const signed = verifier.signPayload(raw);
    assert.ok(signed.signature, 'Signature field exists');
    assert.ok(signed.nonce, 'Nonce is generated');

    const result = verifier.verify(signed);
    assert.strictEqual(result.valid, true);
  });

  await t.test('detects and rejects tampered payload values', () => {
    const raw = {
      deviceId: 'inverter_beta',
      metric: 'grid_frequency',
      value: 49.85,
      timestamp: Date.now()
    };
    const signed = verifier.signPayload(raw);
    signed.value = 55.00; // Tampered by adversary

    const result = verifier.verify(signed);
    assert.strictEqual(result.valid, false);
    assert.strictEqual(result.reason, 'SIGNATURE_MISMATCH');
  });

  await t.test('rejects replayed payloads with identical nonces', () => {
    const raw = {
      deviceId: 'cold_storage_gamma',
      metric: 'storage_temp',
      value: -18.2,
      timestamp: Date.now(),
      nonce: 'nonce_unique_12345'
    };
    const signed = verifier.signPayload(raw);

    const first = verifier.verify(signed);
    assert.strictEqual(first.valid, true);

    // Second ingestion with same nonce (Replay Attack)
    const second = verifier.verify(signed);
    assert.strictEqual(second.valid, false);
    assert.strictEqual(second.reason, 'REPLAY_ATTACK_DETECTED');
  });

  await t.test('rejects stale payloads outside the timestamp sliding window', () => {
    const staleTime = Date.now() - 60000; // 60s in the past (tolerance is 5s)
    const raw = {
      deviceId: 'turbofan_alpha',
      metric: 'exhaust_temp',
      value: 650.0,
      timestamp: staleTime
    };
    const signed = verifier.signPayload(raw);
    const result = verifier.verify(signed);
    assert.strictEqual(result.valid, false);
    assert.strictEqual(result.reason, 'TIMESTAMP_OUT_OF_WINDOW');
  });

  await t.test('supports secret key rotation and key revocation', () => {
    verifier.registerKey('key_v2_rotation', 'secret_secondary_2026');
    const raw = {
      deviceId: 'edge_gateway_host_pc',
      metric: 'host_cpu_utilization',
      value: 42.0,
      timestamp: Date.now()
    };
    const signed = verifier.signPayload(raw, 'key_v2_rotation');
    assert.strictEqual(verifier.verify(signed).valid, true);

    verifier.revokeKey('key_v2_rotation');
    const revokedCheck = verifier.verify(signed);
    assert.strictEqual(revokedCheck.valid, false);
    assert.strictEqual(revokedCheck.reason, 'UNKNOWN_OR_REVOKED_KEY');
  });
});
