"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
} from "@tiptap/react";
import type { EditorView } from "@tiptap/pm/view";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Braces,
  Code2,
  FileText,
  FolderKanban,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { WikiLinkNode } from "./wikilink";
import { getWikiTargets, wikiKindLabel } from "@/lib/links";
import { useAppStore } from "@/lib/store";
import type { WikiKind, WikiTarget } from "@/lib/types";
import { useUiStore } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

export interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  editable?: boolean;
  autoFocus?: boolean;
  compact?: boolean;
}

interface ActiveSuggestion {
  /** Document position of the first "[" of "[[" */
  from: number;
  /** Cursor position (end of the query) */
  to: number;
  query: string;
  x: number;
  y: number;
  items: WikiTarget[];
}

const KIND_ICONS: Record<WikiKind, LucideIcon> = {
  note: FileText,
  task: ListTodo,
  project: FolderKanban,
};

const SUGGESTION_REGEX = /\[\[([^\[\]\n]*)$/;

function createExtensions(placeholder: string) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true },
    }),
    Placeholder.configure({ placeholder }),
    WikiLinkNode,
  ];
}

function ToolbarButton({
  title,
  onClick,
  active = false,
  disabled = false,
  children,
}: {
  title: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      // Keep the editor selection when clicking a toolbar button.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "grid h-9 w-9 place-items-center rounded-md text-muted transition hover:bg-surface-3 hover:text-fg disabled:pointer-events-none disabled:opacity-30 sm:h-7 sm:w-7",
        active && "bg-surface-3 text-accent",
      )}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Write something…",
  className,
  editable = true,
  autoFocus = false,
  compact = false,
}: RichTextEditorProps) {
  const [extensions] = useState(() => createExtensions(placeholder));
  const editorRef = useRef<Editor | null>(null);
  const onChangeRef = useRef(onChange);
  const lastEmittedRef = useRef(value);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [suggestion, setSuggestion] = useState<ActiveSuggestion | null>(null);
  const suggestionRef = useRef<ActiveSuggestion | null>(null);
  const highlightRef = useRef(0);
  const [highlight, setHighlight] = useState(0);
  const insertTargetRef = useRef<(target: WikiTarget) => void>(() => undefined);

  onChangeRef.current = onChange;

  const emitNow = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    const html = ed.isEmpty ? "" : ed.getHTML();
    if (html === lastEmittedRef.current) return;
    lastEmittedRef.current = html;
    onChangeRef.current(html);
  }, []);

  const updateSuggestion = useCallback((ed: Editor) => {
    let next: ActiveSuggestion | null = null;
    const { selection } = ed.state;

    if (selection.empty) {
      const { $from } = selection;
      if ($from.parent.isTextblock) {
        const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
        const match = SUGGESTION_REGEX.exec(textBefore);
        if (match) {
          const from = $from.pos - match[0].length;
          const query = match[1];
          const coords = ed.view.coordsAtPos(selection.from);
          const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1280;
          const viewportHeight = typeof window !== "undefined" ? window.innerHeight : 800;
          const x = Math.max(8, Math.min(coords.left, viewportWidth - 304));
          const rawTop = coords.bottom + 6;
          const y =
            rawTop + 290 > viewportHeight ? Math.max(8, coords.top - 296) : rawTop;

          const targets = getWikiTargets(useAppStore.getState());
          const q = query.trim().toLowerCase();
          let items = q
            ? targets.filter(
                (t) =>
                  t.label.toLowerCase().includes(q) ||
                  wikiKindLabel(t.kind).toLowerCase().includes(q),
              )
            : targets;
          if (q) {
            items = [...items].sort(
              (a, b) =>
                Number(b.label.toLowerCase().startsWith(q)) -
                Number(a.label.toLowerCase().startsWith(q)),
            );
          }

          next = { from, to: selection.from, query, x, y, items: items.slice(0, 8) };
        }
      }
    }

    const prev = suggestionRef.current;
    if (!next || !prev || prev.query !== next.query || prev.from !== next.from) {
      highlightRef.current = 0;
      setHighlight(0);
    }
    suggestionRef.current = next;
    setSuggestion(next);
  }, []);

  const insertTarget = useCallback((target: WikiTarget) => {
    const ed = editorRef.current;
    const active = suggestionRef.current;
    if (!ed || !active) return;
    ed.chain()
      .focus()
      .insertContentAt(
        { from: active.from, to: active.to },
        [
          {
            type: "wikiLink",
            attrs: { targetId: target.id, label: target.label, kind: target.kind },
          },
          { type: "text", text: " " },
        ],
      )
      .run();
    suggestionRef.current = null;
    setSuggestion(null);
  }, []);
  insertTargetRef.current = insertTarget;

  const closeSuggestion = useCallback(() => {
    suggestionRef.current = null;
    setSuggestion(null);
  }, []);

  const handleKeyDown = useCallback(
    (_view: EditorView, event: KeyboardEvent): boolean => {
      const active = suggestionRef.current;
      if (!active) return false;
      const items = active.items;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        if (items.length > 0) {
          const next = (highlightRef.current + 1) % items.length;
          highlightRef.current = next;
          setHighlight(next);
        }
        return true;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        if (items.length > 0) {
          const next = (highlightRef.current - 1 + items.length) % items.length;
          highlightRef.current = next;
          setHighlight(next);
        }
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        if (items.length === 0) {
          closeSuggestion();
          return false;
        }
        event.preventDefault();
        insertTargetRef.current(items[Math.min(highlightRef.current, items.length - 1)]);
        return true;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        closeSuggestion();
        return true;
      }
      return false;
    },
    [closeSuggestion],
  );

  const editorProps = useMemo(
    () => ({
      attributes: { class: "focus:outline-none" },
      handleKeyDown,
    }),
    [handleKeyDown],
  );

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    content: value || "",
    extensions,
    editorProps,
    onUpdate: ({ editor: ed }) => {
      updateSuggestion(ed);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null;
        emitNow();
      }, 250);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      updateSuggestion(ed);
    },
    onBlur: () => {
      closeSuggestion();
      if (debounceRef.current) emitNow();
    },
  });

  // Keep refs and editability in sync.
  useEffect(() => {
    editorRef.current = editor;
    if (editor) editor.setEditable(editable);
  }, [editor, editable]);

  // Sync external value changes (e.g. "Refresh journal") when not focused.
  useEffect(() => {
    if (!editor) return;
    if (value === lastEmittedRef.current) return;
    if (editor.isFocused) return;
    editor.commands.setContent(value || "", { emitUpdate: false });
    lastEmittedRef.current = value;
  }, [value, editor]);

  // Autofocus once mounted.
  useEffect(() => {
    if (editor && autoFocus) editor.commands.focus("end");
  }, [editor, autoFocus]);

  // Flush a pending debounced change when the editor unmounts (e.g. switching notes).
  useEffect(() => {
    return () => {
      if (!debounceRef.current) return;
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed) return;
      const html = ed.isEmpty ? "" : ed.getHTML();
      if (html !== lastEmittedRef.current) {
        lastEmittedRef.current = html;
        onChangeRef.current(html);
      }
    };
  }, []);

  const activeState = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      if (!ed) return null;
      return {
        bold: ed.isActive("bold"),
        italic: ed.isActive("italic"),
        strike: ed.isActive("strike"),
        h1: ed.isActive("heading", { level: 1 }),
        h2: ed.isActive("heading", { level: 2 }),
        bullet: ed.isActive("bulletList"),
        ordered: ed.isActive("orderedList"),
        quote: ed.isActive("blockquote"),
        code: ed.isActive("codeBlock"),
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
      };
    },
  });

  const handleWrapperClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    const link = target?.closest("[data-wiki-link]");
    if (!link) return;
    const targetId = link.getAttribute("data-wiki-link");
    const kind = (link.getAttribute("data-kind") || "note") as WikiKind;
    if (targetId) {
      event.preventDefault();
      useUiStore.getState().navigateToWiki(kind, targetId);
    }
  };

  const showToolbar = editable && editor !== null;

  return (
    <div>
      <div
        className={cn(
          "flex min-h-0 flex-col rounded-xl border border-line bg-surface-2/60 transition-colors focus-within:border-line-strong",
          className,
        )}
      >
        {showToolbar && editor ? (
          <div className="flex flex-wrap items-center gap-0.5 border-b border-line px-1.5 py-1">
            <ToolbarButton
              title="Bold (Ctrl+B)"
              active={activeState?.bold ?? false}
              onClick={() => editor.chain().focus().toggleBold().run()}
            >
              <Bold className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              title="Italic (Ctrl+I)"
              active={activeState?.italic ?? false}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            >
              <Italic className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              title="Strikethrough"
              active={activeState?.strike ?? false}
              onClick={() => editor.chain().focus().toggleStrike().run()}
            >
              <Strikethrough className="h-3.5 w-3.5" />
            </ToolbarButton>
            <span className="mx-1 h-4 w-px bg-line" />
            <ToolbarButton
              title="Heading 1"
              active={activeState?.h1 ?? false}
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            >
              <Heading1 className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              title="Heading 2"
              active={activeState?.h2 ?? false}
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            >
              <Heading2 className="h-3.5 w-3.5" />
            </ToolbarButton>
            <span className="mx-1 h-4 w-px bg-line" />
            <ToolbarButton
              title="Bullet list"
              active={activeState?.bullet ?? false}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
            >
              <List className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              title="Numbered list"
              active={activeState?.ordered ?? false}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              title="Blockquote"
              active={activeState?.quote ?? false}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
            >
              <Quote className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              title="Code block"
              active={activeState?.code ?? false}
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            >
              <Code2 className="h-3.5 w-3.5" />
            </ToolbarButton>
            <span className="mx-1 h-4 w-px bg-line" />
            <ToolbarButton
              title="Insert a [[wiki link]]"
              onClick={() => editor.chain().focus().insertContent("[[").run()}
            >
              <Braces className="h-3.5 w-3.5" />
            </ToolbarButton>
            <span className="ml-auto" />
            <ToolbarButton
              title="Undo"
              disabled={!(activeState?.canUndo ?? false)}
              onClick={() => editor.chain().focus().undo().run()}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              title="Redo"
              disabled={!(activeState?.canRedo ?? false)}
              onClick={() => editor.chain().focus().redo().run()}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </ToolbarButton>
          </div>
        ) : null}

        <div
          onClick={handleWrapperClick}
          className={cn(
            "scroll-thin min-h-0 flex-1 overflow-y-auto px-3.5 py-3",
            compact ? "[&_.tiptap]:min-h-[80px]" : "[&_.tiptap]:min-h-[280px]",
          )}
        >
          <EditorContent editor={editor} />
        </div>
      </div>

      {suggestion ? (
        <div
          role="listbox"
          aria-label="Link to a note, task, or project"
          className="content-anim fixed z-[80] w-72 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-line-strong bg-surface-2 shadow-2xl shadow-black/60"
          style={{ left: suggestion.x, top: suggestion.y }}
        >
          <div className="border-b border-line px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
            Link to…
          </div>
          {suggestion.items.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-muted">
              No matching note, task or project
            </div>
          ) : (
            <ul className="scroll-thin max-h-64 overflow-y-auto p-1">
              {suggestion.items.map((item, index) => {
                const Icon = KIND_ICONS[item.kind];
                return (
                  <li key={`${item.kind}:${item.id}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={index === highlight}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => {
                        highlightRef.current = index;
                        setHighlight(index);
                      }}
                      onClick={() => insertTargetRef.current(item)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg px-2 py-2.5 text-left text-sm transition sm:py-1.5",
                        index === highlight
                          ? "bg-surface-3 text-fg"
                          : "text-muted hover:bg-surface-3/60 hover:text-fg",
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted">
                        {wikiKindLabel(item.kind)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
