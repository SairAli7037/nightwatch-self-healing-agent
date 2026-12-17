import "dotenv/config";
import { z } from "zod";

const optionalEnvValue = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().trim().min(1).optional()
);

const envSchema = z.object({
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  GITHUB_TOKEN: optionalEnvValue,
  GITHUB_OWNER: optionalEnvValue,
  GITHUB_REPO: optionalEnvValue
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  // Do not include rejected values: environment variables may contain secrets.
  throw new Error(`Invalid backend environment configuration: ${result.error.issues.map(({ path, message }) => `${path.join(".") || "environment"}: ${message}`).join("; ")}`);
}

export const env = result.data;

export const service = {
  name: "nightwatch-backend",
  version: "0.1.0"
} as const;

export type BackendEnv = z.infer<typeof envSchema>;

export interface GitHubConfig {
  token: string;
  owner: string;
  repo: string;
}

export function getGitHubConfig(source: BackendEnv = env): GitHubConfig | undefined {
  if (!source.GITHUB_TOKEN || !source.GITHUB_OWNER || !source.GITHUB_REPO) {
    return undefined;
  }

  return {
    token: source.GITHUB_TOKEN,
    owner: source.GITHUB_OWNER,
    repo: source.GITHUB_REPO
  };
}
