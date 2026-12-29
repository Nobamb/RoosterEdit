/**
 * Text graphics drawn by FilmCraft itself: titles, chapter cards, lower thirds,
 * lists, callouts, emphasis, and end cards.
 *
 * A plan element becomes one editable graphic clip: rectangles and paragraph
 * text layers, with a fade and a short slide. Everything else (charts, canvas,
 * custom HTML, b-roll, struck-through text) stays with the HyperFrames clips.
 * Set `"engine": "hyperframes"` on an element to keep it there too.
 *
 * Pure: builds layouts and FilmCraft commands; runs nothing.
 */

import { secondsToTicks } from "../lib/filmcraft.mjs";
import { elementTemplate, elementPosition, listItems, splitLowerThird, emphasisParts } from "./element-text.mjs";

const NATIVE_TEMPLATES = new Set(["chapter", "title", "lower-third", "list", "callout", "emphasis", "end-card"]);
const OTHER_TYPES = new Set(["broll", "zoom", "transition", "custom"]);

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;
const WIDE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/;
const HANGUL_FONTS = ["Pretendard", "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", "NanumGothic"];
// The tallest line advance of the fonts we pick (Noto Sans KR). FilmCraft hides
// lines that do not fit the box.
const LINE_HEIGHT = 1.45;

// ---------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------

function content(element, template) {
  const text = String(element.text || "").trim();
  const data = element.data && typeof element.data === "object" ? element.data : {};
  const sub = String(data.sub || element.sub || "").trim();

  if (template === "chapter" || template === "title") {
    return {
      kicker: String(data.kicker || "").trim(),
      title: String(element.text || data.title || element.id || "").trim(),
      sub,
    };
  }
  if (template === "lower-third") {
    const parsed = splitLowerThird(text, data);
    return { title: parsed.name, sub: parsed.role };
  }
  if (template === "list") {
    return { kicker: String(data.title || element.title || "").trim(), items: listItems(text, data) };
  }
  if (template === "emphasis") {
    const parsed = emphasisParts(text, data);
    return { title: parsed.text, tag: parsed.tag, strike: parsed.strike };
  }
  if (template === "end-card") return { title: String(text || data.title || "").trim(), sub };
  return { title: String(text || element.type || "").trim(), sub };
}

/**
 * Template FilmCraft can draw for this element, or null to keep HyperFrames.
 *
 * @param {object} element Plan element.
 * @returns {string|null}
 */
export function nativeTemplate(element) {
  if (!element || String(element.engine || "").trim().toLowerCase() === "hyperframes") return null;
  if (OTHER_TYPES.has(String(element.type))) return null;
  if (element.chart || element.html || element.css) return null;

  const data = element.data && typeof element.data === "object" ? element.data : {};
  const template = elementTemplate(element, String(element.text || "").trim(), data);
  if (!NATIVE_TEMPLATES.has(template)) return null;

  const parts = content(element, template);
  if (parts.strike) return null;
  return parts.title || parts.sub || parts.items?.length ? template : null;
}

// ---------------------------------------------------------------------------
// Fonts and measuring
// ---------------------------------------------------------------------------

/**
 * Pick a family and style FilmCraft has. Hangul needs a Korean family, or bold
 * text falls back to a regular face.
 *
 * @param {string} requested Theme font family.
 * @param {string} text
 * @param {boolean} bold
 * @param {Array<{family:string,styles:string[]}>} fonts From `fonts.list`.
 * @returns {{family:string,style:string}|null} Null keeps FilmCraft's default.
 */
export function pickFont(requested, text, bold, fonts) {
  const wanted = HANGUL.test(text)
    ? [HANGUL_FONTS.includes(requested) ? requested : null, ...HANGUL_FONTS]
    : [requested, "Inter"];

  for (const name of wanted) {
    const found = (fonts || []).find((font) => font.family === name);
    if (!found) continue;
    const styles = found.styles || [];
    const preferred = bold ? ["ExtraBold", "Bold", "SemiBold"] : ["Regular", "Medium"];
    return { family: found.family, style: preferred.find((style) => styles.includes(style)) || styles[0] || "Regular" };
  }
  return null;
}

