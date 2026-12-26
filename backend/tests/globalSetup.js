import dotenv from "dotenv";

dotenv.config({ path: process.env.TEST_ENV_FILE || ".env.test", override: true, quiet: true });

export default async function setup() {
  const { createMigrator } = await import("../src/migrate.js");
  const { closeDatabase } = await import("../src/helper/database.js");
  const migrator = createMigrator();
  await migrator.down({ to: 0 });
  await migrator.up();
  await closeDatabase();
}
