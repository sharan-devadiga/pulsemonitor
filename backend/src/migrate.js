import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Umzug, SequelizeStorage } from "umzug";
import { sequelize, closeDatabase } from "./helper/database.js";

const migrationsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../migrations");

export const createMigrator = () =>
  new Umzug({
    migrations: {
      glob: ["*.js", { cwd: migrationsDir }],
      resolve: ({ name, path: filePath, context }) => ({
        name,
        up: async () => (await import(pathToFileURL(filePath).href)).up(context),
        down: async () => (await import(pathToFileURL(filePath).href)).down(context),
      }),
    },
    context: sequelize,
    storage: new SequelizeStorage({ sequelize, tableName: "schema_migrations" }),
    logger: undefined,
  });

const run = async () => {
  const command = process.argv[2] || "up";
  const migrator = createMigrator();

  if (command === "up") {
    const done = await migrator.up();
    console.log(`Applied ${done.length} migration(s)`);
  } else if (command === "down") {
    const done = await migrator.down();
    console.log(`Reverted ${done.length} migration(s)`);
  } else if (command === "reset") {
    const done = await migrator.down({ to: 0 });
    console.log(`Reverted ${done.length} migration(s)`);
  } else if (command === "status") {
    const pending = await migrator.pending();
    const executed = await migrator.executed();
    console.log(`Executed: ${executed.length}, pending: ${pending.length}`);
    pending.forEach((item) => console.log(`pending  ${item.name}`));
  } else {
    console.error("Usage: node src/migrate.js up|down|reset|status");
    process.exitCode = 1;
  }
  await closeDatabase();
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch(async (error) => {
    console.error(error.message);
    await closeDatabase();
    process.exit(1);
  });
}