/** Rough width of one line in pixels; FilmCraft wraps inside the box we give it. */
function lineWidth(text, size, bold) {
  let em = 0;
  for (const char of text) {
    if (WIDE.test(char)) em += 0.95;
    else if (char === " ") em += 0.3;
    else if (/[.,:;'!|il]/.test(char)) em += 0.32;
    else if (/[MWmw@%]/.test(char)) em += 0.92;
    else if (/[A-Z]/.test(char)) em += 0.7;
    else em += 0.57;
  }
  return em * size * (bold ? 1.06 : 1);
}

/**
 * Break lines at spaces and size the box for them. FilmCraft wraps Hangul
 * between any two characters, so words would split if it did the wrapping.
 */
function measure(block, maxWidth) {
  const needed = (line) => lineWidth(line, block.size, block.bold) * 1.03 + block.size * 0.2;
  const wrapped = [];
  for (const line of String(block.text).split("\n")) {
    let current = null;
    for (const word of line.split(" ")) {
      const next = current === null ? word : `${current} ${word}`;
      if (current !== null && needed(next) > maxWidth) {
        wrapped.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    wrapped.push(current);
  }

  let widest = 0;
  let lines = 0;
  for (const line of wrapped) {
    const width = needed(line);
    widest = Math.max(widest, Math.min(width, maxWidth));
    // A single word wider than the box is still broken by FilmCraft.
    lines += Math.max(1, Math.ceil(width / maxWidth));
  }
  return {
    text: wrapped.join("\n"),
    width: Math.ceil(widest),
    height: Math.ceil(lines * block.size * LINE_HEIGHT + block.size * 0.15),
  };
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

function hex(value, fallback) {
  const text = String(value || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(text)) return text;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(text);
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : fallback;
}

/** Relative brightness of `#rrggbb`, 0 to 1. */
function brightness(color) {
  const [r, g, b] = [1, 3, 5].map((index) => Number.parseInt(color.slice(index, index + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Panels take the theme background, so the theme text colors stay readable on
 * light and dark themes. Titles sit straight on the video, so they use the
 * lighter of the two and a shadow.
 */
function themeColors(theme, overVideo) {
  const bg = hex(theme.bg, "#0b0f19");
  const fg = hex(theme.fg, "#f8fafc");
  const light = brightness(fg) >= brightness(bg) ? fg : bg;
  return {
    panel: bg,
    fg: overVideo ? light : fg,
    muted: overVideo ? light : hex(theme.muted, "#94a3b8"),
    accent: hex(theme.accent, "#22d3ee"),
    accent2: hex(theme.accent2, "#f472b6"),
  };
}

/** Style of each template, in design pixels of a 1080p short side. */
const STYLES = {
  chapter: { pad: [0, 0, 0, 40], maxWidth: 0.84, slide: [0, 28], title: 110, sub: 30 },
  title: { pad: [0, 0, 0, 40], maxWidth: 0.84, slide: [0, 28], title: 110, sub: 30 },
  "lower-third": { pad: [18, 32, 18, 36], maxWidth: 0.6, slide: [-26, 0], title: 38, sub: 28, panel: 90 },
  list: { pad: [26, 30, 26, 30], maxWidth: 0.78, slide: [-24, 0], title: 42, sub: 28, panel: 88, minWidth: 540 },
  callout: { pad: [18, 28, 18, 34], maxWidth: 0.7, slide: [-26, 0], title: 36, sub: 28, panel: 90 },
  emphasis: { pad: [20, 34, 20, 40], maxWidth: 0.9, slide: [0, 18], title: 72, sub: 28, panel: 86 },
  "end-card": { pad: [0, 0, 0, 0], maxWidth: 0.84, slide: [0, 0], title: 84, sub: 30, panel: 92 },
};

function blocks(parts, template, style, colors, u) {
  const list = [];
  const add = (text, size, bold, color, role, gap) => {
    if (text) list.push({ text, size: Math.round(size * u), bold, color, role, gap: Math.round(gap * u) });
  };

  add(parts.kicker?.toUpperCase(), 28, true, colors.accent, "body", 0);
  if (template === "list") {
    parts.items.forEach((item, index) => {
      add(`${String(index + 1).padStart(2, "0")}  ${item}`, style.title, true, colors.fg, "display", list.length ? 14 : 0);
    });
    return list;
  }
  add(parts.title, style.title, true, colors.fg, "display", list.length ? 12 : 0);
  add(parts.sub, style.sub, false, colors.muted, "body", template === "lower-third" ? 6 : 18);
  add(parts.tag, style.sub, true, colors.accent, "display", 14);
  return list;
}

function anchor(position, box, width, height, u) {
  const side = Math.round(96 * u);
  const bottom = Math.round(120 * u);
  const centerX = Math.round((width - box.w) / 2);
  const centerY = Math.round((height - box.h) / 2);
  const right = width - side - box.w;
  const low = height - bottom - box.h;

  switch (position) {
    case "center":
      return { x: centerX, y: centerY };
    case "center-left":
      return { x: side, y: centerY };
    case "top-left":
      return { x: side, y: side };
    case "top-right":
      return { x: right, y: side };
    case "bottom-left":
      return { x: side, y: low };
    case "bottom-center":
      return { x: centerX, y: height - Math.round(140 * u) - box.h };
    default:
      return { x: right, y: low };
  }
}

/**
 * Lay one element out as rectangles and text boxes. The first layer is always a
 * rectangle, which creates the graphic clip.
 *
 * @param {object} element Plan element with a {@link nativeTemplate}.
 * @param {{width:number,height:number,theme:object,fonts?:Array<object>}} options
 * @returns {{template:string,layers:Array<object>,slide:number[],width:number,height:number}}
 */
export function graphicLayout(element, { width, height, theme = {}, fonts = [] }) {
  const template = nativeTemplate(element);
  if (!template) throw new TypeError("graphicLayout needs an element FilmCraft can draw.");

  const u = Math.min(width, height) / 1080;
  const px = (value) => Math.round(value * u);
  const style = STYLES[template];
  const overVideo = template === "chapter" || template === "title";
  const colors = themeColors(theme, overVideo);
  const data = element.data && typeof element.data === "object" ? element.data : {};
  const parts = content(element, template);
  const [top, right, bottom, left] = style.pad.map(px);
  const maxWidth = Math.round(width * style.maxWidth) - left - right;
  const stack = blocks(parts, template, style, colors, u).map((block) => ({ ...block, ...measure(block, maxWidth) }));

  const centered = template === "end-card";
  const ruled = template === "chapter" || template === "title" || centered;
  const ruleGap = ruled ? px(26) : 0;
  const ruleHeight = ruled ? Math.max(2, px(6)) : 0;
  const inner = Math.max(px(style.minWidth || 0) - left - right, ...stack.map((block) => block.width));
  const tall = stack.reduce((sum, block) => sum + block.gap + block.height, 0) + ruleGap + ruleHeight;
  const box = { w: inner + left + right, h: tall + top + bottom };
  const origin = anchor(elementPosition(element, template, data), box, width, height, u);

  const rect = (x, y, w, h, color, opacity = 100) => ({ type: "rect", x, y, w, h, color, opacity });
  const layers = [];
  if (centered) layers.push(rect(0, 0, width, height, colors.panel, style.panel));
  else if (style.panel) layers.push(rect(origin.x, origin.y, box.w, box.h, colors.panel, style.panel));

  if (template === "chapter" || template === "title") {
    layers.push(rect(origin.x, origin.y, px(8), box.h, colors.accent));
  } else if (!centered && template !== "list") {
    const inset = template === "lower-third" ? px(18) : 0;
    const color = template === "callout" ? colors.accent2 : colors.accent;
    layers.push(rect(origin.x, origin.y + inset, Math.max(2, px(6)), box.h - inset * 2, color));
  }

  let y = origin.y + top;
  for (const block of stack) {
    y += block.gap;
    const font = pickFont(theme[block.role], block.text, block.bold, fonts);
    layers.push({
      type: "text",
      text: block.text,
      x: centered ? Math.round((width - inner) / 2) : origin.x + left,
      y,
      w: inner,
      h: block.height,
      size: block.size,
      color: block.color,
      align: centered ? "center" : "left",
      font: font?.family || null,
      fontStyle: font?.style || null,
      shadow: overVideo,
    });
    y += block.height;
  }

  if (ruled) {
    const ruleWidth = px(centered ? 220 : 180);
    const x = centered ? Math.round((width - ruleWidth) / 2) : origin.x + left;
    layers.push(rect(x, y + ruleGap, ruleWidth, ruleHeight, colors.accent));
  }

  return { template, layers, slide: style.slide.map(px), width, height };
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

function rectParams(layer) {
  return { position: [layer.x + layer.w / 2, layer.y + layer.h / 2], size: [layer.w, layer.h] };
}

/**
 * Command that creates the graphic clip from the first rectangle. Its result
 * carries the clip id that {@link graphicDetailCommands} needs.
 *
 * @param {object} layout From {@link graphicLayout}.
 * @param {{track:number,start:number,duration:number}} timing `track` is the
 *   one-based video track number (2 is V2).
 */
export function graphicCreateCommand(layout, { track, start, duration }) {
  return {
    id: "graphics.newRectangle",
    params: {
      ...rectParams(layout.layers[0]),
      seconds: duration,
      track: track - 1,
      time: secondsToTicks(start),
    },
  };
}

/**
 * Remaining layers, their styles, and the fade and slide keyframes.
 *
 * @param {object} layout
 * @param {number} clip Graphic clip id.
 * @param {{start:number,duration:number,fps:number}} timing
 */
export function graphicDetailCommands(layout, clip, { start, duration, fps }) {
  const commands = [];
  const set = (layer, props) => commands.push({ id: "graphics.set", params: { clip, layer, props } });

  layout.layers.forEach((layer, index) => {
    if (layer.type === "rect") {
      if (index > 0) commands.push({ id: "graphics.newRectangle", params: { clip, ...rectParams(layer) } });
      set(index, { fill_color: layer.color, opacity: layer.opacity });
      return;
    }
    commands.push({
      id: "graphics.newText",
      params: { clip, text: layer.text, position: [layer.x, layer.y], box: [layer.w, layer.h], size: layer.size },
    });
    set(index, {
      ...(layer.font ? { font: layer.font, font_style: layer.fontStyle } : {}),
      fill_color: layer.color,
      align: layer.align,
      ...(layer.shadow ? { shadow: true } : {}),
    });
  });

  const fade = Math.min(0.2, duration / 3);
  const key = (effect, param, seconds, value) =>
    commands.push({
      id: "effects.setParam",
      params: { clip, effect, param, value, time: secondsToTicks(seconds), keyframe: true },
    });

  key("opacity", "opacity", start, 0);
  key("opacity", "opacity", start + fade, 100);
  key("opacity", "opacity", start + duration - fade, 100);
  key("opacity", "opacity", start + duration - 1 / fps, 0);

  const [dx, dy] = layout.slide;
  if (dx || dy) {
    const center = [layout.width / 2, layout.height / 2];
    key("motion", "position", start, [center[0] + dx, center[1] + dy]);
    key("motion", "position", start + Math.min(0.45, duration / 2), center);
  }

  // Last, so the caller can check that no text was clipped.
  commands.push({ id: "graphics.list", params: { clip } });
  return commands;
}
