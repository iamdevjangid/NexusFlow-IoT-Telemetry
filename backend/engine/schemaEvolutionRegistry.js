/**
 * NexusFlow Telemetry Schema Evolution Registry
 *
 * Registers versioned metric schema contracts with physical range bounds,
 * enforces backward compatibility when evolving versions, and validates
 * incoming telemetry payloads against registered bounds.
 */

class SchemaEvolutionRegistry {
  constructor() {
    this.schemas = new Map(); // Map<metric, Array<SchemaVersion>>
  }

  registerSchema({
    metric,
    unit = '',
    minVal = -Infinity,
    maxVal = Infinity,
    requiredFields = ['deviceId', 'metric', 'value'],
    compatibility = 'BACKWARD'
  }) {
    if (!metric || typeof metric !== 'string') {
      throw new Error('metric must be a non-empty string');
    }
    if (typeof minVal !== 'number' || typeof maxVal !== 'number' || minVal > maxVal) {
      throw new Error('minVal and maxVal must form a valid numeric interval');
    }

    const versions = this.schemas.get(metric) || [];
    if (versions.length > 0) {
      const prev = versions[versions.length - 1];
      if (compatibility === 'BACKWARD') {
        // Backward compatibility forbids narrowing valid range or removing previously optional tolerance
        if (minVal > prev.minVal || maxVal < prev.maxVal) {
          throw new Error(`Breaking range change on '${metric}': [${minVal}, ${maxVal}] narrows previous v${prev.version} [${prev.minVal}, ${prev.maxVal}]`);
        }
        const addedRequired = requiredFields.filter((f) => !prev.requiredFields.includes(f));
        if (addedRequired.length > 0) {
          throw new Error(`Backward compatibility violation on '${metric}': cannot add required fields [${addedRequired.join(', ')}]`);
        }
      }
    }

    const nextVersion = versions.length + 1;
    const entry = {
      metric,
      version: nextVersion,
      unit,
      minVal,
      maxVal,
      requiredFields: [...requiredFields],
      compatibility,
      registeredAt: Date.now()
    };

    versions.push(entry);
    this.schemas.set(metric, versions);
    return entry;
  }

  getLatestSchema(metric) {
    const versions = this.schemas.get(metric);
    if (!versions || versions.length === 0) return null;
    return versions[versions.length - 1];
  }

  validatePayload(payload) {
    if (!payload || typeof payload !== 'object') {
      return { valid: false, reason: 'INVALID_OBJECT' };
    }
    const schema = this.getLatestSchema(payload.metric);
    if (!schema) {
      return { valid: true, schemaVersion: null, note: 'UNREGISTERED_METRIC_PASS' };
    }

    for (const field of schema.requiredFields) {
      if (payload[field] === undefined || payload[field] === null || payload[field] === '') {
        return { valid: false, schemaVersion: schema.version, reason: `MISSING_REQUIRED_FIELD:${field}` };
      }
    }

    if (typeof payload.value !== 'number' || Number.isNaN(payload.value)) {
      return { valid: false, schemaVersion: schema.version, reason: 'NON_NUMERIC_VALUE' };
    }

    if (payload.value < schema.minVal || payload.value > schema.maxVal) {
      return {
        valid: false,
        schemaVersion: schema.version,
        reason: 'OUT_OF_PHYSICAL_BOUNDS',
        bounds: { minVal: schema.minVal, maxVal: schema.maxVal }
      };
    }

    return { valid: true, schemaVersion: schema.version };
  }

  listSchemas() {
    const out = [];
    for (const versions of this.schemas.values()) {
      out.push(versions[versions.length - 1]);
    }
    return out;
  }
}

module.exports = { SchemaEvolutionRegistry };
