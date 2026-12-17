import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/logging/logger.js";

describe("GET /health", () => {
  it("returns the minimal service health payload", async () => {
    const response = await request(createApp()).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      service: "nightwatch-backend",
      version: "0.1.0"
    });
  });

  it("omits sensitive headers and query values from request logs", async () => {
    const destination = new PassThrough();
    const logLines: string[] = [];
    destination.on("data", (chunk: Buffer) => logLines.push(chunk.toString("utf8")));
    const app = createApp(createLogger(destination));
    app.get("/test-cookie", (_request, response) => {
      response.setHeader("Set-Cookie", "session=sample-cookie-secret; HttpOnly; SameSite=Strict");
      response.status(200).json({ status: "test" });
    });

    const response = await request(app)
      .get("/test-cookie?sample=sample123&debug=1")
      .set("x-api-key", "sample-header-value")
      .set("authorization", "Bearer sample-auth-value");

    expect(response.headers["set-cookie"][0]).toContain("sample-cookie-secret");
    const output = logLines.join("");
    expect(output).toContain("/test-cookie");
    expect(output).toContain("\"method\":\"GET\"");
    expect(output).toContain("\"statusCode\":200");
    expect(output).toContain("\"responseTime\"");
    expect(output).not.toContain("sample=");
    expect(output).not.toContain("sample123");
    expect(output).not.toContain("sample-header-value");
    expect(output).not.toContain("sample-auth-value");
    expect(output).not.toContain("Set-Cookie");
    expect(output).not.toContain("set-cookie");
    expect(output).not.toContain("sample-cookie-secret");
  });
});
