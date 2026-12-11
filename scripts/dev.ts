import { join, resolve } from "node:path";
import process from "node:process";

const root = resolve(import.meta.dirname, "..");
const viewerPort = process.env.EVERY_MIND_VIEWER_PORT ?? "4174";
const hostPort = process.env.EVERY_MIND_HOST_PORT ?? "9537";
const viewerOrigin = `http://127.0.0.1:${viewerPort}`;
const hostOrigin = `http://127.0.0.1:${hostPort}`;

const desktopTarget =
  process.platform === "darwin"
    ? "macos"
    : process.platform === "win32"
      ? "windows"
      : "linux";

interface ManagedChild {
  name: string;
  child: Bun.Subprocess<"inherit", "inherit", "inherit">;
}

const children: ManagedChild[] = [];
let stopping = false;

async function waitForUrl(url: string, timeoutMs = 20_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (stopping) return false;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1_000) });
      if (res.ok) return true;
    } catch {
      await Bun.sleep(120);
      continue;
    }
    await Bun.sleep(120);
  }
  return false;
}

async function stop(code: number): Promise<void> {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const { child } of children) {
    if (child.exitCode === null) child.kill();
  }
  const done = Promise.all(children.map(({ child }) => child.exited)).then(
    () => true,
  );
  if (await Promise.race([done, Bun.sleep(3_000).then(() => false)])) return;
  for (const { child } of children) {
    if (child.exitCode === null) child.kill("SIGKILL");
  }
}

function registerChild(entry: ManagedChild): void {
  children.push(entry);
  void entry.child.exited.then((code) => {
    if (stopping) return;
    if (entry.name === "client") {
      void stop(code ?? 0);
      return;
    }
    console.error(`[dev] ${entry.name} exited with code ${String(code)}`);
    void stop(code ?? 1);
  });
}

process.once("SIGINT", () => void stop(0));
process.once("SIGTERM", () => void stop(0));

console.log(`[dev] starting viewer (${viewerOrigin}) and host (${hostOrigin})`);

registerChild({
  name: "viewer",
  child: Bun.spawn(
    [
      process.execPath,
      "run",
      "--cwd",
      join(root, "apps", "viewer"),
      "dev",
      "--host",
      "127.0.0.1",
      "--port",
      viewerPort,
      "--strictPort",
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        EVERY_MIND_VIEWER_PORT: viewerPort,
      },
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
    },
  ),
});

registerChild({
  name: "host",
  child: Bun.spawn(
    [process.execPath, "--watch", join(root, "apps", "host", "src", "main.ts")],
    {
      cwd: root,
      env: {
        ...process.env,
        EVERY_MIND_HOST_PORT: hostPort,
        EVERY_MIND_VIEWER_URL: viewerOrigin,
      },
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
    },
  ),
});

const viewerOk = await waitForUrl(`${viewerOrigin}/viewer/`);
const hostOk = viewerOk && (await waitForUrl(`${hostOrigin}/api/health`));

if (!hostOk) {
  console.error("[dev] local host or viewer did not become ready in time.");
  await stop(1);
} else if (!stopping) {
  console.log(`[dev] launching native client (${desktopTarget})`);
  registerChild({
    name: "client",
    child: Bun.spawn(
      [
        process.execPath,
        join(root, "scripts", "nsh-client.ts"),
        "run",
        "App.tsx",
        "--target",
        desktopTarget,
      ],
      {
        cwd: root,
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
      },
    ),
  });
}

await Promise.all(children.map(({ child }) => child.exited));
