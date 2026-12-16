"use client";

import { useState } from "react";
import { Button } from "@razzui/ui/buttons/Button";
import { Field } from "@razzui/ui/inputs/Field";
import { Input } from "@razzui/ui/inputs/Input";
import { Dialog } from "@razzui/ui/overlays/Modal";
import { paperAddress } from "@/components/products/axya/PdfAddress";
import { fetchChatPaper } from "@/components/products/axya/PdfDocuments";

/* The reader's second way to add a paper, beside Upload: paste an arXiv id, a DOI, or a link to either, and the server fetches the PDF (from arXiv, or the free copy a DOI has). The dialog is one field under its title: the label says what it takes, the line under it gives two examples and then what it understood as it is typed, each short enough for one line. It closes on Add; the reader then shows the paper being fetched, and the server's sentence when it refuses (no such paper, no free copy). */
export function PdfFetchDialog({ open, chatId, initialText = "", onClose, onAdded }: { open: boolean; chatId: string; initialText?: string; onClose: () => void; onAdded?: (label: string) => void }) {
  const [text, setText] = useState(initialText);
  /* Words typed beside /paper that name no paper are shown as wrong at once. */
  const [tried, setTried] = useState(initialText.trim() !== "");
  const address = paperAddress(text);
  const understood = address ? (address.kind === "arxiv" ? `arXiv ${address.id}` : `DOI ${address.doi}, from its free copy`) : null;
  const wrong = tried && text.trim() !== "" && !address;
  const close = () => {
    setText("");
    setTried(false);
    onClose();
  };
  const add = () => {
    setTried(true);
    if (!address) return;
    fetchChatPaper(chatId, address);
    onAdded?.(address.kind === "arxiv" ? `arXiv ${address.id}` : `DOI ${address.doi}`);
    close();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Add a paper"
      size="sm"
      footer={
        <>
          <Button variant="quiet" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" onClick={add} disabled={!text.trim()}>
            Add paper
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <Field label="arXiv id, DOI, or link" description={wrong ? undefined : (understood ?? "Such as 2401.01234 or 10.1007/BF01464225")} error={wrong ? "Not an arXiv id, a DOI, or a link to one" : undefined}>
          {/* The dialog focuses the control marked autofocus as it opens (@razzui/ui/overlays/Dialog); React's own prop sets no attribute. */}
          <Input ref={(node) => node?.setAttribute("autofocus", "")} value={text} spellCheck={false} autoComplete="off" onChange={(event) => setText(event.target.value)} />
        </Field>
      </form>
    </Dialog>
  );
}
