export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(100) NOT NULL,
      email VARCHAR(255) NOT NULL,
      password_hash VARCHAR(100) NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      last_organization_id UUID,
      last_login_at TIMESTAMPTZ,
      deactivated_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT users_email_lower CHECK (email = LOWER(email))
    );
    CREATE UNIQUE INDEX users_email_unique ON users (email);
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS users CASCADE;`);
