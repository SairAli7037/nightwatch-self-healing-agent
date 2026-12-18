
import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import type {
  SonarIssuesResponse,
  SonarQualityGateResponse
} from "../src/services/sonarqube.js";

const issues: SonarIssuesResponse = {
  total: 1,
  issues: [{
    key: "issue-123",
    rule: "typescript:S1234",
    severity: "MAJOR",
    component: "project:backend/src/app.ts",
    project: "project",
    line: 12,
    message: "Example code issue",
    type: "CODE_SMELL",
    status: "OPEN"
  }]
};

const qualityGate: SonarQualityGateResponse = {
  projectStatus: {
    status: "ERROR",
    conditions: [{
      status: "ERROR",
      metricKey: "new_coverage",
      comparator: "LT",
      errorThreshold: "80",
      actualValue: "59.3"
    }]
  }
};

function makeService() {
  return {
    getIssues: vi.fn().mockResolvedValue(issues),
    getQualityGate: vi.fn().mockResolvedValue(qualityGate)
  };
}

describe("SonarQube API routes", () => {
  it("returns SonarQube issues", async () => {
    const service = makeService();
    const app = createApp(undefined, undefined, service);

    const response = await request(app).get("/api/sonar/issues");

    expect(response.status).toBe(200);
    expect(response.body).toEqual(issues);
    expect(service.getIssues).toHaveBeenCalledOnce();
  });

  it("returns Quality Gate status", async () => {
    const service = makeService();
    const app = createApp(undefined, undefined, service);

    const response = await request(app).get("/api/sonar/quality-gate");

    expect(response.status).toBe(200);
    expect(response.body).toEqual(qualityGate);
    expect(service.getQualityGate).toHaveBeenCalledOnce();
  });

  it("returns a safe error when issues retrieval fails", async () => {
    const service = makeService();
    service.getIssues.mockRejectedValue(
      new Error("Private upstream error containing secret-token")
    );

    const app = createApp(undefined, undefined, service);

    const response = await request(app).get("/api/sonar/issues");

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      error: "Unable to retrieve SonarQube issues"
    });
    expect(JSON.stringify(response.body)).not.toContain("secret-token");
  });

  it("returns a safe error when Quality Gate retrieval fails", async () => {
    const service = makeService();
    service.getQualityGate.mockRejectedValue(
      new Error("Private upstream error containing secret-token")
    );

    const app = createApp(undefined, undefined, service);

    const response = await request(app).get("/api/sonar/quality-gate");

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      error: "Unable to retrieve SonarQube quality gate"
    });
    expect(JSON.stringify(response.body)).not.toContain("secret-token");
  });
});
