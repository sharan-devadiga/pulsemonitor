import dotenv from "dotenv";

dotenv.config({ path: process.env.TEST_ENV_FILE || ".env.test", override: true, quiet: true });
