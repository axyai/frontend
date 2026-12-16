"use client";

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import type { InlineMarks } from "@razzui/ui/chat/Conversation";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Avatar } from "@razzui/ui/people/Avatar";
import { listChatPeopleRows } from "@/lib/api/chats";
import { listItems } from "@/lib/api/library";
import { emptyLibraryQuery } from "@/lib/axya/LibraryAddress";
import { FileText } from "@razzui/ui/icons";
import { MENTION_PATTERN, detectMention, insertMention, mentionedPerson, type MentionMatch, type MentionPerson } from "@/lib/axya/Mentions";

/* Naming a person in a chat (lib/axya/Mentions.ts holds the rules). The chat's page wraps its thread in MentionPeople, which reads everyone who can read the chat except the reader (GET /chats/:id/people); the composer opens MentionMenu over itself on "@" through useMentionMenu, and a sent message draws each `@username` of someone here as their name on a faint tint through useMentionMarks. A chat only its owner reads has nobody to name, so "@" stays a character. */

const none: readonly MentionPerson[] = [];
/* Everyone in the chat, for what a bubble draws; and everyone but the reader, for what the composer offers. */
const People = createContext<readonly MentionPerson[]>(none);
const Others = createContext<readonly MentionPerson[]>(none);

export function MentionPeople({ chatId, me, children }: { chatId: string | null; me: string | null; children: ReactNode }) {
  const [loaded, setLoaded] = useState<{ chatId: string; people: MentionPerson[] } | null>(null);
  useEffect(() => {
    if (!chatId) return;
    const controller = new AbortController();
    listChatPeopleRows(chatId, controller.signal).then(
      (rows) => setLoaded({ chatId, people: rows.map((row) => ({ id: row.id, username: row.username, name: row.full_name?.trim() || row.username, avatarUrl: row.avatar_url })) }),
      /* Without the list "@" is a plain character and a mention stays as typed; the server still notifies whoever it names. */
      () => undefined,
    );
    return () => controller.abort();
  }, [chatId]);
  const people = useMemo(() => (loaded && loaded.chatId === chatId ? loaded.people : none), [loaded, chatId]);
  /* The reader is left out of what the composer offers, and kept for what a bubble draws: someone else may have named them. */
  const value = useMemo(() => ({ all: people, others: people.filter((person) => person.id !== me) }), [people, me]);
  return (
    <People.Provider value={value.all}>
      <Others.Provider value={value.others}>{children}</Others.Provider>
    </People.Provider>
  );
}

/* Papers an "@" can name: the person's own saved papers, read once per page the first time "@" is typed (the hundred most recently added), each with the short citation it writes into the message (its title, first author, year, and arXiv id or DOI), so the model knows exactly which paper is meant and Auto search can look it up. */
type MentionPaper = { id: string; title: string; authors: string; cite: string };
let papersRead: Promise<MentionPaper[]> | null = null;
function readPapers(): Promise<MentionPaper[]> {
  papersRead ??= listItems(emptyLibraryQuery, 1, 100).then(
    (page) =>
      page.items.map(({ id, paper }) => {
        const first = paper.authors[0]?.split(/\s+/).pop() ?? "";
        const who = paper.authors.length > 1 ? `${first} et al.` : first;
        const where = paper.arxiv_id ? `arXiv:${paper.arxiv_id}` : paper.doi ? `doi:${paper.doi}` : "";
        const facts = [who, paper.year ? String(paper.year) : "", where].filter(Boolean).join(", ");
        return { id, title: paper.title, authors: paper.authors.join(", "), cite: `“${paper.title}”${facts ? ` (${facts})` : ""}` };
      }),
    () => {
      papersRead = null;
      return [];
    },
  );
  return papersRead;
}

type Entry = { kind: "person"; person: MentionPerson } | { kind: "paper"; paper: MentionPaper };
const entryId = (menuId: string, entry: Entry) => `${menuId}-${entry.kind}-${entry.kind === "person" ? entry.person.id : entry.paper.id}`;
/* The "@word" just before the caret, at the start or after a space. */
const TOKEN = /(^|\s)@([^\s@]*)$/;

