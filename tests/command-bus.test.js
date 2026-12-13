const test = require('node:test');
const assert = require('node:assert');
const { CommandBus } = require('../backend/engine/commandBus');

test('CommandBus - downlink edge actuator dispatch and acknowledgement lifecycle', async (t) => {
  await t.test('dispatches pending commands, allows device polling, and transitions to COMPLETED', () => {
    const bus = new CommandBus({ defaultTtlMs: 30000 });
    const cmd = bus.dispatch(
      { deviceId: 'cold_storage_gamma', action: 'SET_COMPRESSOR_TARGET', params: { tempC: -22.0 } },
      10000
    );

    assert.strictEqual(cmd.status, 'PENDING');
    const pending = bus.getPendingForDevice('cold_storage_gamma', 12000);
    assert.strictEqual(pending.length, 1);
    assert.strictEqual(pending[0].commandId, cmd.commandId);

    const acked = bus.acknowledge(cmd.commandId, { status: 'ACKNOWLEDGED' }, 13000);
    assert.strictEqual(acked.status, 'ACKNOWLEDGED');
    assert.strictEqual(bus.getPendingForDevice('cold_storage_gamma', 13500).length, 0);

    const completed = bus.acknowledge(cmd.commandId, { status: 'COMPLETED', result: { appliedTemp: -22.0 } }, 15000);
    assert.strictEqual(completed.status, 'COMPLETED');
    assert.deepStrictEqual(completed.result, { appliedTemp: -22.0 });
  });

  await t.test('expires unacknowledged commands past TTL and blocks late completion', () => {
    const bus = new CommandBus({ defaultTtlMs: 5000 });
    const cmd = bus.dispatch({ deviceId: 'turbofan_alpha', action: 'THROTTLE_IDLE' }, 1000);

    assert.strictEqual(bus.getPendingForDevice('turbofan_alpha', 10000).length, 0);
    assert.throws(() => bus.acknowledge(cmd.commandId, { status: 'COMPLETED' }, 10000), Error);

    const hist = bus.getHistory('turbofan_alpha', 10, 10000);
    assert.strictEqual(hist[0].status, 'EXPIRED');
  });

  await t.test('rejects invalid command payloads', () => {
    const bus = new CommandBus();
    assert.throws(() => bus.dispatch({ deviceId: 'dev1' }), Error);
    assert.throws(() => bus.dispatch({ deviceId: 'dev1', action: 'PING', ttlMs: -1 }), TypeError);
  });
});
