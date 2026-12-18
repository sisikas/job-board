"use client";

import { useEffect, useRef } from "react";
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

const COLOR_OPTIONS = ["#211C14", "#517228", "#4082A1", "#B7791F", "#A6452F", "#8A7F68"] as const;

function ToolbarButton({
  label,
  title,
  onClick,
  wide,
}: {
  label: string;
  title: string;
  onClick: () => void;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`h-7 rounded px-1.5 text-xs font-semibold cursor-pointer ${wide ? "min-w-7" : "min-w-7"}`}
      style={{ background: "#fff", color: "#333", boxShadow: "inset 0 0 0 1px #d0d0d0" }}
    >
      {label}
    </button>
  );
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

  useEffect(() => {
    const node = editorRef.current;
    if (!node) return;
    if (value === lastEmitted.current && node.innerHTML) return;
    const html = noteValueToEditorHtml(value);
    if (node.innerHTML !== html) node.innerHTML = html;
    lastEmitted.current = value;
  }, [value]);

  function emit() {
    const node = editorRef.current;
    if (!node) return;
    const next = sanitizeNoteHtml(node.innerHTML);
    lastEmitted.current = next;
    onChange(noteHtmlIsEmpty(next) ? "" : next);
  }

  function run(command: string, commandValue?: string) {
    const node = editorRef.current;
    if (!node) return;
    node.focus();
    document.execCommand(command, false, commandValue);
    emit();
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

  return (
    <div className="flex flex-col gap-0">
      <div
        className="flex flex-wrap items-center gap-1 rounded-t-lg px-2 py-1.5"
        style={{ background: "#ececec", border: "1px solid #d5d5d5", borderBottom: "none" }}
        role="toolbar"
        aria-label="Note formatting"
      >
        <select
          aria-label="Font family"
          defaultValue={FONT_OPTIONS[0].value}
          onMouseDown={(e) => e.stopPropagation()}
          onChange={(e) => applyFont(e.target.value)}
          className="h-7 rounded border border-[#d0d0d0] bg-white px-1.5 text-xs"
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
          className="h-7 rounded border border-[#d0d0d0] bg-white px-1.5 text-xs"
        >
          {SIZE_OPTIONS.map((size) => (
            <option key={size.value} value={size.value}>
              {size.label}
            </option>
          ))}
        </select>
        <ToolbarButton label="B" title="Bold" onClick={() => run("bold")} />
        <ToolbarButton label="I" title="Italic" onClick={() => run("italic")} />
        <ToolbarButton label="U" title="Underline" onClick={() => run("underline")} />
        <label
          title="Text color"
          className="inline-flex h-7 items-center gap-1 rounded border border-[#d0d0d0] bg-white px-1.5 text-xs"
        >
          <span aria-hidden="true">A</span>
          <input
            type="color"
            aria-label="Text color"
            defaultValue="#211C14"
            onMouseDown={(e) => e.preventDefault()}
            onChange={(e) => run("foreColor", e.target.value)}
            className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
        {COLOR_OPTIONS.map((color) => (
          <button
            key={color}
            type="button"
            title={`Text color ${color}`}
            aria-label={`Text color ${color}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run("foreColor", color)}
            className="h-5 w-5 rounded-full cursor-pointer"
            style={{ background: color, boxShadow: "inset 0 0 0 1px #d0d0d0" }}
          />
        ))}
        <ToolbarButton label="⟸" title="Align left" onClick={() => run("justifyLeft")} />
        <ToolbarButton label="↔" title="Align center" onClick={() => run("justifyCenter")} />
        <ToolbarButton label="⟹" title="Align right" onClick={() => run("justifyRight")} />
        <ToolbarButton label="1." title="Numbered list" onClick={() => run("insertOrderedList")} />
        <ToolbarButton label="•" title="Bulleted list" onClick={() => run("insertUnorderedList")} />
        <ToolbarButton label="→" title="Indent" onClick={() => run("indent")} />
        <ToolbarButton label="←" title="Outdent" onClick={() => run("outdent")} />
        <ToolbarButton label="“" title="Quote" onClick={() => run("formatBlock", "blockquote")} />
        <ToolbarButton
          label="Tx"
          title="Clear formatting"
          onClick={() => {
            run("removeFormat");
            run("formatBlock", "p");
          }}
        />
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
