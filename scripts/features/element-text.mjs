/**
 * How one plan element reads as text: its template, its screen position, and
 * the strings inside it. Shared by the HyperFrames and FilmCraft renderers.
 *
 * Pure: no filesystem access and no child processes.
 */

export function elementTemplate(element, text, data) {
  if (element.type === "custom" || element.template === "custom") return "custom";
  if (element.template) return String(element.template);
  const role = String(element.role || "").toLowerCase();
  switch (String(element.type || "")) {
    case "letreiro":
      return role === "chapter" || role === "section" ? "chapter" : "title";
    case "caption-emphasis":
      return "emphasis";
    case "lower-third":
      return "lower-third";
    case "lista":
      return "list";
    case "end-card":
      return "end-card";
    case "broll":
      return "broll";
    case "parallax":
      return "parallax";
    case "canvas":
      return "canvas";
    case "grafico":
      if (element.chart) return "chart";
      if (data.rows || /\d/.test(text) && /→|->|a\s|para/i.test(text)) return "counter";
      if (data.nodes || /→|->|=|\+|·/.test(text)) return "diagram";
      if (String(data.command || "").length) return "terminal";
      return "callout";
    default:
      return "callout";
  }
}

export function elementPosition(element, template, data) {
  const explicit = String(element.position || data.position || "");
  if (["top-left", "top-right", "bottom-left", "bottom-right", "center", "center-left"].includes(explicit)) {
    return explicit;
  }
  if (template === "custom") return "center";
  switch (template) {
    case "chapter":
    case "title":
      return "center-left";
    case "parallax":
      return "center-left";
    case "canvas":
      return "center";
    case "counter":
      return "top-right";
    case "diagram":
      return "bottom-right";
    case "emphasis":
      return "bottom-center";
    case "lower-third":
    case "list":
    case "callout":
    case "terminal":
      return "bottom-left";
    case "end-card":
      return "center";
    default:
      return "bottom-right";
  }
}

export function listItems(text, data) {
  if (Array.isArray(data.items) && data.items.length) {
    return data.items.map((item) => (typeof item === "string" ? item : item?.label || item?.text || "")).filter(Boolean);
  }
  return String(text || "")
    .split(/\s*(?:·|\||,|\n)\s*/g)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 6);
}

export function splitLowerThird(text, data) {
  if (data.name || data.role) {
    return { name: String(data.name || "").trim(), role: String(data.role || "").trim() };
  }
  const parts = String(text || "")
    .split(/\s*(?:·|—|–|\|)\s*/g)
    .map((part) => part.trim())
    .filter(Boolean);
  return { name: parts[0] || "", role: parts.slice(1).join(" · ") };
}

export function emphasisParts(text, data) {
  return {
    text: String(data.text ?? text ?? "").trim(),
    strike: String(data.strike ?? "").trim(),
    tag: String(data.tag ?? "").trim(),
  };
}
