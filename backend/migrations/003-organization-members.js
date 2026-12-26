export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE organization_members (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX organization_members_unique ON organization_members (organization_id, user_id);
    CREATE INDEX organization_members_user_idx ON organization_members (user_id);
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS organization_members CASCADE;`);
