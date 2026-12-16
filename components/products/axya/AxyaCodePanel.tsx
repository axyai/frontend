"use client";

import { useEffect, useLayoutEffect, useRef, useState, type Ref, type RefObject } from "react";
import { History, WrapText } from "@razzui/ui/icons";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Skeleton } from "@/components/feedback/EmptyState";
import { TypingIndicator } from "@razzui/ui/people/Presence";
import { SaveStatus, type SaveState } from "@razzui/ui/feedback/SaveStatus";
import { Select, type SelectEntry } from "@razzui/ui/pickers/Select";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { CodeEditor, type CodeRemote } from "@razzui/ui/content/CodeEditor";
import type { CodeLanguage } from "@razzui/ui/content/CodeTokenizer";
import { CopyButton } from "@razzui/ui/content/CopyButton";
import { axyaPanelPeople } from "@/lib/axya/ChatPeople";
import { currentAxyaPanelVersion, saveAxyaPanelVersion, setAxyaPanelEditing, useAxyaPanelHistory } from "@/lib/axya/PanelVersions";
import { PRESENCE_TICK, useSimulatedCursors, useSimulatedTyping } from "@/lib/presence/useSimulatedPresence";

/* Port of Axya's panels/CodeEditorPanel.tsx for the Panels sidebar's Code tab, on the kit's CodeEditor instead of Monaco, with the save indicator and autosave of PanelsSidebar's getSaveStatus and usePanelContent. The same two-row header as every panel sits above one A4 frame: the current version and the save state, then the language, soft wrap (on by default, as the product's wordWrap is), Copy, and History when the host offers it. A change marks Unsaved and saves 5 seconds after the last one (the product's autoSaveInterval for code) or at once on Mod+S, through lib/axya/PanelVersions.ts as Maryam Mirzakhani, with the language stored on the version (a language change alone, for which the store adds no version, is held for that version until the code is next saved); while changes are unsaved Maryam Mirzakhani is among the history's editors, so the History tab's Restore waits; a restore that still arrives replaces the text only while nothing is unsaved, and otherwise the next save writes over it, as last-save-wins does in the product. Not ported: Monaco and its folding and IntelliSense, Yjs sync, one history per chat (the kit keeps one sample Code history), and the product's Mod+Z and Mod+Y stepping through saved versions (useVersionNavigation takes those keys from text undo in the capture phase, and with restores appending a new current version, repeated presses would swap the two newest versions); here Mod+Z and Mod+Y are the editor's text undo, and versions are stepped from the History tab. Collaborators are sample state: in a chat (`chatId`), the people lib/axya/ChatPeople.ts puts on the Code panel, and otherwise Emmy Noether's selection on a phrase, found by its text so it follows edits, and Srinivasa Ramanujan's wandering pointer. */

/* The product's thirteen languages; the tokenizer colors six of them. */
export const axyaCodeLanguages = [
  { id: "python", label: "Python", colored: "python" },
  { id: "javascript", label: "JavaScript", colored: "js" },
  { id: "typescript", label: "TypeScript", colored: "ts" },
  { id: "css", label: "CSS", colored: "css" },
  { id: "json", label: "JSON", colored: "json" },
  { id: "latex", label: "LaTeX", colored: "latex" },
  { id: "cpp", label: "C++", colored: "cpp" },
  { id: "sql", label: "SQL", colored: "sql" },
  { id: "html", label: "HTML" },
  { id: "markdown", label: "Markdown" },
  { id: "java", label: "Java" },
  { id: "rust", label: "Rust" },
  { id: "go", label: "Go" },
] as const satisfies readonly { id: string; label: string; colored?: CodeLanguage }[];
export type AxyaCodeLanguage = (typeof axyaCodeLanguages)[number]["id"];

const languageOptions: SelectEntry[] = [
  ...axyaCodeLanguages.filter((language) => "colored" in language).map((language) => ({ value: language.id, label: language.label })),
  { label: "Shown as plain text", options: axyaCodeLanguages.filter((language) => !("colored" in language)).map((language) => ({ value: language.id, label: language.label })) },
];

const isLanguage = (value: string | undefined): value is AxyaCodeLanguage => axyaCodeLanguages.some((language) => language.id === value);
const tokenizerFor = (id: AxyaCodeLanguage): CodeLanguage => {
  const entry = axyaCodeLanguages.find((language) => language.id === id);
  return entry && "colored" in entry ? entry.colored : "text";
};

