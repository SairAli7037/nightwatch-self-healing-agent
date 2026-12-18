
import { getSonarConfig } from "../config/env.js";

export interface SonarIssue {
  key: string;
  rule: string;
  severity: string;
  component: string;
  project: string;
  line?: number;
  message: string;
  type?: string;
  status?: string;
}

export interface SonarIssuesResponse {
  total: number;
  issues: SonarIssue[];
}

export interface SonarQualityGateResponse {
  projectStatus: {
    status: string;
    conditions: Array<{
      status: string;
      metricKey: string;
      comparator?: string;
      errorThreshold?: string;
      actualValue?: string;
    }>;
  };
}

async function sonarRequest<T>(path: string): Promise<T> {
  const config = getSonarConfig();

  if (!config) {
    throw new Error("SonarQube is not configured");
  }

  const response = await fetch(
    `${config.hostUrl}${path}`,
    {
      headers: {
        Authorization: `Bearer ${config.token}`,
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(15000)
    }
  );

  if (!response.ok) {
    throw new Error(`SonarQube API request failed with status ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export async function getSonarIssues(): Promise<SonarIssuesResponse> {
  const config = getSonarConfig();

  if (!config) {
    throw new Error("SonarQube is not configured");
  }

  const params = new URLSearchParams({
    componentKeys: config.projectKey,
    issueStatuses: "OPEN,CONFIRMED",
    p: "1",
    ps: "100"
  });

  return sonarRequest<SonarIssuesResponse>(
    `/api/issues/search?${params.toString()}`
  );
}

export async function getSonarQualityGate(): Promise<SonarQualityGateResponse> {
  const config = getSonarConfig();

  if (!config) {
    throw new Error("SonarQube is not configured");
  }

  const params = new URLSearchParams({
    projectKey: config.projectKey
  });

  return sonarRequest<SonarQualityGateResponse>(
    `/api/qualitygates/project_status?${params.toString()}`
  );
}
