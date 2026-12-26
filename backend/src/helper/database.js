import { Sequelize } from "sequelize";
import { env } from "../config/env.js";

export const sequelize = new Sequelize(
  env.pgDatabase,
  env.pgUsername,
  env.pgPassword,
  {
    host: env.pgHost,
    port: env.pgPort,
    dialect: "postgres",
    timezone: "+00:00",
    logging: false,
    pool: {
      max: env.dbPoolMax,
      min: 0,
      idle: 20000,
      acquire: 20000,
    },
    define: {
      underscored: true,
      freezeTableName: true,
      timestamps: true,
    },
  },
);

export const connectDatabase = async () => {
  await sequelize.authenticate();
};

export const closeDatabase = async () => {
  await sequelize.close();
};
