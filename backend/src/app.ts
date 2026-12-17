import express from "express";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";
import { logger, safeRequestSerializer, safeResponseSerializer } from "./logging/logger.js";
import { healthRouter } from "./routes/health.js";

export function createApp(requestLogger: Logger = logger) {
  const app = express();

  app.disable("x-powered-by");
  app.use(pinoHttp({
    logger: requestLogger,
    serializers: { req: safeRequestSerializer, res: safeResponseSerializer }
  }));
  app.use(healthRouter);

  return app;
}

export const app = createApp();

export default app;
