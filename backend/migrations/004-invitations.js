export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE invitations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
      email VARCHAR(255) NOT NULL CHECK (email = LOWER(email)),
      role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'member', 'viewer')),
      token_hash VARCHAR(64) NOT NULL,
      invited_by UUID REFERENCES users (id) ON DELETE SET NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      accepted_at TIMESTAMPTZ,
      revoked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX invitations_token_unique ON invitations (token_hash);
    CREATE UNIQUE INDEX invitations_pending_unique
      ON invitations (organization_id, email)
      WHERE accepted_at IS NULL AND revoked_at IS NULL;
    CREATE INDEX invitations_email_idx ON invitations (email);
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS invitations CASCADE;`);
