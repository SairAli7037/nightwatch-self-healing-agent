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
  if (typeof linkHeader !== "string" || linkHeader.length === 0) return false;

  let entryStart = 0;
  let insideAngleBrackets = false;
  let insideQuotedValue = false;
  let escaped = false;

  for (let index = 0; index < linkHeader.length; index += 1) {
    const character = linkHeader[index];

    if (insideAngleBrackets) {
      if (character === ">") insideAngleBrackets = false;
      continue;
    }
    if (insideQuotedValue) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === "\"") {
        insideQuotedValue = false;
      }
      continue;
    }
    if (character === "<") {
      insideAngleBrackets = true;
    } else if (character === "\"") {
      insideQuotedValue = true;
    } else if (character === ",") {
      if (linkEntryHasNext(linkHeader, entryStart, index)) return true;
      entryStart = index + 1;
    }
  }

  return !insideAngleBrackets && !insideQuotedValue && linkEntryHasNext(linkHeader, entryStart, linkHeader.length);
}

function linkEntryHasNext(value: string, start: number, end: number): boolean {
  const openingBracket = value.indexOf("<", start);
  if (openingBracket < 0 || openingBracket >= end) return false;
  const closingBracket = value.indexOf(">", openingBracket + 1);
  if (closingBracket < 0 || closingBracket >= end) return false;

  let index = closingBracket + 1;
  while (index < end) {
    while (index < end && (value[index] === ";" || isWhitespace(value[index]))) index += 1;
    if (index >= end) return false;

    const nameStart = index;
    while (index < end && value[index] !== "=" && value[index] !== ";") index += 1;
    const name = value.slice(nameStart, index).trim().toLowerCase();
    if (index >= end || value[index] !== "=") {
      while (index < end && value[index] !== ";") index += 1;
      continue;
    }

    index += 1;
    while (index < end && isWhitespace(value[index])) index += 1;
    let parameterValue = "";
    if (value[index] === "\"") {
      index += 1;
      const valueStart = index;
      let escaped = false;
      while (index < end) {
        if (escaped) {
          escaped = false;
        } else if (value[index] === "\\") {
          escaped = true;
        } else if (value[index] === "\"") {
          break;
        }
        index += 1;
      }
      if (index >= end) return false;
      parameterValue = value.slice(valueStart, index);
      index += 1;
      while (index < end && value[index] !== ";") index += 1;
    } else {
      const valueStart = index;
      while (index < end && value[index] !== ";") index += 1;
      parameterValue = value.slice(valueStart, index).trim();
    }

    if (name === "rel" && hasNextRelation(parameterValue)) return true;
  }

  return false;
}

function hasNextRelation(value: string): boolean {
  let tokenStart = 0;
  for (let index = 0; index <= value.length; index += 1) {
    if (index < value.length && !isWhitespace(value[index])) continue;
    if (value.slice(tokenStart, index).toLowerCase() === "next") return true;
    tokenStart = index + 1;
  }
  return false;
}

function isWhitespace(character: string | undefined): boolean {
  return character === " " || character === "\t" || character === "\r" || character === "\n";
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
