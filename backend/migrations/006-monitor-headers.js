export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE monitor_headers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      monitor_id UUID NOT NULL REFERENCES monitors (id) ON DELETE CASCADE,
      header_name VARCHAR(100) NOT NULL,
      header_value_encrypted TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX monitor_headers_unique ON monitor_headers (monitor_id, LOWER(header_name));
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS monitor_headers CASCADE;`);
