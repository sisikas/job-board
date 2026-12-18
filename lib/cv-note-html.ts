/**
 * HTML helpers for CV review notes. Safe for client and server.
 * Existing plain-text notes stay plain until they are edited with the toolbar.
 */

const ALLOWED_TAGS = new Set([
  "p",
  "div",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "span",
  "ul",
  "ol",
  "li",
  "blockquote",
]);

const ALLOWED_STYLE_PROPS = new Set([
  "font-family",
  "font-size",
  "color",
  "text-align",
  "margin-left",
  "padding-left",
  "font-weight",
  "font-style",
  "text-decoration",
]);

const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|[a-z]+)$/i;
const SAFE_SIZE = /^\d{1,2}(?:\.\d+)?px$/;
const SAFE_LENGTH = /^\d{1,3}(?:\.\d+)?px$/;
const SAFE_ALIGN = /^(left|center|right|justify)$/;
const SAFE_WEIGHT = /^(normal|bold|[1-9]00)$/;
const SAFE_STYLE_FONT = /^(normal|italic)$/;
const SAFE_DECORATION = /^(none|underline)$/;

export type NoteHtmlNode =
  | { type: "text"; text: string }
  | { type: "el"; tag: string; style: Record<string, string>; children: NoteHtmlNode[] };

export function looksLikeNoteHtml(raw: string): boolean {
  return /<\/?(?:p|div|br|strong|b|em|i|u|span|ul|ol|li|blockquote)\b/i.test(raw);
}

export function escapeNoteHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function sanitizeStyle(raw: string): string {
  const kept: string[] = [];
  for (const part of raw.split(";")) {
    const idx = part.indexOf(":");
    if (idx < 0) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const value = part.slice(idx + 1).trim();
    if (!ALLOWED_STYLE_PROPS.has(prop) || !value) continue;
    if (prop === "color" && !SAFE_COLOR.test(value)) continue;
    if (prop === "font-size" && !SAFE_SIZE.test(value)) continue;
    if ((prop === "margin-left" || prop === "padding-left") && !SAFE_LENGTH.test(value)) continue;
    if (prop === "text-align" && !SAFE_ALIGN.test(value)) continue;
    if (prop === "font-weight" && !SAFE_WEIGHT.test(value)) continue;
    if (prop === "font-style" && !SAFE_STYLE_FONT.test(value)) continue;
    if (prop === "text-decoration" && !SAFE_DECORATION.test(value)) continue;
    if (prop === "font-family" && /[<>{}]/.test(value)) continue;
    kept.push(`${prop}: ${value}`);
  }
  return kept.join("; ");
}

function styleMap(raw: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const part of raw.split(";")) {
    const idx = part.indexOf(":");
    if (idx < 0) continue;
    map[part.slice(0, idx).trim().toLowerCase()] = part.slice(idx + 1).trim();
  }
  return map;
}

/** Drop unsafe tags and attributes. Plain text is returned unchanged. */
export function sanitizeNoteHtml(raw: string): string {
  if (!looksLikeNoteHtml(raw)) return raw;
  const withoutDanger = raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  return withoutDanger.replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (full, tagName: string, attrs: string) => {
    const tag = tagName.toLowerCase();
    const closing = full.startsWith("</");
    if (!ALLOWED_TAGS.has(tag)) return "";
    if (closing) return `</${tag}>`;
    if (tag === "br") return "<br>";
    const styleMatch = attrs.match(/\sstyle\s*=\s*("([^"]*)"|'([^']*)')/i);
    const style = sanitizeStyle(styleMatch?.[2] ?? styleMatch?.[3] ?? "");
    return style ? `<${tag} style="${style}">` : `<${tag}>`;
  });
}

const BULLET_LINE = /^([*\-\u2022\u2013]|\d+[.)])\s+/;

/** Turn stored note text into editor HTML without changing plain notes already saved. */
export function noteValueToEditorHtml(raw: string): string {
  if (!raw.trim()) return "";
  if (looksLikeNoteHtml(raw)) return sanitizeNoteHtml(raw);

  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  let listType: "ul" | "ol" | null = null;

  const closeList = () => {
    if (!listType) return;
    html.push(`</${listType}>`);
    listType = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      continue;
    }
    const bullet = trimmed.match(BULLET_LINE);
    if (bullet) {
      const numbered = /^\d+[.)]/.test(bullet[1]);
      const nextType = numbered ? "ol" : "ul";
      if (listType !== nextType) {
        closeList();
        html.push(`<${nextType}>`);
        listType = nextType;
      }
      html.push(`<li>${escapeNoteHtml(trimmed.replace(BULLET_LINE, ""))}</li>`);
      continue;
    }
    closeList();
    html.push(`<p>${escapeNoteHtml(trimmed)}</p>`);
  }
  closeList();
  return html.join("");
}

export function parseNoteHtml(raw: string): NoteHtmlNode[] {
  const html = sanitizeNoteHtml(looksLikeNoteHtml(raw) ? raw : noteValueToEditorHtml(raw));
  const root: NoteHtmlNode[] = [];
  const stack: { tag: string; style: Record<string, string>; children: NoteHtmlNode[] }[] = [];

  const current = () => (stack.length ? stack[stack.length - 1].children : root);

  const tokenRe = /<\/?([a-z0-9]+)([^>]*)>|([^<]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(html))) {
    if (match[3] != null) {
      const text = decodeEntities(match[3]);
      if (text) current().push({ type: "text", text });
      continue;
    }
    const tag = match[1].toLowerCase();
    const closing = match[0].startsWith("</");
    if (tag === "br") {
      current().push({ type: "el", tag: "br", style: {}, children: [] });
      continue;
    }
    if (closing) {
      while (stack.length) {
        const node = stack.pop()!;
        current().push({ type: "el", tag: node.tag, style: node.style, children: node.children });
        if (node.tag === tag) break;
      }
      continue;
    }
    const styleMatch = match[2].match(/\sstyle\s*=\s*"([^"]*)"/i);
    stack.push({ tag, style: styleMap(styleMatch?.[1] ?? ""), children: [] });
  }
  while (stack.length) {
    const node = stack.pop()!;
    current().push({ type: "el", tag: node.tag, style: node.style, children: node.children });
  }
  return root;
}

export function noteHtmlIsEmpty(raw: string): boolean {
  return !raw
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .trim();
}
