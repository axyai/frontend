"use client";

import { useRef, useState, type FormEvent } from "react";
import { BrandMarks } from "@/components/BrandMarks";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Alert } from "@razzui/ui/feedback/Alert";
import { ChipGroup } from "@razzui/ui/inputs/ChipGroup";
import { Field, Fieldset } from "@razzui/ui/inputs/Field";
import { Input } from "@razzui/ui/inputs/Input";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { CopyButton } from "@razzui/ui/content/CopyButton";
import { LinkRow, LinkRows } from "@/components/products/axya/site/LinkCard";
import { PageHeader } from "@/components/products/axya/site/PageHeader";
import { SiteAction } from "@/components/site/Site";
import { siteConfig } from "@/config/site";
import { sendContactMessage, type ContactTopic } from "@/lib/api/contact";
import { ApiError, errorMessage } from "@/lib/api/http";

/* Axya's /contact: a form beside the addresses from config/site.ts, each a plain row; the form asks for a topic, a name, an email, and a message. Each field says what is wrong with it in words once it is left or the form is sent. A checked message goes to the server (POST /contact), which delivers it to Axya's inbox with the writer as the reply address; the form then says it was sent and where the reply will arrive. When the server cannot take it (unreachable, mail down, too many messages), the form says why in the server's own words and offers the other way: the address to write to (support for a support question, the general address otherwise) with Copy, the message itself with Copy, and an ordinary link that opens the person's mail app only if they press it. Nothing opens a mail app on its own. */

