import express from "express";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";
import { logger, safeRequestSerializer, safeResponseSerializer } from "./logging/logger.js";
import { healthRouter } from "./routes/health.js";
import { createIssuesRouter } from "./routes/issues.js";
import { env, getGitHubConfig } from "./config/env.js";
import { createGitHubClient } from "./github/octokit.js";
import { createGitHubIssueService } from "./services/github-issues.js";
import type { GitHubIssuesService } from "./routes/issues.js";

export function createApp(requestLogger: Logger = logger, issuesService?: GitHubIssuesService) {
  const app = express();
  const githubConfig = getGitHubConfig(env);
  const service = issuesService ?? createGitHubIssueService(
    githubConfig,
    githubConfig ? createGitHubClient(githubConfig) : undefined
  );

  app.disable("x-powered-by");
  app.use(pinoHttp({
    logger: requestLogger,
    serializers: { req: safeRequestSerializer, res: safeResponseSerializer }
  }));
  app.use(healthRouter);
  app.use(createIssuesRouter(service, requestLogger));

  return app;
}

export const app = createApp();

export default app;
