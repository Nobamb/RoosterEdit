import assert from "node:assert/strict";
import test from "node:test";

import { resolveTtsSpawn } from "../lib/tts-spawn.mjs";

const hostile = 'say "hi" & calc & "%PATH%';
const npxArgs = ["--no-install", "hyperframes", "tts", "--text", hostile, "--out", "a.wav"];

test("on Windows, HyperFrames TTS runs through Node, not npx.cmd", () => {
  const result = resolveTtsSpawn("npx", npxArgs, {
    platform: "win32",
    hyperFramesBin: "C:\\hf\\bin\\hyperframes.mjs",
    execPath: "C:\\node\\node.exe",
  });
  assert.equal(result.command, "C:\\node\\node.exe");
  assert.deepEqual(result.args, ["C:\\hf\\bin\\hyperframes.mjs", "tts", "--text", hostile, "--out", "a.wav"]);
});

test("on Windows, a missing engine or another shim is refused", () => {
  assert.match(resolveTtsSpawn("npx", npxArgs, { platform: "win32" }).error, /HyperFrames not found/);
  for (const command of ["my-tts.cmd", "C:\\tools\\say.BAT", "npm"]) {
    assert.match(resolveTtsSpawn(command, ["--text", hostile], { platform: "win32" }).error, /cmd\.exe/);
  }
});

test("a resolved HyperFrames binary is used on every platform", () => {
  const result = resolveTtsSpawn("npx", npxArgs, {
    platform: "linux",
    hyperFramesBin: "/hf/bin/hyperframes.mjs",
    execPath: "/usr/bin/node",
  });
  assert.equal(result.command, "/usr/bin/node");
  assert.equal(result.args[0], "/hf/bin/hyperframes.mjs");
});

test("other platforms without a binary and real executables are left alone", () => {
  assert.deepEqual(resolveTtsSpawn("npx", npxArgs, { platform: "linux" }), { command: "npx", args: npxArgs });
  assert.deepEqual(resolveTtsSpawn("edge-tts", ["--text", hostile], { platform: "win32" }), {
    command: "edge-tts",
    args: ["--text", hostile],
  });
});