/* What an "@" could mean, over the composer on the popover surface, as the slash menu sits: the people in the chat, then the saved papers, each under its heading. The field keeps focus: its keys move the highlight, and the highlighted entry is its active descendant. */
function MentionMenu({ id, entries, selected, onPick }: { id: string; entries: Entry[]; selected: number; onPick: (entry: Entry) => void }) {
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  const row = "flex w-full min-w-0 items-center gap-2.5 px-2.5 py-1.5 align-left border-0 rounded-(--radius-item) bg-transparent text-foreground type-small transition-[background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover aria-selected:bg-surface-hover cursor-pointer";
  const heading = "px-2.5 pt-1.5 pb-1 type-tiny font-semibold text-muted-foreground";
  return (
    <div id={id} role="listbox" aria-label="Mention" className="absolute bottom-full left-0 z-20 mb-2 flex max-h-80 w-96 max-w-full flex-col gap-0.5 overflow-y-auto border border-line rounded-(--radius-popover) bg-(--popover) p-1 glass shadow-(--popover-shadow)">
      {entries.map((entry, index) => {
        const label = index === 0 || entries[index - 1].kind !== entry.kind ? (entry.kind === "person" ? "In this chat" : "Papers") : null;
        return (
          <div key={entryId(id, entry)} role="presentation" className="flex flex-col">
            {label && <div className={heading} role="presentation">{label}</div>}
            <button
              id={entryId(id, entry)}
              ref={index === selected ? current : null}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={index === selected}
              className={row}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onPick(entry)}
            >
              {entry.kind === "person" ? (
                <>
                  <Avatar name={entry.person.name} src={entry.person.avatarUrl ?? undefined} size="xs" aria-hidden="true" role={undefined} />
                  <Clamp className="min-w-0 flex-1 font-medium">{entry.person.name}</Clamp>
                  <span className="muted shrink-0 type-tiny">@{entry.person.username}</span>
                </>
              ) : (
                <>
                  <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <Clamp className="font-medium">{entry.paper.title}</Clamp>
                    <Clamp className="muted type-tiny">{entry.paper.authors}</Clamp>
                  </span>
                </>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* The composer's side: `onInput` after each change of the draft, `onKeyDown` before the field's own keys (true when it took the key), `menu` to draw inside the composer's positioned box, and `aria` for the field. "@" offers the chat's people (writing their @username) and the person's saved papers (writing the paper's short citation). */
export function useMentionMenu({ field, setDraft }: { field: RefObject<HTMLTextAreaElement | null>; setDraft: (text: string) => void }) {
  const people = useContext(Others);
  const id = useId();
  const [query, setQuery] = useState<{ match: MentionMatch | null; token: { start: number; text: string } | null } | null>(null);
  const [papers, setPapers] = useState<MentionPaper[]>([]);
  const [selected, setSelected] = useState(0);
  const term = query?.token?.text.toLowerCase() ?? "";
  const entries: Entry[] = query
    ? [
        ...(query.match?.people ?? []).map((person) => ({ kind: "person" as const, person })),
        ...(query.token ? papers.filter((paper) => !term || paper.title.toLowerCase().includes(term) || paper.authors.toLowerCase().includes(term)).slice(0, 6).map((paper) => ({ kind: "paper" as const, paper })) : []),
      ]
    : [];
  const open = entries.length > 0;
  const close = () => setQuery(null);
  const pick = (entry: Entry) => {
    const input = field.current;
    if (!query || !input) return;
    const caret = input.selectionStart ?? input.value.length;
    let next: { text: string; caret: number };
    if (entry.kind === "person" && query.match) next = insertMention(input.value, query.match, caret, entry.person);
    else if (entry.kind === "paper" && query.token) {
      const text = `${input.value.slice(0, query.token.start)}${entry.paper.cite} ${input.value.slice(caret)}`;
      next = { text, caret: query.token.start + entry.paper.cite.length + 1 };
    } else return;
    setDraft(next.text);
    close();
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(next.caret, next.caret);
    });
  };
  return {
    open,
    onInput(value: string, caret: number) {
      const before = value.slice(0, caret);
      const found = TOKEN.exec(before);
      const token = found ? { start: caret - found[2].length - 1, text: found[2] } : null;
      const match = people.length ? detectMention(value, caret, people) : null;
      if (token && !papers.length) void readPapers().then(setPapers);
      setQuery(match || token ? { match, token } : null);
      setSelected(0);
    },
    onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): boolean {
      if (!open) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setSelected((index) => (index + (event.key === "ArrowDown" ? 1 : entries.length - 1)) % entries.length);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        pick(entries[selected] ?? entries[0]);
        return true;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return true;
      }
      return false;
    },
    aria: open ? { "aria-controls": id, "aria-activedescendant": entries[selected] ? entryId(id, entries[selected]) : undefined } : null,
    menu: open ? <MentionMenu id={id} entries={entries} selected={Math.min(selected, entries.length - 1)} onPick={pick} /> : null,
  };
}

/* A sent message's mentions: each `@username` of someone in the chat reads as their name on a faint tint, so a reader can tell it is a person and not a word; one that names nobody here stays as typed. */
export function useMentionMarks(): InlineMarks | undefined {
  const people = useContext(People);
  return useMemo(
    () =>
      people.length
        ? {
            pattern: MENTION_PATTERN,
            render: (part: string, key: string) => {
              const person = mentionedPerson(part, people);
              return person ? (
                <span key={key} className="rounded-(--radius-inset) bg-[color-mix(in_oklch,var(--accent)_12%,transparent)] px-[3px] font-medium" data-mention={person.username}>
                  {person.name}
                </span>
              ) : (
                part
              );
            },
          }
        : undefined,
    [people],
  );
}
