export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE audit_logs (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      organization_id UUID REFERENCES organizations (id) ON DELETE SET NULL,
      user_id UUID REFERENCES users (id) ON DELETE SET NULL,
      action VARCHAR(60) NOT NULL,
      entity_type VARCHAR(40),
      entity_id VARCHAR(64),
      metadata JSONB,
      ip_address VARCHAR(45),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX audit_logs_org_idx ON audit_logs (organization_id, created_at DESC);
    CREATE INDEX audit_logs_user_idx ON audit_logs (user_id, created_at DESC);
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS audit_logs CASCADE;`);
