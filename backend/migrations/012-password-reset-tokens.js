export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE password_reset_tokens (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      token_hash VARCHAR(64) NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX password_reset_tokens_hash_unique ON password_reset_tokens (token_hash);
    CREATE INDEX password_reset_tokens_user_idx ON password_reset_tokens (user_id);
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS password_reset_tokens CASCADE;`);
