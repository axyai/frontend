# Axya frontend

The website and the web app of Axya, a research assistant for mathematics and science: the public site (home, features, pricing, students, the docs, and the rest), sign-in and sign-up, and the app itself (chats, projects, the PDF reader, the graph, settings). It is a Next.js 16 app in React 19, TypeScript, and Tailwind 4, and it talks to the Axya API (the `backend` repository) over HTTP.

## Run it

You need Node 22 and the backend running on port 2341 (see the backend's README).

```bash
npm install
npm run dev
```

The site is then at [localhost:2340](http://localhost:2340). `npm run dev` first copies the docs in from the `docs` repository (see below), keeps them in step while you edit them, and runs the dev server.

## Environment variables

They go in `.env` (for every environment), `.env.development`, or `.env.production`; `.env.example` lists them. Variables that start with `NEXT_PUBLIC_` are built into the code the browser runs, so they are never secrets.

| Name | What it does |
| --- | --- |
| `NEXT_PUBLIC_DOMAIN_NAME` | The domain the site runs at, such as `axya.org`. Every other address follows from it: the site at `https://<domain>`, the API at `https://api.<domain>`, and the admin panel at `https://admin.<domain>` (`lib/site-urls.ts`). Left empty, canonical links say `https://axya.org` and the API is assumed to be on localhost. |
| `NEXT_PUBLIC_API_URL` | The API's address when it is not `api.<domain>`; in development, `http://localhost:2341`. |
| `NEXT_PUBLIC_UMAMI_SCRIPT_URL` | The address of the Umami analytics script. It never sends a page's query string or fragment. |
| `NEXT_PUBLIC_UMAMI_RECORDER_URL` | The address of Umami's session replay recorder. Loaded on the public site only; the app, sign-in, and the admin panel are never recorded. |
| `NEXT_PUBLIC_UMAMI_WEBSITE_ID` | The site's id in Umami. Left empty, no analytics loads at all. |
| `NEXT_PUBLIC_FORGE_URL` | Axya's Git server, where the source lives; `https://git.axya.org` when it is not set (`config/site.ts`). The footer's source link and each docs page's Edit this page link are built from it. |
| `DOCS_REPO` | Where the build clones the docs from when there is no `docs` folder beside this one: any address `git clone` accepts. The GitHub mirror, `https://github.com/axyai/docs.git`, when it is not set. |
| `DOCS_REF` | The branch or tag of the docs to build with; `main` when it is not set. The Edit this page links point at it too. |
| `DOCS_DEPLOY_KEY` | A read-only deploy key for a private docs repository, as the private key's text or that text in base64. Only with an SSH `DOCS_REPO` such as `git@github.com:axyai/docs.git`. |
| `DOCS_REQUIRED` | Set to `1` to make the build fail when the docs cannot be reached. Without it, such a build goes on, and `/docs` says the guides are not there. |
| `CONTENT_SOURCE` | Set to `git` to clone the docs even when a `docs` folder sits beside this one. |

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Copies the docs in, watches the `docs` folder beside this one, and runs the dev server on port 2340 (`scripts/dev.mjs`). |
| `npm run build` | Copies the docs in (`prebuild`), then builds the site for production. A docs page that is wrong stops the build; docs that cannot be reached do not, unless `DOCS_REQUIRED=1`. |
| `npm run start` | Serves the production build on `PORT`, or on 2340. |
| `npm run content` | Copies the docs in once, on its own. |
| `npm run lint` | ESLint, with the project's own rule that keeps colors, radii, and shadows in the theme's tokens (`eslint-rules.mjs`). |
| `npm run typecheck` | TypeScript, without building. |
| `npm run test` | The unit tests (Vitest). |
| `npm run smoke` | Opens every page of the running site in headless Chrome, in both themes at desktop and phone width, and reports exceptions, console errors, refused requests, overflow, and failure sentences (`scripts/smoke.mjs`). With `AXYA_TOKEN=$(node ../backend/scripts/dev-token.mjs)` it signs in as the seeded tester and checks the app too, with every chat and project; `ONLY=/chats,/new` checks just those. Exits 1 when a page needs a look. |

`npm install` also copies the docs in (`postinstall`), in a mode that never fails, so the type checker and the editor find them from the start.

## The docs

The guides at `/docs` are written in their own repository, `docs`, in MDX. `scripts/sync-content.mjs` brings them in: from the folder `../docs` when it exists, which is the setup for writing (save a page there and the dev server shows it), and otherwise from a clone of `DOCS_REPO` at `DOCS_REF`. It checks every page (front matter, the components a page may use, MDX that compiles, mathematics that typesets) and writes them to `content/`, which is generated and not committed. `content/docs.json` lists the groups, pages, and headings that the sidebar, the search, the contents beside each page, the sitemap, and the Markdown copies are built from (`lib/docs/content.ts`).

In production the docs are served at `docs.<domain>` (`proxy.ts`): `docs.axya.org/chats` is the Chats guide, `axya.org/docs/...` redirects there, and the site's own pages asked for on the docs host (Pricing, Contact, sign-in, the app) go back to the site. The docs host is a custom domain on the same Railway service as the site. In development, and anywhere without a domain, the docs stay at `/docs`.

Each docs page is also plain Markdown at its address with `.md` (`docs.axya.org/chats.md`, or `/docs/chats.md` in development), and `/llms.txt` and `/llms-full.txt` list and hold them all, for AI assistants (`lib/docs/markdown.ts`).

## Publishing

- A push to `main` here deploys the site: Railway builds this repository's GitHub mirror (`railpack.json` adds git and an SSH client, which the build needs to clone the docs). The start command, `node node_modules/next/dist/bin/next start`, and the healthcheck path, `/api/health`, are in the service's settings on Railway.
- A push to `main` in the docs repository redeploys the site too: the docs' workflow checks the pages and sends this repository a `content-updated` event, and `.github/workflows/deploy-content.yml` runs `railway up` with the secret `RAILWAY_TOKEN` and the variable `RAILWAY_SERVICE`. The build then clones the new docs.

Source is pushed to Forgejo (`git.axya.org/axya/frontend`), which copies every push to GitHub (`github.com/axyai/frontend`), where the workflows run and Railway deploys from. `DEPLOY.md`, beside the repositories, is the checklist for setting all of it up.

## Where things are

- `app/`: the routes. `(site)` is the public website, `(auth)` sign-in and sign-up, and `(user)` the app; `md/`, `llms.txt/`, and `llms-full.txt/` serve the docs as text; `sitemap.ts` and `robots.ts` are for search engines.
- `components/`: the interface. The shared parts (buttons, inputs, navigation, overlays, content, chat, and the rest) are the RazzUI kit, `@razzui/ui`, with its stylesheet imported in `app/globals.css`; `components/products/axya/` is Axya's own pages, `components/products/axya/site/` the website's, and the few kit parts Axya draws its own way (the sign-in flow, account settings, lists, empty states, and the site's sections) keep the kit's folder names.
- `lib/`: everything that is not drawn. `lib/axya/` holds the app's stores and data, `lib/axya/Site.ts` the website's pages and links, `lib/navigation.ts` the address of every page, `lib/api-client.ts` the API client, and `lib/docs/` the docs.
- `config/site.ts`: the site's name, address, outside links, and contact addresses.
- `data/`: the fixed content of the website's demonstrations and its changelog.
- `public/`: fonts, images, logos, and the PDF reader's worker.
- `scripts/`: `dev.mjs` and `sync-content.mjs`, above.
- `content/`: the docs, generated, not committed.

## License

Axya is free software under the GNU Affero General Public License, version 3 only. See [LICENSE](LICENSE).