/* The product's autoSaveInterval for the Code panel. */
export const AXYA_CODE_AUTOSAVE = 5000;
/* How long a slow save takes (`slowSaves`), as the Graph panel's does. */
const SLOW_SAVE = 1500;

/* The phrase the first collaborator (Emmy Noether, in the kit's sample) has selected in the seeded code. */
const BOUR_PHRASE = "np.linalg.eigvalsh(h)";
/* The kit's sample pair when no chat names who is on the panel: Emmy Noether's selection, then Srinivasa Ramanujan's pointer. */
const SAMPLE_PEOPLE = ["Emmy Noether", "Srinivasa Ramanujan"] as const;

/* A language chosen with no change to the code, by version: the store adds no version for unchanged text, so the choice is kept here, in module memory as the store keeps its versions, and the next save of the code stores it on its version. */
const heldLanguages = new Map<string, AxyaCodeLanguage>();

export type AxyaCodePanelState = "ready" | "loading" | "error";

type Version = { id: string; number: number; content: string; language?: string; restoredFrom?: number };

export function AxyaCodePanel({
  frameRef,
  viewportRef,
  onOpenHistory,
  readOnly = false,
  state = "ready",
  onRetry,
  collaborators = true,
  chatId,
  defaultLanguage = "python",
  language: hostLanguage,
  onLanguageChange,
  versions = "sample",
  failSaves = false,
  slowSaves = false,
}: {
  /* PanelPreview's A4 frame and its padded box, so useA4Frame keeps measuring the paper while Code is open. */
  frameRef?: Ref<HTMLDivElement>;
  viewportRef?: RefObject<HTMLDivElement | null>;
  /* Shows History, which opens the History tab with Code chosen. */
  onOpenHistory?: () => void;
  readOnly?: boolean;
  state?: AxyaCodePanelState;
  /* The error state's Retry. */
  onRetry?: () => void;
  collaborators?: boolean;
  /* The chat the panel belongs to: its collaborators are then the people lib/axya/ChatPeople.ts puts on the Code panel (nobody in the sample chats), so the chat's header and its panels agree. Without one, the kit's sample pair. */
  chatId?: string;
  /* The language when the current version stores none (the seeded versions are Python). */
  defaultLanguage?: AxyaCodeLanguage;
  /* A language set from outside (the library's Properties): a change is taken as choosing it in the Select, while the panel is ready and editable. */
  language?: AxyaCodeLanguage;
  /* The panel's language whenever it differs from `language` (the Select, a restore, or a change the panel could not take), so the host's control follows it. */
  onLanguageChange?: (language: AxyaCodeLanguage) => void;
  /* "sample" is the kit's one Code history (lib/axya/PanelVersions.ts); "none" starts with no versions, kept in this panel only. */
  versions?: "sample" | "none";
  /* Every save fails, for the save error and its Retry. */
  failSaves?: boolean;
  /* Every save takes a moment, for SaveStatus's Saving; a change made meanwhile is saved by the next one. */
  slowSaves?: boolean;
}) {
  const history = useAxyaPanelHistory("Code");
  const [ownVersions, setOwnVersions] = useState<Version[]>([]);
  const shared = versions === "sample";
  const current: Version | null = shared ? currentAxyaPanelVersion(history) : (ownVersions[ownVersions.length - 1] ?? null);
  const ownLanguage = (version: Version | null): AxyaCodeLanguage => (isLanguage(version?.language) ? version.language : defaultLanguage);
  const storedLanguage = (version: Version | null): AxyaCodeLanguage => (shared && version ? heldLanguages.get(version.id) : undefined) ?? ownLanguage(version);

  /* What the panel last saved or took from the store; a difference from it is an unsaved change. */
  const [base, setBase] = useState(() => ({ id: current?.id ?? null, content: current?.content ?? "", language: storedLanguage(current) }));
  const [code, setCode] = useState(base.content);
  const [language, setLanguage] = useState<AxyaCodeLanguage>(base.language);
  const [wrap, setWrap] = useState(true);
  const [failed, setFailed] = useState(false);
  const dirty = code !== base.content || language !== base.language;
  /* Another version became current (a restore from the History tab): taken in only while nothing is unsaved. */
  if ((current?.id ?? null) !== base.id) {
    const next = { id: current?.id ?? null, content: current?.content ?? "", language: storedLanguage(current) };
    setBase(next);
    if (!dirty) {
      setCode(next.content);
      setLanguage(next.language);
    }
  }

  const ready = state === "ready";
  const editable = ready && !readOnly;
  /* A language the host sets is taken as the Select's choice; the panel's own language goes back to the host whenever the two differ. */
  const [seenHostLanguage, setSeenHostLanguage] = useState(hostLanguage);
  if (hostLanguage !== seenHostLanguage) {
    setSeenHostLanguage(hostLanguage);
    if (hostLanguage !== undefined && editable && isLanguage(hostLanguage)) {
      setLanguage(hostLanguage);
      setFailed(false);
    }
  }
  const reportLanguage = useRef(onLanguageChange);
  useLayoutEffect(() => {
    reportLanguage.current = onLanguageChange;
  });
  useEffect(() => {
    if (hostLanguage !== undefined && language !== hostLanguage) reportLanguage.current?.(language);
  }, [language, hostLanguage]);

  /* Writes a version of what was there when the save started. */
  const commit = (text: string, chosen: AxyaCodeLanguage) => {
    let saved: Version;
    if (shared) {
      saved = saveAxyaPanelVersion("Code", text, "Maryam Mirzakhani", { language: chosen });
      /* A language change alone adds no version (the store keeps none for unchanged text), so it is held for the version it was chosen on. */
      if (chosen !== ownLanguage(saved)) heldLanguages.set(saved.id, chosen);
      else heldLanguages.delete(saved.id);
    } else {
      const last = ownVersions[ownVersions.length - 1];
      saved = last && last.content === text ? { ...last, language: chosen } : { id: `own-${ownVersions.length + 1}`, number: ownVersions.length + 1, content: text, language: chosen };
      setOwnVersions(last && last.content === text ? [...ownVersions.slice(0, -1), saved] : [...ownVersions, saved]);
    }
    setBase({ id: saved.id, content: text, language: chosen });
  };
  /* A slow save in flight: the snapshot it writes and its timer. */
  const inFlight = useRef<{ timer: number; code: string; language: AxyaCodeLanguage } | null>(null);
  const [savingNow, setSavingNow] = useState(false);
  const save = () => {
    if (!editable || !dirty || inFlight.current) return;
    if (failSaves) {
      setFailed(true);
      return;
    }
    setFailed(false);
    if (!slowSaves) {
      commit(code, language);
      return;
    }
    const snapshot = { code, language };
    setSavingNow(true);
    inFlight.current = {
      ...snapshot,
      timer: window.setTimeout(() => {
        inFlight.current = null;
        setSavingNow(false);
        commit(snapshot.code, snapshot.language);
      }, SLOW_SAVE),
    };
  };
  /* Leaving the tab: a save still running finishes at once, then what is unsaved is saved. */
  const leave = () => {
    const pending = inFlight.current;
    if (pending) {
      window.clearTimeout(pending.timer);
      inFlight.current = null;
      commit(pending.code, pending.language);
      if (pending.code === code && pending.language === language) return;
    }
    if (editable && dirty && !failSaves) commit(code, language);
  };

  /* Autosave 5 seconds after the last change; every change starts the wait again. */
  const latestSave = useRef({ save, leave });
  useLayoutEffect(() => {
    latestSave.current = { save, leave };
  });
  useEffect(() => {
    if (!dirty || !editable || failed || savingNow) return;
    const timer = window.setTimeout(() => latestSave.current.save(), AXYA_CODE_AUTOSAVE);
    return () => window.clearTimeout(timer);
  }, [code, language, dirty, editable, failed, savingNow]);
  /* Leaving the tab saves what is unsaved, as the product's forceSave does before the panel goes. */
  useEffect(() => {
    const saveOnLeave = latestSave;
    return () => saveOnLeave.current.leave();
  }, []);
  /* While Maryam Mirzakhani holds unsaved changes she is among the shared history's editors, so the History tab's Restore waits for her, as the product's does. */
  const holding = shared && editable && dirty;
  useEffect(() => {
    if (!holding) return;
    setAxyaPanelEditing("Code", "Maryam Mirzakhani", true);
    return () => setAxyaPanelEditing("Code", "Maryam Mirzakhani", false);
  }, [holding]);

  /* Who else is in the code: the chat's people on this panel, or the kit's sample pair. The first has a phrase selected, the second's pointer wanders. */
  const people = chatId !== undefined ? axyaPanelPeople(chatId, "Code").map((person) => person.name) : SAMPLE_PEOPLE;
  const present = collaborators && ready && people.length > 0;
  const typing = useSimulatedTyping(people, { enabled: present });
  const [pointer] = useSimulatedCursors([{ x: 0.46, y: 0.42 }], { enabled: present && people.length > 1 });
  const lines = present ? code.split("\n") : [];
  /* The widest line, by a loop: spreading every line into Math.max would throw on a very long paste. */
  const widest = lines.reduce((most, line) => Math.max(most, line.length), 40);
  const phrase = code.indexOf(BOUR_PHRASE);
  const [selecting, pointing] = people;
  const remotes: CodeRemote[] | undefined = present
    ? [
        ...(phrase >= 0 ? [{ name: selecting, from: phrase, to: phrase + BOUR_PHRASE.length }] : []),
        ...(pointing ? [{ name: pointing, pointer: { line: pointer.y * Math.max(1, lines.length - 0.5), column: pointer.x * widest } }] : []),
      ]
    : undefined;

  const status: SaveState = !ready ? "idle" : failed ? "error" : savingNow ? "saving" : dirty ? "unsaved" : current ? "saved" : "idle";
  const versionLabel = !current ? "No versions yet" : `Version ${current.number}${current.restoredFrom !== undefined ? `, restored from version ${current.restoredFrom}` : ""}`;

  return (
    <>
      <div className="flex shrink-0 flex-col" data-axya-document-row="" style={{ height: "calc(var(--control-height) * 2)" }}>
        <div className="flex h-(--control-height) min-w-0 items-center gap-3 px-3">
          {state === "loading" ? (
            <Skeleton className="h-3 w-24" />
          ) : (
            <Clamp className="muted min-w-0 flex-1 type-tiny">{state === "error" ? "Code" : versionLabel}</Clamp>
          )}
          {state === "loading" && <span className="flex-1" />}
          {present && <TypingIndicator names={typing} className="shrink-0 type-tiny" />}
          <SaveStatus state={status} onRetry={failed ? save : undefined} />
        </div>
        <div className="flex h-(--control-height) min-w-0 items-center gap-1 px-2">
          <Select aria-label="Language" value={language} onValueChange={(value) => {
              if (!isLanguage(value)) return;
              setLanguage(value);
              setFailed(false);
            }} options={languageOptions} disabled={!editable} className="w-36 shrink-0" />
          <Tooltip content="Soft wrap" shortcut="Alt+Z" labels>
            <Button variant="quiet" icon className="size-7 min-h-7 p-0 [&>svg]:size-3.5" aria-pressed={wrap} disabled={!editable} onClick={() => setWrap(!wrap)}>
              <WrapText aria-hidden="true" />
            </Button>
          </Tooltip>
          <CopyButton text={() => code} label="Copy code" disabled={!ready || code === ""} />
          {onOpenHistory && (
            <Tooltip content="Version history" labels>
              <Button variant="quiet" icon className="size-7 min-h-7 p-0 [&>svg]:size-3.5" disabled={!ready} onClick={onOpenHistory}>
                <History aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
          <span className="flex-1" />
          <Tooltip content="Save now" shortcut="Mod+S">
            <Button variant="quiet" className="h-7 min-h-7 px-2.5 type-tiny" disabled={!editable || !dirty} onClick={save}>
              Save
            </Button>
          </Tooltip>
        </div>
      </div>
      <div ref={frameRef} className="relative min-h-0 flex-1" data-a4-frame="">
        <div ref={viewportRef} className="flex h-full min-h-0 flex-col p-3">
          {state === "error" ? (
            <Alert
              tone="failure"
              title="The code could not be loaded."
              actions={
                onRetry && (
                  <Button variant="raised" className="h-8 min-h-8 px-3" onClick={onRetry}>
                    Retry
                  </Button>
                )
              }
            />
          ) : (
            <CodeEditor
              label="Code"
              value={code}
              onChange={(next) => {
                setCode(next);
                if (failed) setFailed(false);
              }}
              language={tokenizerFor(language)}
              tabSize={4}
              wrap={wrap}
              onWrapChange={setWrap}
              readOnly={readOnly}
              loading={state === "loading"}
              placeholder="Write or paste code"
              remotes={remotes}
              glide={PRESENCE_TICK}
              onSave={save}
            />
          )}
        </div>
      </div>
    </>
  );
}
