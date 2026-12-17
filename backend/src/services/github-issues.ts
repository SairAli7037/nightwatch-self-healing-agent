import type { GitHubConfig } from "../config/env.js";

export const MAX_GITHUB_PAGE_SIZE = 100;

export interface GitHubIssueRecord {
  number: number;
  title: string;
  body: string | null;
  state: string;
  labels: Array<string | { name?: string | null }>;
  html_url: string;
  created_at: string;
  pull_request?: unknown;
}

export interface GitHubIssuesClient {
  listForRepo(parameters: {
    owner: string;
    repo: string;
    state: "open";
    page: number;
    per_page: number;
  }): Promise<{
    data: GitHubIssueRecord[];
    headers: Record<string, string | number | undefined>;
  }>;
}

export interface IssuePageQuery {
  page: number;
  perPage: number;
}

export interface PublicGitHubIssue {
  number: number;
  title: string;
  body: string | null;
  state: string;
  labels: string[];
  url: string;
  createdAt: string;
}

export interface PublicIssuePage {
  issues: PublicGitHubIssue[];
  pagination: {
    page: number;
    perPage: number;
    hasMore: boolean;
  };
}

export type GitHubIssuesErrorKind = "not_configured" | "authentication" | "rate_limit" | "upstream";

export class GitHubIssuesError extends Error {
  constructor(
    readonly kind: GitHubIssuesErrorKind,
    readonly retryAfter?: number
  ) {
    super(kind);
    this.name = "GitHubIssuesError";
  }
}

export function createGitHubIssueService(config: GitHubConfig | undefined, client?: GitHubIssuesClient) {
  return {
    async listOpenIssues(query: IssuePageQuery): Promise<PublicIssuePage> {
      if (!config || !client) {
        throw new GitHubIssuesError("not_configured");
      }

      try {
        const response = await client.listForRepo({
          owner: config.owner,
          repo: config.repo,
          state: "open",
          page: query.page,
          per_page: query.perPage
        });
        const issues = response.data
          .filter((issue) => issue.pull_request === undefined)
          .map(toPublicIssue);

        return {
          issues,
          pagination: {
            page: query.page,
            perPage: query.perPage,
            hasMore: hasNextPage(response.headers.link)
          }
        };
      } catch (error) {
        if (error instanceof GitHubIssuesError) throw error;
        throw classifyGitHubError(error);
      }
    }
  };
}

function toPublicIssue(issue: GitHubIssueRecord): PublicGitHubIssue {
  return {
    number: issue.number,
    title: issue.title,
    body: issue.body,
    state: issue.state,
    labels: issue.labels
      .map((label) => typeof label === "string" ? label : label.name ?? "")
      .filter((label) => label.length > 0),
    url: issue.html_url,
    createdAt: issue.created_at
  };
}

function hasNextPage(linkHeader: string | number | undefined): boolean {
  return typeof linkHeader === "string" && /<[^>]+>\s*;\s*rel="next"/.test(linkHeader);
}

function classifyGitHubError(error: unknown): GitHubIssuesError {
  if (!error || typeof error !== "object") return new GitHubIssuesError("upstream");

  const candidate = error as {
    status?: unknown;
    response?: { headers?: Record<string, unknown> };
  };
  const status = typeof candidate.status === "number" ? candidate.status : undefined;
  const headers = candidate.response?.headers;
  const remaining = headers?.["x-ratelimit-remaining"];
  const retryAfterHeader = headers?.["retry-after"];
  const retryAfter = typeof retryAfterHeader === "string" && /^\d{1,5}$/.test(retryAfterHeader)
    ? Math.min(Number(retryAfterHeader), 86400)
    : undefined;

  if (status === 401) return new GitHubIssuesError("authentication");
  if (status === 429 || (status === 403 && (remaining === "0" || retryAfter !== undefined))) {
    return new GitHubIssuesError("rate_limit", retryAfter);
  }
  return new GitHubIssuesError("upstream");
}
