import { expect, open, test } from "nsh/test";
import { workspaceHeading } from "../src/workspace";

test("workspaceHeading falls back to Every Mind when empty", () => {
  expect(workspaceHeading()).toBe("Every Mind");
});

test("mounts the client shell", async () => {
  const app = await open("../App.tsx", {
    width: 1280,
    height: 800,
  });
  expect(app.texts()).toContain("Every Mind");
});
