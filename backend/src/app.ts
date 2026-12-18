
import express from "express";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";
import { logger, safeRequestSerializer, safeResponseSerializer } from "./logging/logger.js";
import { healthRouter } from "./routes/health.js";
import { createIssuesRouter } from "./routes/issues.js";
import { createSonarQubeRouter } from "./routes/sonarqube.js";
import { env, getGitHubConfig } from "./config/env.js";
import { createGitHubClient } from "./github/octokit.js";
import { createGitHubIssueService } from "./services/github-issues.js";
import {
  getSonarIssues,
  getSonarQualityGate
} from "./services/sonarqube.js";
import type { GitHubIssuesService } from "./routes/issues.js";
import type { SonarQubeService } from "./routes/sonarqube.js";

export function createApp(
  requestLogger: Logger = logger,
  issuesService?: GitHubIssuesService,
  sonarService?: SonarQubeService
) {
  const app = express();

  const githubConfig = getGitHubConfig(env);

  const github = issuesService ?? createGitHubIssueService(
    githubConfig,
    githubConfig ? createGitHubClient(githubConfig) : undefined
  );

  const sonar = sonarService ?? {
    getIssues: getSonarIssues,
    getQualityGate: getSonarQualityGate
  };

  app.disable("x-powered-by");

  app.use(pinoHttp({
    logger: requestLogger,
    serializers: {
      req: safeRequestSerializer,
      res: safeResponseSerializer
    }
  }));

  app.use(healthRouter);
  app.use(createIssuesRouter(github, requestLogger));
  app.use(createSonarQubeRouter(sonar, requestLogger));

  return app;
}

export const app = createApp();

export default app;
