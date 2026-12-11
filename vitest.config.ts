import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: [
      "materials/**",
      "references/**",
      "**/node_modules/**",
      "**/dist/**",
    ],
  },
});
