import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env.js";
import { logger } from "./helper/logger.js";
import { requestId } from "./middlewares/requestId.js";
import { apiLimiter } from "./middlewares/rateLimiter.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { router } from "./routes.js";
import { openApiSpec } from "./docs/openapi.js";

export const createApp = () => {
  const app = express();

  app.set("trust proxy", env.trustProxy);
  app.disable("x-powered-by");

  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (req) => req.id }));
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec, { customSiteTitle: "PulseMonitor API" }));
  app.use(helmet());
  app.use(
    cors({
      origin: env.frontendUrl,
      credentials: true,
      allowedHeaders: ["Content-Type", "Authorization", "X-Organization-Id", "X-CSRF-Token"],
    }),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use("/api/v1", apiLimiter, router);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
