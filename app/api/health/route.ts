// Liveness for the platform's health check (the service's Healthcheck Path): 200 whenever the server answers. It reads nothing and calls nothing, so a slow API never holds back a deploy of the site.
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
}
