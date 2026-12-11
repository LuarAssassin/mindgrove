import type { KnipConfig } from "knip";

export default {
  workspaces: {
    ".": {
      entry: ["scripts/*.ts", "scripts/test/*.test.ts"],
    },
    "packages/contracts": {
      ignoreExportsUsedInFile: true,
    },
    "packages/mind-compiler": {
      ignoreExportsUsedInFile: true,
    },
    "apps/host": {
      ignoreExportsUsedInFile: true,
    },
    "apps/viewer": {
      ignoreExportsUsedInFile: true,
    },
    "apps/client": {
      entry: ["App.tsx", "test/**/*.test.{ts,tsx}"],
      ignoreExportsUsedInFile: true,
    },
  },
} satisfies KnipConfig;
