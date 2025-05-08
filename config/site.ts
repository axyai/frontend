import { SITE_URL } from "@/lib/site-urls";

const FORGE = process.env.NEXT_PUBLIC_FORGE_URL?.replace(/\/+$/, "") || "https://git.axya.org";

/** The one place the site's name, address, outside links, and contact addresses are kept. Every page and component reads them from here, so a handle changes in one line. */
export const siteConfig = {
  name: "Axya",
  url: SITE_URL,
  description: "Axya is a research assistant for mathematics and science: chats grounded in your papers, with sources you can open and check.",
  links: {
    /** Axya's own Git server (Forgejo), where the source lives. NEXT_PUBLIC_FORGE_URL overrides it. */
    forge: FORGE,
    /** The Axya organization on it: every repository. */
    source: `${FORGE}/axya`,
    /** The mirror on GitHub. */
    github: "https://github.com/axyai",
    // Placeholders until the accounts exist; the owner sets the real handles before launch.
    linkedin: "https://www.linkedin.com/company/axya",
    x: "https://x.com/axya_org",
  },
  contact: {
    /** The one address people write to, about anything: questions, accounts, billing. */
    email: "contact@axya.org",
  },
};

export type SiteConfig = typeof siteConfig;
