import { avatarTone } from "@razzui/ui/people/Avatar";
import { personHue } from "@razzui/ui/people/Presence";

/* The other people's carets and selections in a note edited together, in each person's own hue (avatarTone, the hue their avatar, the board's cursors, and Presence's SelectionHighlight wear), with their name on a tag over the caret. The editor's collaboration extension builds these outside React, so they are plain elements carrying the same token classes. The name comes from the server, which sets it from the person's account. */

type CaretUser = { name?: unknown; id?: unknown };

const nameOf = (user: CaretUser) => (typeof user.name === "string" && user.name.trim() ? user.name : "Someone");

export function renderCaret(user: CaretUser): HTMLElement {
  const name = nameOf(user);
  const caret = document.createElement("span");
  caret.className = `${personHue} note-caret relative mx-[-1px] border-s-2 border-s-(--avatar) pointer-events-none [word-break:normal]`;
  caret.dataset.tone = String(avatarTone(name));
  const tag = document.createElement("span");
  tag.className = "absolute bottom-full start-[-2px] mb-0.5 py-0 px-1.5 rounded-(--radius-inset) rounded-es-none bg-[color-mix(in_oklch,var(--avatar)_62%,black)] relative-color:bg-[oklch(from_var(--avatar)_0.5_c_h)] text-[white] shadow-(--lit-drop) type-micro font-semibold leading-[18px] whitespace-nowrap select-none";
  tag.textContent = name;
  caret.append(document.createTextNode("⁠"), tag, document.createTextNode("⁠"));
  return caret;
}

export function renderSelection(user: CaretUser): Record<string, string> {
  return { class: `${personHue} bg-[color-mix(in_oklch,var(--avatar)_26%,transparent)]`, "data-tone": String(avatarTone(nameOf(user))) };
}
