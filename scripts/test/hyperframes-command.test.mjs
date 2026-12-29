/**
 * The `hyperframes` CLI wrapper, run against a stub engine that echoes its argv.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "rooster.mjs");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "rooster-hfcmd-"));

after(() => fs.rmSync(root, { recursive: true, force: true }));

test("hyperframes arguments reach the installed engine without a shell", () => {
  const stub = path.join(root, "stub.mjs");
  fs.writeFileSync(stub, "console.log(JSON.stringify(process.argv.slice(2)));\n");

  // No spaces: the old quoting only wrapped values that had spaces or `&|<>`.
  const queries = ["a;id", "$(id)", "`id`", "%PATH%", "a&echo", 'say "hi" & exit'];
  for (const query of queries) {
    const result = spawnSync(process.execPath, [CLI, "hyperframes", "catalog", "--query", query, "--json"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, ROOSTER_HYPERFRAMES_BIN: stub, ROOSTER_WORKSPACE: path.join(root, "ws") },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), ["catalog", "--query", query, "--json"]);
  }
});
