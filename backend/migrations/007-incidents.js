export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE incidents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
      monitor_id UUID NOT NULL REFERENCES monitors (id) ON DELETE CASCADE,
      status VARCHAR(15) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'investigating', 'resolved')),
      title VARCHAR(200) NOT NULL,
      started_at TIMESTAMPTZ NOT NULL,
      resolved_at TIMESTAMPTZ,
      resolution_type VARCHAR(10) CHECK (resolution_type IN ('auto', 'manual')),
      resolution_note TEXT,
      acknowledged_at TIMESTAMPTZ,
      acknowledged_by UUID REFERENCES users (id) ON DELETE SET NULL,
      resolved_by UUID REFERENCES users (id) ON DELETE SET NULL,
      last_error_code VARCHAR(40),
      failed_checks INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT incidents_resolved_consistent CHECK (
        (status = 'resolved' AND resolved_at IS NOT NULL AND resolution_type IS NOT NULL)
        OR (status <> 'resolved' AND resolved_at IS NULL)
      )
    );
    CREATE UNIQUE INDEX incidents_one_unresolved_per_monitor
      ON incidents (monitor_id) WHERE status <> 'resolved';
    CREATE INDEX incidents_org_status_idx ON incidents (organization_id, status, started_at DESC);
    CREATE INDEX incidents_monitor_idx ON incidents (monitor_id, started_at DESC);
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS incidents CASCADE;`);
