import type { IncomingMessage, ServerResponse } from "node:http";
import pino, { type DestinationStream } from "pino";
import { env } from "../config/env.js";

export function safeRequestSerializer(request: IncomingMessage) {
  return {
    method: request.method,
    // Query parameters can contain credentials; keep only the path in request logs.
    url: (request.url ?? "/").split("?", 1)[0] || "/"
  };
}

export function safeResponseSerializer(response: ServerResponse) {
  return { statusCode: response.statusCode };
}

export function createLogger(destination?: DestinationStream) {
  return pino({
    level: env.LOG_LEVEL,
    serializers: { req: safeRequestSerializer },
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.proxy-authorization",
        "req.headers.cookie",
        "req.headers.set-cookie",
        "req.headers.x-api-key",
        "req.headers.x-auth-token"
      ],
      censor: "[REDACTED]"
    }
  }, destination);
}

export const logger = createLogger();
