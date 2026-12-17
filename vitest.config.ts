import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      reportsDirectory: "coverage/backend",
      include: ["backend/src/**/*.ts"],
      exclude: [
        "backend/src/**/*.d.ts",
        "backend/src/**/*.generated.ts",
        "backend/src/**/generated/**"
      ]
    }
  }
});
