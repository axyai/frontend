import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AFTER_SIGN_IN, safeNext } from '@/lib/account/redirect';

// Route protection only checks that the access token's cookie exists; the backend checks the token itself on every request, and a token it refuses sends the browser to sign-in from there.
// Every page that only makes sense signed in. '/project' is listed beside '/projects' because a single project's page (/project/<id>) does not start with the plural.
const protectedRoutes = ['/chat', '/chats', '/cards', '/new', '/project', '/projects', '/papers', '/profile', '/graph', '/settings', '/trash', '/billing', '/help'];
const authRoutes = ['/login', '/signup'];

// A route matches itself and what is under it, so '/new' never catches '/newsletter'.
const under = (pathname: string, route: string) => pathname === route || pathname.startsWith(`${route}/`);

// The host the visitor asked for; behind the platform's proxy it arrives in x-forwarded-host.
const requestHost = (request: NextRequest) => (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(',')[0].trim().toLowerCase();
const requestProtocol = (request: NextRequest) => (request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol.replace(':', '')).split(',')[0].trim() || 'https';
// Read per request: DOMAIN_NAME is a server variable and may differ between deployments of one build.
const siteDomain = () => (process.env.DOMAIN_NAME || process.env.NEXT_PUBLIC_DOMAIN_NAME || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');

// The operators' panel is never indexed and never kept by a shared cache.
function privatePanel(response: NextResponse) {
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

/**
 * The operators' panel lives in app/admin and is served at admin.<domain>, where /people is app/admin/people; a request there for /admin/people goes to the short address, so each page has one URL. On the site's own domain /admin goes to the admin host; anywhere else (localhost, a preview address) there is no such host, and the panel stays at /admin. Sign-in on the admin host is the site's own /login, kept at its address and sent back to the panel afterwards. This mapping is for tidy addresses only: the panel shows nothing until the API says the visitor is the administrator, and the API checks again on every request.
 */
function adminHost(request: NextRequest): NextResponse | null {
  const { pathname, search } = request.nextUrl;
  const host = requestHost(request);
  const inAdmin = under(pathname, '/admin');
  if (host.startsWith('admin.')) {
    if (pathname === '/robots.txt') return privatePanel(new NextResponse('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain' } }));
    // Files from public/ and the app's generated files are served as they are; no panel page has a dot in its last segment.
    if (/\.[a-z0-9]+$/i.test(pathname)) return NextResponse.next();
    if (inAdmin) return privatePanel(NextResponse.redirect(`${requestProtocol(request)}://${host}${pathname.slice('/admin'.length) || '/'}${search}`, 308));
    if (under(pathname, '/login')) {
      const next = safeNext(request.nextUrl.searchParams.get('next')) ?? '/';
      if (request.cookies.get('accessToken')?.value) return privatePanel(NextResponse.redirect(new URL(next, request.url)));
      if (!request.nextUrl.searchParams.get('next')) {
        const url = request.nextUrl.clone();
        url.searchParams.set('next', '/');
        return privatePanel(NextResponse.redirect(url));
      }
      return privatePanel(NextResponse.next());
    }
    const url = request.nextUrl.clone();
    url.pathname = pathname === '/' ? '/admin' : `/admin${pathname}`;
    return privatePanel(NextResponse.rewrite(url));
  }
  if (!inAdmin) return null;
  const domain = siteDomain();
  if (domain && (host === domain || host === `www.${domain}`)) return privatePanel(NextResponse.redirect(`https://admin.${domain}${pathname.slice('/admin'.length) || '/'}${search}`, 308));
  return privatePanel(NextResponse.next());
}

// The site's pages that a docs page can link to (its header, Pricing, Contact, sign-in, and the app). On the docs host they go back to the site; every other path there is a docs page, so a docs page may share a name with an app page (/chats, /projects, /notifications are both).
const sitePages = ['/about', '/careers', '/changelog', '/contact', '/features', '/pricing', '/students', '/privacy', '/terms', '/login', '/signup', '/new', '/chat', '/cards', '/papers', '/settings', '/profile', '/graph', '/trash', '/billing', '/invite', '/admin', '/connect', '/unsubscribe'];

/**
 * The docs live in app/(site)/docs and are served at docs.<domain>, where /chats is the Chats guide and / is the overview; a page's Markdown copy is its address with .md (/chats.md, app/md/docs). A request there for /docs/chats goes to the short address, and on the site's own domain /docs goes to the docs host, so each page has one URL. The site's own pages asked for on the docs host go to the site. Anywhere else (localhost, a preview address) there is no docs host and the docs stay at /docs. A push to the docs repository redeploys the site with the new pages (.github/workflows/deploy-content.yml).
 */
function docsHost(request: NextRequest): NextResponse | null {
  const { pathname, search } = request.nextUrl;
  const host = requestHost(request);
  const domain = siteDomain();
  if (host.startsWith('docs.')) {
    const site = domain || host.slice('docs.'.length);
    if (sitePages.some((route) => under(pathname, route))) return NextResponse.redirect(`${requestProtocol(request)}://${site}${pathname}${search}`, 308);
    if (under(pathname, '/docs')) return NextResponse.redirect(`${requestProtocol(request)}://${host}${pathname.slice('/docs'.length) || '/'}${search}`, 308);
    const url = request.nextUrl.clone();
    if (pathname.endsWith('.md') && pathname.length > '/.md'.length) url.pathname = `/md/docs${pathname.slice(0, -'.md'.length)}`;
    // Files from public/ and the app's generated files (robots.txt, sitemap.xml, llms.txt) are served as they are; no docs page has a dot in its address.
    else if (/\.[a-z0-9]+$/i.test(pathname)) return NextResponse.next();
    else url.pathname = pathname === '/' ? '/docs' : `/docs${pathname}`;
    return NextResponse.rewrite(url);
  }
  if (domain && (host === domain || host === `www.${domain}`) && under(pathname.replace(/\.md$/, ''), '/docs')) return NextResponse.redirect(`https://docs.${domain}${pathname.slice('/docs'.length) || '/'}${search}`, 308);
  return null;
}

export default function proxy(request: NextRequest) {
  const panel = adminHost(request);
  if (panel) return panel;
  const docs = docsHost(request);
  if (docs) return docs;

  const { pathname, search } = request.nextUrl;
  const accessToken = request.cookies.get('accessToken')?.value;

  // A signed-out visitor goes to sign-in, which remembers where they were going and returns them there.
  if (!accessToken && protectedRoutes.some((route) => under(pathname, route))) {
    const url = new URL('/login', request.url);
    const next = safeNext(pathname + search);
    if (next) url.searchParams.set('next', next);
    return NextResponse.redirect(url);
  }

  // A signed-in visitor never sees sign-in or sign-up: they go where the link meant to send them, or to a new chat.
  if (accessToken && authRoutes.some((route) => under(pathname, route))) {
    const next = safeNext(request.nextUrl.searchParams.get('next')) ?? AFTER_SIGN_IN;
    return NextResponse.redirect(new URL(next, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};
