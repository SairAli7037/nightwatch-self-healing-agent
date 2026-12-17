import { Router } from "express";
import { z } from "zod";
import { logger } from "../logging/logger.js";
import { GitHubIssuesError, MAX_GITHUB_PAGE_SIZE } from "../services/github-issues.js";
import type { IssuePageQuery } from "../services/github-issues.js";

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  per_page: z.coerce.number().int().min(1).max(MAX_GITHUB_PAGE_SIZE).default(30)
});

export interface GitHubIssuesService {
  listOpenIssues(query: IssuePageQuery): Promise<unknown>;
}

export function createIssuesRouter(service: GitHubIssuesService, log = logger) {
  const router = Router();

  router.get("/api/issues", async (request, response) => {
    const parsed = paginationSchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({ error: "invalid_pagination" });
      return;
    }

    try {
      const result = await service.listOpenIssues({
        page: parsed.data.page,
        perPage: parsed.data.per_page
      });
      response.status(200).json(result);
    } catch (error) {
      const failure = error instanceof GitHubIssuesError
        ? error
        : new GitHubIssuesError("upstream");
      log.warn({ event: "github_issues_error", category: failure.kind }, "GitHub issues request failed");

      if (failure.kind === "rate_limit") {
        if (failure.retryAfter !== undefined) response.setHeader("Retry-After", String(failure.retryAfter));
        response.status(429).json({ error: "github_rate_limited" });
        return;
      }
      if (failure.kind === "not_configured") {
        response.status(503).json({ error: "github_not_configured" });
        return;
      }
      if (failure.kind === "authentication") {
        response.status(502).json({ error: "github_authentication_failed" });
        return;
      }
      response.status(502).json({ error: "github_unavailable" });
    }
  });

  return router;
}
