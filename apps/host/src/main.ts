import process from "node:process";
import { startHostServer } from "./server.ts";

const parsedPort = Number(process.env.EVERY_MIND_HOST_PORT ?? "9537");
const port = Number.isFinite(parsedPort) ? parsedPort : 9537;
const hostname = process.env.EVERY_MIND_HOST_BIND ?? "127.0.0.1";

const running = startHostServer({
  port,
  hostname,
  ...(process.env.EVERY_MIND_VAULT_DIR
    ? { vaultDir: process.env.EVERY_MIND_VAULT_DIR }
    : {}),
  ...(process.env.EVERY_MIND_DATA_DIR
    ? { dataDir: process.env.EVERY_MIND_DATA_DIR }
    : {}),
});

console.log(`[every-mind-host] listening on ${running.baseUrl}`);
