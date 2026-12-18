/**
 * NexusFlow Live Edge Mesh Topology & Reachability Graph Mapper
 *
 * Tracks directional edge gateway-to-sensor links, hop latencies, and performs
 * cycle-safe BFS reachability traversal for root-cause network partitioning checks.
 */

class TopologyMapper {
  constructor() {
    this.nodes = new Map(); // Map<nodeId, { id, role, metadata, updatedAt }>
    this.edges = new Map(); // Map<`${from}->${to}`, { from, to, latencyMs, status, updatedAt }>
  }

  upsertNode(id, role = 'sensor', metadata = {}) {
    if (!id || typeof id !== 'string') {
      throw new Error('Node id must be a non-empty string');
    }
    this.nodes.set(id, { id, role, metadata, updatedAt: Date.now() });
    return this.nodes.get(id);
  }

  linkNodes(from, to, { latencyMs = 1.0, status = 'UP' } = {}) {
    if (!from || !to) {
      throw new Error('Both source (from) and target (to) node IDs are required');
    }
    if (!this.nodes.has(from)) this.upsertNode(from, 'gateway');
    if (!this.nodes.has(to)) this.upsertNode(to, 'sensor');

    const key = `${from}->${to}`;
    this.edges.set(key, {
      from,
      to,
      latencyMs: Number(latencyMs),
      status: status.toUpperCase(),
      updatedAt: Date.now()
    });
    return this.edges.get(key);
  }

  /**
   * Cycle-safe BFS reachability from root gateway node across UP links
   */
  getReachableNodes(rootId) {
    if (!this.nodes.has(rootId)) return [];
    const visited = new Set([rootId]);
    const queue = [rootId];

    while (queue.length > 0) {
      const curr = queue.shift();
      for (const edge of this.edges.values()) {
        if (edge.from === curr && edge.status === 'UP' && !visited.has(edge.to)) {
          visited.add(edge.to);
          queue.push(edge.to);
        }
      }
    }

    return Array.from(visited);
  }

  exportGraph() {
    return {
      nodeCount: this.nodes.size,
      edgeCount: this.edges.size,
      nodes: Array.from(this.nodes.values()),
      edges: Array.from(this.edges.values())
    };
  }
}

module.exports = { TopologyMapper };
