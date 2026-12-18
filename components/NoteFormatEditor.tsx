"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { noteHtmlIsEmpty, noteValueToEditorHtml, sanitizeNoteHtml } from "@/lib/cv-note-html";

const FONT_OPTIONS = [
  { label: "Sans Serif", value: "Bricolage Grotesque" },
  { label: "Serif", value: "Georgia" },
  { label: "Mono", value: "Courier New" },
] as const;

const SIZE_OPTIONS = [
  { label: "12", value: "12px" },
  { label: "13", value: "13px" },
  { label: "15", value: "15px" },
  { label: "18", value: "18px" },
] as const;

const COLOR_OPTIONS = ["#211C14", "#517228", "#4082A1", "#B7791F", "#A6452F", "#8A7F68", "#FFFFFF"] as const;

const ALIGN_OPTIONS = [
  { id: "left", label: "Align left", command: "justifyLeft" },
  { id: "center", label: "Align center", command: "justifyCenter" },
  { id: "right", label: "Align right", command: "justifyRight" },
] as const;

type AlignId = (typeof ALIGN_OPTIONS)[number]["id"];

type ToolbarMarks = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  ordered: boolean;
  bullet: boolean;
  quote: boolean;
  align: AlignId;
  color: string;
};

const EMPTY_MARKS: ToolbarMarks = {
  bold: false,
  italic: false,
  underline: false,
  ordered: false,
  bullet: false,
  quote: false,
  align: "left",
  color: "#211C14",
};

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function Divider() {
  return <span className="note-toolbar-divider" aria-hidden="true" />;
}

function ToolbarButton({
  title,
  active,
  onClick,
  children,
}: {
  title: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active ? "true" : "false"}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`note-toolbar-btn${active ? " is-active" : ""}`}
    >
      {children}
    </button>
  );
}

function readMarks(): ToolbarMarks {
  const commandOn = (command: string) => {
    try {
      return document.queryCommandState(command);
    } catch {
      return false;
    }
  };
  let align: AlignId = "left";
  if (commandOn("justifyCenter")) align = "center";
  else if (commandOn("justifyRight")) align = "right";
  let color = "#211C14";
  try {
    const raw = String(document.queryCommandValue("foreColor") || "");
    if (raw) color = raw.startsWith("#") || raw.startsWith("rgb") ? raw : color;
  } catch {
    color = "#211C14";
  }
  let quote = false;
  try {
    quote = String(document.queryCommandValue("formatBlock") || "")
      .toLowerCase()
      .includes("blockquote");
  } catch {
    quote = false;
  }
  return {
    bold: commandOn("bold"),
    italic: commandOn("italic"),
    underline: commandOn("underline"),
    ordered: commandOn("insertOrderedList"),
    bullet: commandOn("insertUnorderedList"),
    quote,
    align,
    color,
  };
}

