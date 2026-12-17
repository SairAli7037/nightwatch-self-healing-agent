import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./logging/logger.js";

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info({ host: env.HOST, port: env.PORT }, "NightWatch backend listening");
});

function shutdown(signal: NodeJS.Signals) {
  logger.info({ signal }, "Shutting down backend");
  server.close((error) => {
    if (error) {
      logger.error({ err: error }, "Backend shutdown failed");
      process.exitCode = 1;
    }
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
