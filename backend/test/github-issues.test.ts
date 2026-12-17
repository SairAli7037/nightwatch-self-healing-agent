import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { GitHubConfig } from "../src/config/env.js";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/logging/logger.js";
import { createIssuesRouter } from "../src/routes/issues.js";
import {
  createGitHubIssueService,
  type GitHubIssueRecord,
  type GitHubIssuesClient
} from "../src/services/github-issues.js";

const config: GitHubConfig = {
  token: "test-only-token",
  owner: "SairAli7037",
  repo: "nightwatch-self-healing-agent"
};

function makeApp(
  client?: GitHubIssuesClient,
  serviceConfig: GitHubConfig | undefined = config,
  destination?: PassThrough
) {
  const service = createGitHubIssueService(serviceConfig, client);
  const app = createApp(destination ? createLogger(destination) : undefined, service);
  return app;
}

function captureLogs() {
  const destination = new PassThrough();
  const lines: string[] = [];
  destination.on("data", (chunk: Buffer) => lines.push(chunk.toString("utf8")));
  return { destination, lines };
}

function issue(overrides: Partial<GitHubIssueRecord> = {}): GitHubIssueRecord {
  return {
    number: 17,
    title: "Example issue",
    body: "Issue description",
    state: "open",
    labels: [{ name: "bug" }, { name: "triage" }],
    html_url: "https://github.com/SairAli7037/nightwatch-self-healing-agent/issues/17",
    created_at: "2025-01-02T03:04:05Z",
    ...overrides
  };
}

function clientFor(response: {
  data: GitHubIssueRecord[];
  headers?: Record<string, string | number | undefined>;
} = { data: [issue()] }): GitHubIssuesClient & { listForRepo: ReturnType<typeof vi.fn> } {
  return {
    listForRepo: vi.fn().mockResolvedValue({ headers: {}, ...response })
  };
}

describe("GET /api/issues", () => {
  it("returns a safe not-configured response when GitHub credentials are missing", async () => {
    const client = clientFor();
    const service = createGitHubIssueService(undefined, client);
    const response = await request(createApp(undefined, service)).get("/api/issues");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: "github_not_configured" });
    expect(client.listForRepo).not.toHaveBeenCalled();
  });

  it("maps open issue fields and excludes pull requests", async () => {
    const client = clientFor({ data: [
      issue(),
      issue({ number: 18, title: "Pull request", pull_request: { url: "https://api.github.com/pulls/18" } })
    ] });
    const response = await request(makeApp(client)).get("/api/issues");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      issues: [{
        number: 17,
        title: "Example issue",
        body: "Issue description",
        state: "open",
        labels: ["bug", "triage"],
        url: "https://github.com/SairAli7037/nightwatch-self-healing-agent/issues/17",
        createdAt: "2025-01-02T03:04:05Z"
      }],
      pagination: { page: 1, perPage: 30, hasMore: false }
    });
    expect(client.listForRepo).toHaveBeenCalledWith({
      owner: config.owner,
      repo: config.repo,
      state: "open",
      page: 1,
      per_page: 30
    });
  });

  it("supports bounded pagination and reports whether a next page exists", async () => {
    const client = clientFor({
      data: [issue()],
      headers: { link: '<https://api.github.com/repos/o/r/issues?page=3>; rel="next"' }
    });
    const response = await request(makeApp(client)).get("/api/issues?page=2&per_page=100");

    expect(response.status).toBe(200);
    expect(response.body.pagination).toEqual({ page: 2, perPage: 100, hasMore: true });
    expect(client.listForRepo).toHaveBeenCalledWith(expect.objectContaining({ page: 2, per_page: 100 }));

    const invalid = await request(makeApp(client)).get("/api/issues?per_page=101");
    expect(invalid.status).toBe(400);
  });

  it("treats absent, non-string, malformed, and non-next Link headers as having no next page", async () => {
    const linkHeaders: Array<string | number | undefined> = [
      undefined,
      123,
      "not a Link header",
      '<https://api.github.com/repos/o/r/issues?page=2; rel="next"',
      '<https://api.github.com/repos/o/r/issues?page=1>; rel="prev"'
    ];

    for (const link of linkHeaders) {
      const client = clientFor({ data: [issue()], headers: { link } });
      const response = await request(makeApp(client)).get("/api/issues");

      expect(response.status).toBe(200);
      expect(response.body.pagination.hasMore).toBe(false);
    }
  });

  it("maps authentication failures without returning upstream details", async () => {
    const client: GitHubIssuesClient = {
      listForRepo: vi.fn().mockRejectedValue({
        status: 401,
        message: "token test-only-token rejected with private upstream detail"
      })
    };
    const captured = captureLogs();
    const response = await request(makeApp(client, config, captured.destination)).get("/api/issues");

    expect(response.status).toBe(502);
    expect(response.body).toEqual({ error: "github_authentication_failed" });
    const output = captured.lines.join("");
    expect(output).not.toContain(config.token);
    expect(output).not.toContain("private upstream detail");
    expect(JSON.stringify(response.body)).not.toContain(config.token);
    expect(JSON.stringify(response.body)).not.toContain("private upstream detail");
  });

  it("maps rate limits safely and forwards only a validated retry delay", async () => {
    const client: GitHubIssuesClient = {
      listForRepo: vi.fn().mockRejectedValue({
        status: 403,
        message: "secondary rate limit test-only-token private upstream detail",
        response: { headers: { "x-ratelimit-remaining": "0", "retry-after": "60" } }
      })
    };
    const captured = captureLogs();
    const response = await request(makeApp(client, config, captured.destination)).get("/api/issues");

    expect(response.status).toBe(429);
    expect(response.headers["retry-after"]).toBe("60");
    expect(response.body).toEqual({ error: "github_rate_limited" });
    const output = captured.lines.join("");
    expect(output).not.toContain(config.token);
    expect(output).not.toContain("private upstream detail");
    expect(JSON.stringify(response.body)).not.toContain(config.token);
    expect(JSON.stringify(response.body)).not.toContain("private upstream detail");
  });
});
