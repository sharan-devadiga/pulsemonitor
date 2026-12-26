export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE notification_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
      user_id UUID REFERENCES users (id) ON DELETE SET NULL,
      monitor_id UUID REFERENCES monitors (id) ON DELETE SET NULL,
      incident_id UUID REFERENCES incidents (id) ON DELETE SET NULL,
      event_type VARCHAR(30) NOT NULL
        CHECK (event_type IN ('monitor_down', 'monitor_recovered', 'incident_resolved')),
      channel VARCHAR(10) NOT NULL DEFAULT 'email' CHECK (channel IN ('email')),
      recipient VARCHAR(255) NOT NULL,
      dedupe_key VARCHAR(200) NOT NULL,
      status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error VARCHAR(255),
      sent_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX notification_logs_dedupe_unique ON notification_logs (dedupe_key);
    CREATE INDEX notification_logs_org_idx ON notification_logs (organization_id, created_at DESC);
    CREATE INDEX notification_logs_pending_idx ON notification_logs (created_at) WHERE status = 'pending';
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS notification_logs CASCADE;`);