export function NoteFormatEditor({
  id,
  value,
  onChange,
  placeholder,
  minHeight = 120,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  minHeight?: number;
  "aria-label"?: string;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmitted = useRef(value);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [marks, setMarks] = useState<ToolbarMarks>(EMPTY_MARKS);
  const [openMenu, setOpenMenu] = useState<"color" | "align" | null>(null);

  useEffect(() => {
    const node = editorRef.current;
    if (!node) return;
    if (value === lastEmitted.current && node.innerHTML) return;
    const html = noteValueToEditorHtml(value);
    if (node.innerHTML !== html) node.innerHTML = html;
    lastEmitted.current = value;
  }, [value]);

  useEffect(() => {
    const refresh = () => {
      const node = editorRef.current;
      const selection = document.getSelection();
      if (!node || !selection || selection.rangeCount === 0) return;
      if (!node.contains(selection.anchorNode)) return;
      setMarks(readMarks());
    };
    const closeMenus = (event: MouseEvent) => {
      if (!toolbarRef.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    document.addEventListener("selectionchange", refresh);
    document.addEventListener("mousedown", closeMenus);
    return () => {
      document.removeEventListener("selectionchange", refresh);
      document.removeEventListener("mousedown", closeMenus);
    };
  }, []);

  function emit() {
    const node = editorRef.current;
    if (!node) return;
    const next = sanitizeNoteHtml(node.innerHTML);
    lastEmitted.current = next;
    onChange(noteHtmlIsEmpty(next) ? "" : next);
    setMarks(readMarks());
  }

  function run(command: string, commandValue?: string) {
    const node = editorRef.current;
    if (!node) return;
    node.focus();
    document.execCommand(command, false, commandValue);
    emit();
    setOpenMenu(null);
  }

  function applyFont(family: string) {
    run("fontName", family);
  }

  function applySize(size: string) {
    const node = editorRef.current;
    if (!node) return;
    node.focus();
    document.execCommand("fontSize", false, "4");
    node.querySelectorAll("font[size]").forEach((font) => {
      const span = document.createElement("span");
      span.style.fontSize = size;
      span.innerHTML = font.innerHTML;
      font.replaceWith(span);
    });
    emit();
  }

  const empty = noteHtmlIsEmpty(value);
  const alignIcon =
    marks.align === "center" ? (
      <Icon>
        <path d="M4 6h16M7 12h10M5 18h14" />
      </Icon>
    ) : marks.align === "right" ? (
      <Icon>
        <path d="M4 6h16M10 12h10M7 18h13" />
      </Icon>
    ) : (
      <Icon>
        <path d="M4 6h16M4 12h10M4 18h13" />
      </Icon>
    );

  return (
    <div className="flex flex-col gap-0">
      <div
        ref={toolbarRef}
        className="note-toolbar"
        role="toolbar"
        aria-label="Note formatting"
      >
        <select
          aria-label="Font family"
          defaultValue={FONT_OPTIONS[0].value}
          onMouseDown={(e) => e.stopPropagation()}
          onChange={(e) => applyFont(e.target.value)}
          className="note-toolbar-select note-toolbar-font"
        >
          {FONT_OPTIONS.map((font) => (
            <option key={font.label} value={font.value}>
              {font.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Text size"
          defaultValue="15px"
          onChange={(e) => applySize(e.target.value)}
          className="note-toolbar-select note-toolbar-size"
        >
          {SIZE_OPTIONS.map((size) => (
            <option key={size.value} value={size.value}>
              {size.label}
            </option>
          ))}
        </select>

        <Divider />

        <ToolbarButton title="Bold" active={marks.bold} onClick={() => run("bold")}>
          <Icon>
            <path d="M7 5h6.2a3.3 3.3 0 0 1 0 6.6H7z" />
            <path d="M7 11.6h7a3.4 3.4 0 0 1 0 6.8H7z" />
          </Icon>
        </ToolbarButton>
        <ToolbarButton title="Italic" active={marks.italic} onClick={() => run("italic")}>
          <Icon>
            <path d="M10 5h8M6 19h8M14 5l-4 14" />
          </Icon>
        </ToolbarButton>
        <ToolbarButton title="Underline" active={marks.underline} onClick={() => run("underline")}>
          <Icon>
            <path d="M7 5v6a5 5 0 0 0 10 0V5" />
            <path d="M6 19h12" />
          </Icon>
        </ToolbarButton>

        <div className="note-toolbar-menu">
          <button
            type="button"
            title="Text color"
            aria-label="Text color"
            aria-expanded={openMenu === "color"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpenMenu((current) => (current === "color" ? null : "color"))}
            className={`note-toolbar-btn note-toolbar-split${openMenu === "color" ? " is-active" : ""}`}
          >
            <span className="note-toolbar-color-icon">
              A
              <span className="note-toolbar-swatch" style={{ background: marks.color }} />
            </span>
            <span className="note-toolbar-caret" aria-hidden="true">
              ▾
            </span>
          </button>
          {openMenu === "color" && (
            <div className="note-toolbar-popover" role="menu" aria-label="Text color choices">
              {COLOR_OPTIONS.map((color) => (
                <button
                  key={color}
                  type="button"
                  role="menuitem"
                  title={`Text color ${color}`}
                  aria-label={`Text color ${color}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => run("foreColor", color)}
                  className="note-toolbar-color-choice"
                  style={{ background: color }}
                />
              ))}
              <label className="note-toolbar-custom-color" title="Custom text color">
                <input
                  type="color"
                  aria-label="Custom text color"
                  defaultValue="#211C14"
                  onMouseDown={(e) => e.preventDefault()}
                  onChange={(e) => run("foreColor", e.target.value)}
                />
              </label>
            </div>
          )}
        </div>

        <Divider />

        <div className="note-toolbar-menu">
          <button
            type="button"
            title="Alignment"
            aria-label="Alignment"
            aria-expanded={openMenu === "align"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpenMenu((current) => (current === "align" ? null : "align"))}
            className={`note-toolbar-btn note-toolbar-split${openMenu === "align" ? " is-active" : ""}`}
          >
            {alignIcon}
            <span className="note-toolbar-caret" aria-hidden="true">
              ▾
            </span>
          </button>
          {openMenu === "align" && (
            <div className="note-toolbar-popover note-toolbar-align-menu" role="menu" aria-label="Alignment choices">
              {ALIGN_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="menuitem"
                  title={option.label}
                  aria-label={option.label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => run(option.command)}
                  className={`note-toolbar-btn${marks.align === option.id ? " is-active" : ""}`}
                >
                  {option.id === "center" ? (
                    <Icon>
                      <path d="M4 6h16M7 12h10M5 18h14" />
                    </Icon>
                  ) : option.id === "right" ? (
                    <Icon>
                      <path d="M4 6h16M10 12h10M7 18h13" />
                    </Icon>
                  ) : (
                    <Icon>
                      <path d="M4 6h16M4 12h10M4 18h13" />
                    </Icon>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <Divider />

        <ToolbarButton title="Numbered list" active={marks.ordered} onClick={() => run("insertOrderedList")}>
          <Icon>
            <path d="M10 7h10M10 12h10M10 17h10" />
            <path d="M5 6.5h1.5V10" />
            <path d="M4.5 13.2c.4-.5 1.6-.5 1.8.3.2.7-.6 1.1-1.3 1.6H7" />
            <path d="M4.6 17.2c.5-.4 1.7-.3 1.8.5 0 .7-.8 1-1.5 1 .8 0 1.6.3 1.5 1-.1.7-1.3.8-1.8.4" />
          </Icon>
        </ToolbarButton>
        <ToolbarButton title="Bulleted list" active={marks.bullet} onClick={() => run("insertUnorderedList")}>
          <Icon>
            <path d="M10 7h10M10 12h10M10 17h10" />
            <circle cx="6" cy="7" r="1.1" fill="currentColor" stroke="none" />
            <circle cx="6" cy="12" r="1.1" fill="currentColor" stroke="none" />
            <circle cx="6" cy="17" r="1.1" fill="currentColor" stroke="none" />
          </Icon>
        </ToolbarButton>

        <Divider />

        <ToolbarButton title="Outdent" onClick={() => run("outdent")}>
          <Icon>
            <path d="M10 7h10M10 12h10M10 17h10" />
            <path d="M7 9 4 12l3 3" />
          </Icon>
        </ToolbarButton>
        <ToolbarButton title="Indent" onClick={() => run("indent")}>
          <Icon>
            <path d="M10 7h10M10 12h10M10 17h10" />
            <path d="M4 9l3 3-3 3" />
          </Icon>
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          title="Quote"
          active={marks.quote}
          onClick={() => run("formatBlock", marks.quote ? "p" : "blockquote")}
        >
          <Icon>
            <path d="M8 17H5.5A2.5 2.5 0 0 1 3 14.5V12a4 4 0 0 1 4-4h1v3H7a1 1 0 0 0-1 1v1h2z" />
            <path d="M18 17h-2.5A2.5 2.5 0 0 1 13 14.5V12a4 4 0 0 1 4-4h1v3h-1a1 1 0 0 0-1 1v1h2z" />
          </Icon>
        </ToolbarButton>
        <ToolbarButton
          title="Clear formatting"
          onClick={() => {
            run("removeFormat");
            run("formatBlock", "p");
          }}
        >
          <Icon>
            <path d="M5 7h9" />
            <path d="M9.5 7 8 17" />
            <path d="M14 14l5 5M19 14l-5 5" />
          </Icon>
        </ToolbarButton>
      </div>
      <div className="relative">
        {empty && placeholder && (
          <span className="pointer-events-none absolute left-3.5 top-3 text-[15px] text-[#8A7F68]">
            {placeholder}
          </span>
        )}
        <div
          id={id}
          ref={editorRef}
          role="textbox"
          aria-multiline="true"
          aria-label={ariaLabel}
          contentEditable
          suppressContentEditableWarning
          onInput={emit}
          onBlur={emit}
          onKeyUp={() => setMarks(readMarks())}
          onMouseUp={() => setMarks(readMarks())}
          className="note-html w-full rounded-b-lg p-3.5 text-[15px] leading-relaxed outline-none"
          style={{
            minHeight,
            background: "#FDFAF6",
            border: "1.5px solid #E4D7B4",
            color: "#211C14",
          }}
        />
      </div>
    </div>
  );
}

export function NoteHtmlView({ raw, className }: { raw: string; className?: string }) {
  const html = noteValueToEditorHtml(raw);
  if (!html) return null;
  return (
    <div
      className={`note-html ${className ?? ""}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
