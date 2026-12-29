import assert from "node:assert/strict";
import test from "node:test";

import {
  graphicCreateCommand,
  graphicDetailCommands,
  graphicLayout,
  nativeTemplate,
  pickFont,
} from "../features/filmcraft-graphics.mjs";
import { secondsToTicks } from "../lib/filmcraft.mjs";

const SIZE = { width: 1920, height: 1080, theme: { accent: "#22d3ee", display: "Inter", body: "Inter" } };
const FONTS = [
  { family: "Inter", styles: ["Regular", "Bold"] },
  { family: "Malgun Gothic", styles: ["Regular", "Bold"] },
];

test("text elements are native; the rest stays with HyperFrames", () => {
  assert.equal(nativeTemplate({ type: "letreiro", text: "Title" }), "title");
  assert.equal(nativeTemplate({ type: "letreiro", role: "chapter", text: "Part 1" }), "chapter");
  assert.equal(nativeTemplate({ type: "lower-third", text: "Kim · Editor" }), "lower-third");
  assert.equal(nativeTemplate({ type: "lista", text: "a, b" }), "list");
  assert.equal(nativeTemplate({ type: "end-card", text: "Bye" }), "end-card");
  assert.equal(nativeTemplate({ type: "caption-emphasis", text: "Now" }), "emphasis");

  for (const element of [
    { type: "letreiro", text: "Title", engine: "hyperframes" },
    { type: "grafico", text: "10 → 20" },
    { type: "grafico", text: "x", chart: { type: "bar" } },
    { type: "broll", src: "a.mp4" },
    { type: "custom", html: "<div></div>" },
    { type: "transition", text: "fade" },
    { type: "caption-emphasis", text: "old price", data: { strike: "old" } },
    { type: "lower-third", text: "" },
  ]) {
    assert.equal(nativeTemplate(element), null, JSON.stringify(element));
  }
});

test("every template stays inside the frame, landscape and portrait", () => {
  const long = "A fairly long line that has to wrap inside the box. 긴 한글 문장도 상자 안에서 줄을 바꿔야 합니다.";
  const elements = [
    { type: "letreiro", text: long, data: { kicker: "kicker", sub: long } },
    { type: "lower-third", text: `Name · ${long}` },
    { type: "lista", data: { title: "List", items: [long, "two", "three"] } },
    { type: "callout", text: long, position: "top-right" },
    { type: "caption-emphasis", text: "Short", data: { tag: "tag" } },
    { type: "end-card", text: "Thanks", data: { sub: "Subscribe" } },
  ];
  for (const [width, height] of [[1920, 1080], [1080, 1920]]) {
    for (const element of elements) {
      const layout = graphicLayout(element, { ...SIZE, width, height });
      assert.equal(layout.layers[0].type, "rect");
      for (const layer of layout.layers) {
        const inside = layer.x >= 0 && layer.y >= 0 && layer.x + layer.w <= width && layer.y + layer.h <= height;
        assert.ok(inside, `${element.type} ${width}x${height}: ${JSON.stringify(layer)}`);
      }
    }
  }
});

test("a wrapped Hangul title gets a box tall enough for every line", () => {
  const element = { type: "letreiro", text: "필름크래프트로 옮기기" };
  const layout = graphicLayout(element, { ...SIZE, width: 1080, height: 1920 });
  const title = layout.layers.find((layer) => layer.type === "text");
  assert.ok(title.h >= title.size * 1.45 * 2, `box ${title.h} for size ${title.size}`);
  // The break is at the space, not inside a word.
  assert.equal(title.text, "필름크래프트로\n옮기기");
});

test("text stays readable on a light theme", () => {
  const theme = { bg: "#ffffff", fg: "#111111", muted: "#555555" };
  const options = { ...SIZE, theme };

  const panel = graphicLayout({ type: "lower-third", text: "Kim · Editor" }, options);
  assert.equal(panel.layers[0].color, "#ffffff");
  assert.equal(panel.layers.find((layer) => layer.type === "text").color, "#111111");

  // A title has no panel, so it sits on the video in the light color.
  const title = graphicLayout({ type: "letreiro", text: "Title" }, options);
  const text = title.layers.find((layer) => layer.type === "text");
  assert.equal(text.color, "#ffffff");
  assert.equal(text.shadow, true);
});

test("Hangul picks a Korean family with a bold face", () => {
  assert.deepEqual(pickFont("Inter", "제목", true, FONTS), { family: "Malgun Gothic", style: "Bold" });
  assert.deepEqual(pickFont("Space Grotesk", "Title", true, FONTS), { family: "Inter", style: "Bold" });
  assert.equal(pickFont("Inter", "제목", true, []), null);
});

test("commands create one clip, then its layers, fade, and slide", () => {
  const layout = graphicLayout({ type: "lower-third", text: "Kim · Editor" }, { ...SIZE, fonts: FONTS });
  const timing = { track: 2, start: 4, duration: 3, fps: 30 };

  const create = graphicCreateCommand(layout, timing);
  assert.equal(create.id, "graphics.newRectangle");
  assert.equal(create.params.track, 1);
  assert.equal(create.params.time, secondsToTicks(4));
  assert.equal(create.params.seconds, 3);

  const commands = graphicDetailCommands(layout, 42, timing);
  assert.ok(commands.every((command) => command.params.clip === 42));
  assert.equal(commands.filter((command) => command.id === "graphics.newText").length, 2);
  // Layer numbers follow creation order: the clip's rectangle is layer 0.
  const styled = commands.filter((command) => command.id === "graphics.set").map((command) => command.params.layer);
  assert.deepEqual(styled, layout.layers.map((_, index) => index));

  const opacity = commands.filter((command) => command.params.effect === "opacity");
  assert.deepEqual(opacity.map((command) => command.params.value), [0, 100, 100, 0]);
  assert.equal(opacity[0].params.time, secondsToTicks(4));
  const position = commands.filter((command) => command.params.effect === "motion");
  assert.deepEqual(position.at(-1).params.value, [960, 540]);
});
