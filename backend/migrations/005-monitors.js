export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE monitors (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
      name VARCHAR(100) NOT NULL,
      url VARCHAR(2048) NOT NULL,
      method VARCHAR(10) NOT NULL DEFAULT 'GET'
        CHECK (method IN ('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD')),
      request_body TEXT,
      interval_seconds INTEGER NOT NULL DEFAULT 300
        CHECK (interval_seconds IN (60, 120, 300, 600, 900, 1800, 3600)),
      timeout_ms INTEGER NOT NULL DEFAULT 10000 CHECK (timeout_ms BETWEEN 1000 AND 30000),
      expected_status_codes INTEGER[] NOT NULL DEFAULT ARRAY[200],
      expected_content VARCHAR(255),
      is_paused BOOLEAN NOT NULL DEFAULT FALSE,
      status VARCHAR(10) NOT NULL DEFAULT 'unknown' CHECK (status IN ('unknown', 'up', 'down')),
      consecutive_failures INTEGER NOT NULL DEFAULT 0,
      consecutive_successes INTEGER NOT NULL DEFAULT 0,
      last_checked_at TIMESTAMPTZ,
      last_status_change_at TIMESTAMPTZ,
      next_check_at TIMESTAMPTZ,
      claimed_at TIMESTAMPTZ,
      claim_token VARCHAR(64),
      claim_expires_at TIMESTAMPTZ,
      created_by UUID REFERENCES users (id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT monitors_status_codes_not_empty CHECK (cardinality(expected_status_codes) > 0)
    );
    CREATE INDEX monitors_org_idx ON monitors (organization_id, created_at DESC);
    CREATE INDEX monitors_due_idx ON monitors (next_check_at) WHERE is_paused = FALSE;
    CREATE UNIQUE INDEX monitors_org_name_unique ON monitors (organization_id, name);
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS monitors CASCADE;`);
