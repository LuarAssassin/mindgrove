import process from "node:process";
import { createHostHandler } from "./server.ts";

const parsedPort = Number(process.env.EVERY_MIND_HOST_PORT ?? "9537");
const port = Number.isFinite(parsedPort) ? parsedPort : 9537;
const hostname = process.env.EVERY_MIND_HOST_BIND ?? "127.0.0.1";
const viewerOrigin = process.env.EVERY_MIND_VIEWER_URL;

const server = Bun.serve({
  hostname,
  port,
  fetch: createHostHandler({ port, hostname, viewerOrigin }),
});

console.log(
  `[every-mind-host] listening on http://${server.hostname}:${server.port}`,
);