const topics: { value: ContactTopic; label: string }[] = [
  { value: "question", label: "A question" },
  { value: "support", label: "Help with my account" },
  { value: "plans", label: "Plans and billing" },
  { value: "other", label: "Something else" },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIMIT = 4000;

type Draft = { name: string; email: string; message: string };
type Errors = Partial<Record<keyof Draft, string>>;

function check(draft: Draft): Errors {
  const errors: Errors = {};
  if (!draft.name.trim()) errors.name = "Enter your name, so we know who is writing.";
  if (!draft.email.trim()) errors.email = "Enter your email address, so we can reply.";
  else if (!EMAIL.test(draft.email.trim())) errors.email = "That address is missing something. Check it, for example you@example.com.";
  if (!draft.message.trim()) errors.message = "Write your message.";
  else if (draft.message.trim().length < 10) errors.message = "Write a little more, so we can help.";
  return errors;
}

export function AxyaContactPage() {
  const [topic, setTopic] = useState<string | null>(topics[0].value);
  const [draft, setDraft] = useState<Draft>({ name: "", email: "", message: "" });
  const [touched, setTouched] = useState<Partial<Record<keyof Draft, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  /* The hidden field no person fills. */
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  /* The address the reply will go to, once the server has taken the message. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  /* Why the server did not take the message, in its own words. */
  const [failure, setFailure] = useState<string | null>(null);
  /* The other way, when the person asks for it: where to write and what to write. */
  const [ready, setReady] = useState<{ to: string; subject: string; body: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const errors = check(draft);
  const shown = (key: keyof Draft) => (submitted || touched[key] ? errors[key] : undefined);
  const set = (key: keyof Draft) => (value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const leave = (key: keyof Draft) => () => setTouched((current) => ({ ...current, [key]: true }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    const first = (Object.keys(errors) as (keyof Draft)[])[0];
    if (first) {
      form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setSending(true);
    setFailure(null);
    sendContactMessage({ topic: (topic as ContactTopic | null) ?? "question", name: draft.name.trim(), email: draft.email.trim(), message: draft.message.trim(), website: website || undefined })
      .then(() => {
        setSentTo(draft.email.trim());
        requestAnimationFrame(() => done.current?.focus());
      })
      .catch((reason: unknown) => {
        setFailure(reason instanceof ApiError && reason.status === 429 ? "You have sent several messages in a row. Wait a minute, then send this one again." : errorMessage(reason, "Your message could not be sent. Try again."));
      })
      .finally(() => setSending(false));
  };

  /* The other way to send the same message: from the person's own email. */
  const byHand = () => {
    const to = siteConfig.contact.email;
    const about = topics.find((entry) => entry.value === topic)?.label ?? "A message";
    const subject = `${about}, from ${draft.name.trim()}`;
    const body = `${draft.message.trim()}\n\n${draft.name.trim()}\n${draft.email.trim()}`;
    setFailure(null);
    setReady({ to, subject, body });
    requestAnimationFrame(() => done.current?.focus());
  };

  const again = () => {
    setSentTo(null);
    setSubmitted(false);
    setTouched({});
    setDraft((current) => ({ ...current, message: "" }));
  };

  return (
    <>
      <PageHeader title="Contact us" stack lede="Write to the people who build Axya." />
      <div className="site-container @container/contact pb-(--site-section)">
        <div className="grid grid-cols-1 items-start gap-6 @min-[900px]/contact:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @min-[900px]/contact:gap-10">
          <section aria-label="Write a message" className="rounded-(--radius-surface) border border-line bg-[color-mix(in_oklch,var(--surface)_70%,var(--background))] p-[clamp(20px,4cqi,36px)]">
            {sentTo ? (
              <div className="flex min-w-0 flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <h2 ref={done} tabIndex={-1} className="site-heading-2 m-0 outline-none">
                    Your message is sent
                  </h2>
                  <p className="site-small m-0">
                    It is with the people who build Axya. The reply will come to <span className="font-medium text-foreground">{sentTo}</span>.
                  </p>
                </div>
                <div>
                  <Button variant="raised" onClick={again}>
                    Write another message
                  </Button>
                </div>
              </div>
            ) : ready ? (
              <div className="flex min-w-0 flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <h2 ref={done} tabIndex={-1} className="site-heading-2 m-0 outline-none">
                    Send it from your own email
                  </h2>
                  <p className="site-small m-0">Copy your message and send it to the address below.</p>
                </div>
                <div className="flex min-w-0 items-center gap-2 rounded-(--radius-card) border border-line bg-panel py-1.5 ps-3 pe-1.5">
                  <span className="min-w-0 flex-1 truncate type-base font-medium select-all">{ready.to}</span>
                  <CopyButton text={ready.to} label="Copy the address" copiedMessage="Address copied" showLabel />
                </div>
                <div className="flex min-w-0 flex-col gap-2 rounded-(--radius-card) border border-line bg-panel p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="type-small font-medium">{ready.subject}</span>
                    <CopyButton text={`${ready.subject}\n\n${ready.body}`} label="Copy the message" copiedMessage="Message copied" showLabel />
                  </div>
                  <p className="m-0 max-h-48 overflow-y-auto whitespace-pre-wrap wrap-break-word type-small text-muted-foreground select-text">{ready.body}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <SiteAction href={`mailto:${ready.to}?subject=${encodeURIComponent(ready.subject)}&body=${encodeURIComponent(ready.body)}`}>Open in your mail app</SiteAction>
                  <Button variant="quiet" onClick={() => setReady(null)}>
                    Edit the message
                  </Button>
                </div>
              </div>
            ) : (
            <form ref={form} onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-5">
              <Fieldset legend="What is it about?">{(group) => <ChipGroup aria-labelledby={group.labelId} options={topics} value={topic} onChange={setTopic} />}</Fieldset>
              <div className="grid grid-cols-1 gap-4 @min-[560px]/contact:grid-cols-2">
                <Field label="Name" error={shown("name")}>
                  {(control) => <Input {...control} name="name" autoComplete="name" placeholder="Maryam Mirzakhani" value={draft.name} onChange={(event) => set("name")(event.target.value)} onBlur={leave("name")} />}
                </Field>
                <Field label="Email" error={shown("email")}>
                  {(control) => <Input {...control} type="email" name="email" autoComplete="email" placeholder="you@example.com" value={draft.email} onChange={(event) => set("email")(event.target.value)} onBlur={leave("email")} />}
                </Field>
              </div>
              <Field label="Message" error={shown("message")}>
                {(control) => <Textarea {...control} name="message" placeholder="What would you like to ask or tell us?" minRows={7} maxRows={16} maxLength={LIMIT} showCount={draft.message.length > LIMIT * 0.8} value={draft.message} onChange={(event) => set("message")(event.target.value)} onBlur={leave("message")} />}
              </Field>
              {/* Hidden from people and from assistive technology; a program that fills every field fills this one, and the server drops its message. */}
              <div aria-hidden="true" className="sr-only">
                <label>
                  Website
                  <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
                </label>
              </div>
              {failure ? (
                <Alert
                  tone="failure"
                  title="Your message was not sent"
                  live="assertive"
                  actions={
                    <Button variant="framed" onClick={byHand}>
                      Send it from your own email
                    </Button>
                  }
                >
                  {failure}
                </Alert>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p className="site-small m-0 min-w-0 flex-1">We only use your address to reply.</p>
                <BusyButton type="submit" variant="primary" state={sending ? "busy" : "idle"} busyLabel="Sending">
                  Send message
                </BusyButton>
              </div>
            </form>
            )}
          </section>
          <section aria-labelledby="contact-direct" className="flex min-w-0 flex-col gap-4 @min-[900px]/contact:pt-2">
            <h2 id="contact-direct" className="m-0 text-[17px] font-semibold">
              By email
            </h2>
            <LinkRows label="Addresses">
              <LinkRow href={`mailto:${siteConfig.contact.email}`} title="Anything, your account included" detail={siteConfig.contact.email} />
              <LinkRow href={siteConfig.links.source} external mark={<BrandMarks.forgejo aria-hidden="true" />} title="A bug in the code" detail={siteConfig.links.source.replace(/^https?:\/\//, "")} />
            </LinkRows>
          </section>
        </div>
      </div>
    </>
  );
}
