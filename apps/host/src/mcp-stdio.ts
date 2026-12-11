import process from "node:process";
import { createInterface } from "node:readline";
import { processMcpJsonLine } from "./mcp.ts";
import { HostRuntime } from "./runtime.ts";

const runtime = new HostRuntime({
  ...(process.env.EVERY_MIND_VAULT_DIR
    ? { vaultDir: process.env.EVERY_MIND_VAULT_DIR }
    : {}),
  ...(process.env.EVERY_MIND_DATA_DIR
    ? { dataDir: process.env.EVERY_MIND_DATA_DIR }
    : {}),
});

const rl = createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

for await (const line of rl) {
  const reply = await processMcpJsonLine(runtime, line);
  if (reply) {
    process.stdout.write(`${reply}\n`);
  }
}

runtime.close();
