export const up = (sequelize) =>
  sequelize.query(`
    CREATE TABLE monitoring_results (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      monitor_id UUID NOT NULL REFERENCES monitors (id) ON DELETE CASCADE,
      organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
      incident_id UUID REFERENCES incidents (id) ON DELETE SET NULL,
      is_success BOOLEAN NOT NULL,
      status_code INTEGER,
      response_time_ms INTEGER CHECK (response_time_ms IS NULL OR response_time_ms >= 0),
      error_code VARCHAR(40),
      error_message VARCHAR(255),
      trigger VARCHAR(12) NOT NULL DEFAULT 'scheduled' CHECK (trigger IN ('scheduled', 'manual')),
      checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX monitoring_results_monitor_time_idx ON monitoring_results (monitor_id, checked_at DESC);
    CREATE INDEX monitoring_results_org_time_idx ON monitoring_results (organization_id, checked_at DESC);
    CREATE INDEX monitoring_results_incident_idx ON monitoring_results (incident_id) WHERE incident_id IS NOT NULL;
    CREATE INDEX monitoring_results_retention_idx ON monitoring_results (checked_at);
  `);
export const down = (sequelize) => sequelize.query(`DROP TABLE IF EXISTS monitoring_results CASCADE;`);
