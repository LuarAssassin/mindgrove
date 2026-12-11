import process from "node:process";
import { defineConfig } from "vite";

const parsedPort = Number(process.env.EVERY_MIND_VIEWER_PORT ?? "4174");
const viewerPort = Number.isFinite(parsedPort) ? parsedPort : 4174;

export default defineConfig({
  base: "/viewer/",
  server: {
    hmr: {
      host: "127.0.0.1",
      port: viewerPort,
      clientPort: viewerPort,
    },
  },
  build: {
    target: "es2022",
    outDir: "dist",
  },
});
