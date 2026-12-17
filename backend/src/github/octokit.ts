import { Octokit } from "@octokit/rest";
import type { GitHubConfig } from "../config/env.js";
import type { GitHubIssuesClient } from "../services/github-issues.js";

export function createGitHubClient(config: GitHubConfig): GitHubIssuesClient {
  const octokit = new Octokit({ auth: config.token });

  return {
    async listForRepo(parameters) {
      const response = await octokit.rest.issues.listForRepo(parameters);
      return {
        data: response.data.map((issue) => ({
          number: issue.number,
          title: issue.title,
          body: issue.body ?? null,
          state: issue.state,
          labels: issue.labels.map((label) => typeof label === "string" ? label : label.name ?? ""),
          html_url: issue.html_url,
          created_at: issue.created_at,
          pull_request: "pull_request" in issue ? issue.pull_request : undefined
        })),
        headers: response.headers
      };
    }
  };
}
