import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildTtsArgs,
  buildVoiceoverPlan,
  defaultTtsVoice,
  detectTtsProviders,
} from "../features/tts.mjs";
import { generateVoiceover } from "../lib/tts-runner.mjs";

test("HyperFrames gets the text in a file and a speed multiplier", () => {
  const result = buildTtsArgs({ provider: "hyperframes", text: "notes.txt", out: "a.mp3", rate: "1.2x" });
  assert.deepEqual(result.inputFile, { path: "a.mp3.tts-input.txt", content: "notes.txt" });
  assert.deepEqual(result.args, [
    "--no-install", "hyperframes", "tts",
    "--text-file", "a.mp3.tts-input.txt",
    "--speed", "1.2",
    "--out", "a.mp3",
  ]);
  assert.throws(
    () => buildTtsArgs({ provider: "hyperframes", text: "hi", out: "a.mp3", rate: "4x" }),
    /speed range/
  );
});

test("the detected HyperFrames template builds a runnable command", () => {
  const detected = detectTtsProviders({ probe: false, hyperFramesBin: "hf.mjs" });
  assert.equal(detected.byId.hyperframes.available, true);
  assert.equal(detected.defaultProvider, "hyperframes");

  const result = buildTtsArgs({ provider: detected.byId.hyperframes, text: "hi", out: "a.mp3" });
  assert.deepEqual(result.args.slice(3), ["--text-file", "a.mp3.tts-input.txt", "--out", "a.mp3"]);
  assert.equal(result.inputFile.content, "hi");
});

test("the default voice matches the provider and language", () => {
  assert.equal(defaultTtsVoice("hyperframes", "en-US"), "af_heart");
  assert.equal(defaultTtsVoice("hyperframes", "en-GB"), "bf_emma");
  assert.equal(defaultTtsVoice("hf", "pt-BR"), "pf_dora");
  assert.equal(defaultTtsVoice("hyperframes", "ko-KR"), null);
  assert.equal(defaultTtsVoice("hyperframes", "ja-JP"), null);
  assert.equal(defaultTtsVoice("edge-tts", "pt-BR"), "pt-BR-FranciscaNeural");
  assert.equal(defaultTtsVoice("edge-tts", "en-US"), "en-US-AriaNeural");
});

test("the text file exists only while the command runs", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rooster-tts-file-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const manifest = buildVoiceoverPlan({ lines: "Hello there.", provider: "hyperframes" });
  let textFile = null;
  const summary = await generateVoiceover({
    manifest,
    projectDir: dir,
    run: (command) => {
      textFile = path.resolve(command.cwd, command.args[command.args.indexOf("--text-file") + 1]);
      assert.equal(fs.readFileSync(textFile, "utf8"), "Hello there.");
      fs.writeFileSync(command.out, "audio");
      return { ok: true };
    },
  });

  assert.equal(summary.generated, 1);
  assert.equal(textFile.startsWith(dir), true);
  assert.equal(fs.existsSync(textFile), false);
});
