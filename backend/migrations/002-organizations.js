export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE organizations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(100) NOT NULL,
      slug VARCHAR(60) NOT NULL,
      is_personal BOOLEAN NOT NULL DEFAULT FALSE,
      failure_threshold INTEGER NOT NULL DEFAULT 3 CHECK (failure_threshold BETWEEN 1 AND 10),
      recovery_threshold INTEGER NOT NULL DEFAULT 2 CHECK (recovery_threshold BETWEEN 1 AND 10),
      retention_days INTEGER NOT NULL DEFAULT 90 CHECK (retention_days BETWEEN 7 AND 365),
      created_by UUID REFERENCES users (id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX organizations_slug_unique ON organizations (slug);
    ALTER TABLE users
      ADD CONSTRAINT users_last_organization_fk
      FOREIGN KEY (last_organization_id) REFERENCES organizations (id) ON DELETE SET NULL;
  `);
export const down = (sequelize) =>
  sequelize.query(`
    ALTER TABLE users DROP CONSTRAINT IF EXISTS users_last_organization_fk;
    DROP TABLE IF EXISTS organizations CASCADE;
  `);
