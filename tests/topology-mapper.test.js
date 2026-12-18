const test = require('node:test');
const assert = require('node:assert');
const { TopologyMapper } = require('../backend/engine/topologyMapper');

test('TopologyMapper - edge mesh topology and BFS reachability', async (t) => {
  await t.test('discovers nodes, maps links, and traverses active UP edges', () => {
    const topo = new TopologyMapper();
    topo.upsertNode('edge_gateway_host_pc', 'gateway');
    topo.linkNodes('edge_gateway_host_pc', 'turbofan_alpha', { latencyMs: 1.2, status: 'UP' });
    topo.linkNodes('edge_gateway_host_pc', 'inverter_beta', { latencyMs: 1.8, status: 'DOWN' });
    topo.linkNodes('turbofan_alpha', 'bearing_sensor_01', { latencyMs: 0.4, status: 'UP' });

    const reachable = topo.getReachableNodes('edge_gateway_host_pc');
    assert.deepStrictEqual(reachable.sort(), ['bearing_sensor_01', 'edge_gateway_host_pc', 'turbofan_alpha']);

    const graph = topo.exportGraph();
    assert.strictEqual(graph.nodeCount, 4);
    assert.strictEqual(graph.edgeCount, 3);
  });

  await t.test('handles cyclic mesh graphs safely without infinite loops', () => {
    const topo = new TopologyMapper();
    topo.linkNodes('A', 'B', { status: 'UP' });
    topo.linkNodes('B', 'A', { status: 'UP' });
    assert.deepStrictEqual(topo.getReachableNodes('A').sort(), ['A', 'B']);
    assert.throws(() => topo.upsertNode(''), Error);
  });
});
