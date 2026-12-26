export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE notification_preferences (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
      email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      on_down BOOLEAN NOT NULL DEFAULT TRUE,
      on_recovery BOOLEAN NOT NULL DEFAULT TRUE,
      on_incident_created BOOLEAN NOT NULL DEFAULT TRUE,
      on_incident_resolved BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX notification_preferences_unique ON notification_preferences (user_id, organization_id);
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS notification_preferences CASCADE;`);
