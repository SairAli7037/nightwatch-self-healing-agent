
import { Router } from "express";
import type { Logger } from "pino";
import {
  getSonarIssues,
  getSonarQualityGate
} from "../services/sonarqube.js";

export interface SonarQubeService {
  getIssues: typeof getSonarIssues;
  getQualityGate: typeof getSonarQualityGate;
}

export function createSonarQubeRouter(
  service: SonarQubeService = {
    getIssues: getSonarIssues,
    getQualityGate: getSonarQualityGate
  },
  logger?: Logger
) {
  const router = Router();

  router.get("/api/sonar/issues", async (_req, res) => {
    try {
      const result = await service.getIssues();
      res.json(result);
    } catch (error) {
      logger?.error(
          { errorType: error instanceof Error ? error.name : "UnknownError" },
          "Failed to retrieve SonarQube issues"
        );

      res.status(
        error instanceof Error && error.message === "SonarQube is not configured"
          ? 503
          : 502
      ).json({
        error: "Unable to retrieve SonarQube issues"
      });
    }
  });

  router.get("/api/sonar/quality-gate", async (_req, res) => {
    try {
      const result = await service.getQualityGate();
      res.json(result);
    } catch (error) {
      logger?.error(
      { errorType: error instanceof Error ? error.name : "UnknownError" },
      "Failed to retrieve SonarQube quality gate"
    );


      res.status(
        error instanceof Error && error.message === "SonarQube is not configured"
          ? 503
          : 502
      ).json({
        error: "Unable to retrieve SonarQube quality gate"
      });
    }
  });

  return router;
}
