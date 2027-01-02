import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Accessibility,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  CloudUpload,
  FileText,
  History,
  House,
  Languages,
  LayoutDashboard,
  Library,
  ListChecks,
  LogOut,
  Menu,
  MessagesSquare,
  PenLine,
  Search,
  Settings,
  User,
  Video,
  Workflow,
  X,
} from "lucide-react";
import { Bilingual, translationFor } from "./Bilingual";
import { WorkspaceLogo } from "./Public";

// Keep the route and spoken label first. The extra terms are finder aliases.
export const links = [
  ["dashboard", "Dashboard", LayoutDashboard, "Study", "home"],
  ["library", "My library", Library, "Study", "notes documents"],
  ["upload", "Upload material", CloudUpload, "Study", "pdf document"],
  ["study", "Study space", BookOpen, "Study", "reader personal chat"],
  ["tutor", "AI tutor", MessagesSquare, "Study", "ask explain"],
  ["diagram", "Diagram explorer", Workflow, "Study", "diagrams"],
  [
    "glossary",
    "Technical glossary",
    Languages,
    "Study",
    "definitions vocabulary",
  ],
  ["videos", "Video learning", Video, "Study", "lessons"],
  ["quiz", "Assessments", ListChecks, "Practice", "test"],
  ["coach", "Exam coach", PenLine, "Practice", "answers"],
  ["revision", "Revision", History, "Practice", "review"],
  [
    "progress",
    "Progress and analytics",
    ChartNoAxesCombined,
    "You",
    "scores results",
  ],
  ["profile", "Profile", User, "You", "account"],
  [
    "accessibility",
    "Accessibility",
    Accessibility,
    "You",
    "preferences contrast font size reading",
  ],
  ["settings", "Settings", Settings, "You", "memory history"],
];
const destinations = [
  ...links,
  ["overview", "Material overview", FileText, "Study", "topics chapters"],
];
const shortcuts = [
  ["dashboard", "Home", House],
  ["study", "Study", BookOpen],
  ["tutor", "Tutor", MessagesSquare],
  ["quiz", "Quiz", ListChecks],
];

export function BottomBar({ page, open, show }) {
  return (
    <nav className="bottom-bar" aria-label="Shortcuts">
      {shortcuts.map(([id, label, Icon]) => (
        <Link
          key={id}
          to={"/" + id}
          aria-current={page === id ? "page" : undefined}
        >
          <Icon />
          {label}
        </Link>
      ))}
      <button aria-expanded={open} aria-haspopup="dialog" onClick={show}>
        <Menu />
        More
      </button>
    </nav>
  );
}

export function Sidebar({ page, open, close, logout, compact }) {
  const [collapsed, setCollapsed] = useState({});
  const drawer = useRef(null);
  useLayoutEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open, compact]);

  if (!open) return null;
  function dismiss() {
    if (compact) drawer.current.close();
    else close();
  }
  const current = page === "overview" ? "library" : page;
  const content = (
    <aside id="sidebar" aria-label="Workspace">
      <div className="row spread">
        <WorkspaceLogo />
        <button aria-label="Close sidebar" onClick={dismiss}>
          <X />
        </button>
      </div>
      <nav aria-label="Tools">
        {["Study", "Practice", "You"].map((group) => {
          const items = links.filter((item) => item[3] === group);
          const pinned = items.some(([id]) => id === current);
          const expanded = pinned || !collapsed[group];
          return (
            <div key={group} className="nav-group">
              <button
                className="nav-heading"
                aria-expanded={expanded}
                aria-disabled={pinned}
                title={pinned ? "The current section stays open" : undefined}
                aria-controls={"group-" + group}
                onClick={() => {
                  if (!pinned)
                    setCollapsed({ ...collapsed, [group]: expanded });
                }}
              >
                <Bilingual en={group} />
                {expanded ? <ChevronDown /> : <ChevronRight />}
              </button>
              <div id={"group-" + group} hidden={!expanded}>
                {items.map(([id, label, Icon]) => (
                  <Link
                    key={id}
                    to={"/" + id}
                    aria-current={page === id ? "page" : undefined}
                    onClick={compact ? dismiss : undefined}
                  >
                    <Icon />
                    <Bilingual en={label} />
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </nav>
      <button className="sign-out" onClick={logout}>
        <LogOut />
        <Bilingual en="Sign out" />
      </button>
    </aside>
  );
  return compact ? (
    <dialog
      ref={drawer}
      aria-label="Navigation"
      className="drawer"
      onClose={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      {content}
    </dialog>
  ) : (
    content
  );
}

export function ToolFinder() {
  const navigate = useNavigate();
  const dialog = useRef(null);
  const input = useRef(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const words = query.trim().toLowerCase().split(/\s+/);
  const results = destinations.filter(([id, label, , , aliases]) => {
    const text = [id, label, aliases, translationFor(label)]
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
  function show() {
    setQuery("");
    setIndex(0);
    dialog.current.showModal();
    dialog.current.querySelector("ul").scrollTop = 0;
    input.current.focus();
  }
  function choose(id) {
    dialog.current.close();
    navigate("/" + id);
  }
  useEffect(() => {
    function shortcut(event) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k")
        return;
      event.preventDefault();
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      show();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    dialog.current
      .querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [index, query]);
  function keyDown(event) {
    if (!results.length || event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      // Closing a dialog restores focus before the default Enter click.
      event.preventDefault();
      choose(results[index][0]);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setIndex((index + delta + results.length) % results.length);
    }
  }

  return (
    <>
      <button
        className="find-tool"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={show}
      >
        <Search /> Find a tool{" "}
        <kbd aria-hidden="true">
          {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}
        </kbd>
      </button>
      <dialog className="finder" ref={dialog} aria-label="Find a tool">
        <div className="row">
          <Search />
          <input
            ref={input}
            role="combobox"
            aria-label="Search tools and pages"
            placeholder="Search tools"
            aria-controls="tool-results"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-activedescendant={
              results.length ? "tool-" + results[index][0] : undefined
            }
            onKeyDown={keyDown}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
          />
          <button
            aria-label="Close finder"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <ul role="listbox" id="tool-results" aria-label="Tools and pages">
          {results.map(([id, label, Icon, group], i) => (
            <li
              key={id}
              role="option"
              id={"tool-" + id}
              aria-selected={index === i}
              onClick={() => choose(id)}
            >
              <Icon />
              <Bilingual en={label} />
              <small>{group}</small>
            </li>
          ))}
        </ul>
        {!results.length && (
          <p role="status">No matches. Try another tool or page.</p>
        )}
        <p className="finder-help">
          ↑ ↓ to move · Enter to open · Esc to close
        </p>
      </dialog>
    </>
  );
}
