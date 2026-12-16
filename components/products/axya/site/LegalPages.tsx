"use client";

import type { SiteLegalSection } from "@razzui/ui/site/SiteLegal";
import { PageHeader } from "@/components/products/axya/site/PageHeader";
import { siteConfig } from "@/config/site";

/* Axya's terms of service and privacy policy: the site's page header with the date under the lede, the sections listed under it as links, and the document in one reading column on the header's left edge, each section numbered in a hanging column and opened by a hairline. The text describes what the product does today, in plain words; it names no company address or registration, because none is given. */

const updated = "Last updated November 2026";
const support = siteConfig.contact.email;

const Mail = () => <a href={`mailto:${support}`}>{support}</a>;

const privacy: SiteLegalSection[] = [
  {
    id: "short",
    title: "In short",
    body: <p>Axya keeps what it needs to run your account and answer your questions. Your messages and files go to a model provider only when you ask a question, to answer it. Axya does not sell your data.</p>,
  },
  {
    id: "keep",
    title: "What Axya keeps",
    body: (
      <>
        <ul>
          <li><strong>Your account:</strong> your email address, the name and profile details you give, and your sign-in sessions, with the address and device each came from, so you can see and end them.</li>
          <li><strong>Your work:</strong> chats and messages, projects and their notes and instructions, highlights, comments, and panels.</li>
          <li><strong>Your files:</strong> the papers and other files you upload, kept in object storage.</li>
          <li><strong>Your plan:</strong> which plan you are on and the record of your payments. Card details go to Stripe and are not stored by Axya.</li>
        </ul>
      </>
    ),
  },
  {
    id: "use",
    title: "How it is used",
    body: (
      <>
        <p>To run Axya for you: to sign you in, to show you your work, and to answer what you ask.</p>
        <p>When you ask a question, the message, and the files or passages it carries, are sent to the model provider that answers it. Nothing is sent to a model provider unless you ask.</p>
        <p>Your email address is used to send sign-in codes and messages about your account.</p>
      </>
    ),
  },
  {
    id: "keys",
    title: "Your own API keys",
    body: <p>If you add your own key from a model provider, it is sealed when it is stored and is used only for your own requests. You can remove it at any time.</p>,
  },
  {
    id: "others",
    title: "Who else sees it",
    body: (
      <ul>
        <li>The model provider that answers a question, for that question.</li>
        <li>Stripe, to take payments.</li>
        <li>The service that delivers email, to send sign-in codes and account messages.</li>
        <li>The people you invite to a project, for that project.</li>
      </ul>
    ),
  },
  {
    id: "analytics",
    title: "Analytics",
    body: <p>Where analytics are set up, they count visits to pages. They do not read what you write or the files you upload.</p>,
  },
  {
    id: "choices",
    title: "Your choices",
    body: (
      <p>
        Change your details in Settings, and delete chats and projects when you no longer want them. To have your account and everything in it deleted, write to <Mail />.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: <p>If this policy changes, the new version is posted here with its date. A change that matters to how your data is used is also announced by email.</p>,
  },
  {
    id: "contact",
    title: "Questions",
    body: (
      <p>
        Write to <Mail />.
      </p>
    ),
  },
];

const terms: SiteLegalSection[] = [
  {
    id: "service",
    title: "The service",
    body: <p>Axya is a research assistant: it reads the papers and files you give it, searches where you allow it, and answers with citations. These terms apply whenever you use it.</p>,
  },
  {
    id: "account",
    title: "Your account",
    body: (
      <>
        <p>You sign in with your email address and a one-time code. Keep access to that address, since it is how you get into your account.</p>
        <p>An account is for one person. You are responsible for what is done with it.</p>
      </>
    ),
  },
  {
    id: "content",
    title: "Your content",
    body: (
      <>
        <p>What you put into Axya stays yours. You allow Axya to store it and to process it to provide the service, which includes sending a question and what it carries to a model provider when you ask.</p>
        <p>Only upload what you have the right to use.</p>
      </>
    ),
  },
  {
    id: "answers",
    title: "Answers can be wrong",
    body: <p>Answers come from AI models and can be mistaken, even when they cite a source. Open the citations and check the passages before you rely on an answer.</p>,
  },
  {
    id: "use",
    title: "Fair use",
    body: (
      <ul>
        <li>Do not use Axya to break the law or to infringe anyone&apos;s rights.</li>
        <li>Do not try to reach other people&apos;s accounts or data, or to get around limits on your plan.</li>
        <li>Do not overload the service or use it to send spam.</li>
      </ul>
    ),
  },
  {
    id: "plans",
    title: "Plans and payment",
    body: (
      <>
        <p>Free use is limited as the pricing page shows. Paid plans are billed monthly or yearly through Stripe, at the prices on the pricing page when you subscribe.</p>
        <p>You can change or cancel your plan from Settings. A cancelled plan stays active until the end of the period already paid for.</p>
      </>
    ),
  },
  {
    id: "others",
    title: "Other services",
    body: <p>Axya relies on other services, such as model providers and the sources it searches. Their availability and their own terms are outside Axya&apos;s control.</p>,
  },
  {
    id: "ending",
    title: "Ending",
    body: <p>You can stop using Axya at any time and ask for your account to be deleted. Axya may suspend an account that breaks these terms.</p>,
  },
  {
    id: "liability",
    title: "Warranty and liability",
    body: <p>Axya is provided as it is. To the extent the law allows, Axya is not liable for indirect losses or for decisions made on the strength of an answer.</p>,
  },
  {
    id: "changes",
    title: "Changes to these terms",
    body: <p>If these terms change, the new version is posted here with its date. A change that matters to how you use Axya is also announced by email.</p>,
  },
  {
    id: "contact",
    title: "Questions",
    body: (
      <p>
        Write to <Mail />.
      </p>
    ),
  },
];

/* One legal document: the header, the list of its sections, and the sections in one column. */
function LegalDocument({ title, muted, lede, sections }: { title: string; muted?: string; lede: string; sections: readonly SiteLegalSection[] }) {
  return (
    <>
      <PageHeader title={title} muted={muted} stack lede={lede} meta={updated} rule />
      <div className="site-container pb-(--site-section)">
        <nav aria-label="Sections" className="max-w-[880px] py-8">
          <ol className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 type-small">
            {sections.map((section, index) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="text-muted-foreground no-underline underline-offset-4 hover:text-foreground hover:underline focus-visible:rounded-(--radius-inset)">
                  <span className="tabular-nums">{index + 1}.</span> {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <article className="flex max-w-[880px] flex-col text-(length:--site-body) leading-[1.75] text-foreground">
          {sections.map((section, index) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="grid scroll-mt-6 grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 border-t border-line py-10 @min-[640px]/site:grid-cols-[3rem_minmax(0,1fr)]">
              <span aria-hidden="true" className="pt-[3px] text-[15px] font-semibold text-muted-foreground tabular-nums">
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-col gap-4">
                <h2 id={`${section.id}-title`} className="m-0 text-[21px] font-semibold leading-snug tracking-[-0.01em]">
                  {section.title}
                </h2>
                <div className="flex flex-col gap-4 text-pretty [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:decoration-[color-mix(in_oklch,var(--foreground)_35%,transparent)] [&_a]:underline-offset-[3px] [&_li::marker]:text-muted-foreground [&_li]:ps-1 [&_p]:m-0 [&_strong]:font-semibold [&_ul]:m-0 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2.5 [&_ul]:ps-5">{section.body}</div>
              </div>
            </section>
          ))}
        </article>
      </div>
    </>
  );
}

export function AxyaPrivacyPage() {
  return <LegalDocument title="Privacy policy" lede="What Axya keeps, who else sees it, and what you can do about it." sections={privacy} />;
}

export function AxyaTermsPage() {
  return <LegalDocument title="Terms of service" lede="The rules for using Axya, in plain words." sections={terms} />;
}
