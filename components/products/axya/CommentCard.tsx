"use client";

import { useState } from "react";
import { Copy, MessageSquarePlus, MoreVertical, Pencil, Trash2 } from "@razzui/ui/icons";
import { Avatar } from "@razzui/ui/people/Avatar";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { ColorDot, ColorSelect, colorName } from "@razzui/ui/pickers/ColorSelect";
import { Menu } from "@razzui/ui/overlays/Menu";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { highlightColors, type HighlightColor, type PdfHighlight } from "@/lib/axya/PdfAnnotations";

/* Ported from Axya's panels/CommentCard: the highlight's color (a ColorSelect over Axya's six), who wrote it and when, the comment, an edited stamp, and the author's Edit beside a menu with Copy contents, Add to chat, and (for the author) Delete comment; anyone else gets the menu alone. The card lives in a narrow list, so its head keeps to small controls and the name is never squeezed to a stub. Saving an empty comment turns it back into a plain highlight, as in the product. The product imports the card without placing it; here it is how the PDF panel's Annotations list shows comments, with the quoted passage above the comment as the way back to the page. */
export function CommentCard({
  highlight,
  currentUser = "Maryam Mirzakhani",
  onColor,
  onEdit,
  onDelete,
  onCopy,
  onAddToChat,
  onJump,
  readOnly = false,
}: {
  highlight: PdfHighlight;
  /* Who is reading: the author may edit and delete. Maryam Mirzakhani by default, the account the Axya pages act as. */
  currentUser?: string;
  /* A viewer's card: the color shows without its picker, and nobody may edit or delete; Copy contents and Add to chat stay. */
  readOnly?: boolean;
  onColor: (color: HighlightColor) => void;
  /* An empty string turns the comment back into a highlight. */
  onEdit: (note: string) => void;
  onDelete: () => void;
  onCopy: () => void;
  onAddToChat: () => void;
  /* Scroll the document to the passage. */
  onJump?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(highlight.note ?? "");
  const owner = !readOnly && highlight.createdBy === currentUser;
  const save = () => {
    onEdit(draft.trim());
    setEditing(false);
  };
  const cancel = () => {
    setDraft(highlight.note ?? "");
    setEditing(false);
  };
  const small = "size-7 min-h-7 shrink-0 [&>svg]:size-3.5";
  const menu = (
    <Tooltip content="More options" labels>
    <Menu
      label="More options"
      align="end"
      sections={[
        {
          id: "comment",
          items: [
            { id: "copy", label: "Copy contents", icon: <Copy />, onSelect: onCopy },
            { id: "chat", label: "Add to chat", icon: <MessageSquarePlus />, onSelect: onAddToChat },
          ],
        },
        ...(owner ? [{ id: "danger", items: [{ id: "delete", label: "Delete comment", icon: <Trash2 />, destructive: true, onSelect: onDelete }] }] : []),
      ]}
      trigger={
        <Button icon variant="quiet" className={small}>
          <MoreVertical />
        </Button>
      }
    />
    </Tooltip>
  );
  return (
    <article className="flex flex-col gap-1.5 p-2 rounded-(--radius-tray) transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover focus-within:bg-surface-hover" aria-label={`Comment by ${highlight.createdBy}`}>
      <div className="flex items-center gap-1.5">
        {readOnly ? (
          <span className="inline-flex size-7 shrink-0 items-center justify-center" role="img" aria-label={colorName(highlight.tone, highlightColors)}>
            <ColorDot color={highlight.tone} colors={highlightColors} />
          </span>
        ) : (
          <ColorSelect
            label="Change color"
            value={highlight.tone}
            onChange={onColor}
            colors={highlightColors}
            allowCustom
            trigger={
              <Button icon variant="quiet" className="size-7 min-h-7 shrink-0">
                <ColorDot color={highlight.tone} colors={highlightColors} />
              </Button>
            }
          />
        )}
        <Avatar name={highlight.createdBy} size="xs" aria-hidden="true" role={undefined} />
        <Clamp className="min-w-0 flex-1 type-micro">
          <span className="font-medium">{highlight.createdBy}</span>
          <span className="muted">
            , p. {highlight.pageNumber}
          </span>
        </Clamp>
        {owner && !editing && (
          <Tooltip content="Edit comment" labels>
            <Button icon variant="quiet" className={small} onClick={() => setEditing(true)}>
              <Pencil />
            </Button>
          </Tooltip>
        )}
        {!editing && menu}
      </div>
      {/* The quote is the button's text; the Tooltip says where pressing it goes. */}
      <Tooltip content="Show in the document">
        <button type="button" className="px-2 py-1 align-left type-tiny border-0 border-s-2 border-s-line rounded-none bg-transparent text-muted-foreground italic cursor-pointer transition-[color] duration-(--motion-control-duration) ease-(--motion-ease) hover:text-foreground" onClick={onJump}>
          <Clamp lines={2}>{highlight.text}</Clamp>
        </button>
      </Tooltip>
      {editing ? (
        <div className="flex flex-col gap-2">
          <Textarea
            autoFocus
            aria-label="Edit comment"
            minRows={2}
            maxRows={8}
            placeholder="Add a comment (leave empty to keep only the highlight)"
            value={draft}
            onFocus={(event) => event.currentTarget.setSelectionRange(event.currentTarget.value.length, event.currentTarget.value.length)}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                cancel();
              }
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                save();
              }
            }}
          />
          <div className="flex justify-end gap-1.5">
            <Button variant="quiet" onClick={cancel}>
              Cancel
            </Button>
            <Button variant="primary" onClick={save}>
              Save
            </Button>
          </div>
        </div>
      ) : (
        <p className="m-0 whitespace-pre-wrap wrap-break-word px-2 type-small">{highlight.note}</p>
      )}
      {!editing && (
        <p className="muted m-0 px-2 type-micro">
          <RelativeTime value={highlight.createdAt} absoluteAfterDays={7} details={false} />
          {highlight.editedAt && (
            <>
              {" (edited "}
              <RelativeTime value={highlight.editedAt} absoluteAfterDays={7} details={false} />
              {")"}
            </>
          )}
        </p>
      )}
    </article>
  );
}
