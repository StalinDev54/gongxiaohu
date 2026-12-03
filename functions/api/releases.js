// EdgeOne Pages / Cloudflare Pages Edge Function for /api/releases
// Directly imports the single source of truth releaseParser.ts
import {
  GITHUB_RELEASES_API,
  GITHUB_REPO,
  buildChangelogMarkdown,
  parseGitHubRelease
} from '../../src/data/releaseParser.ts';

export async function onRequest() {
  try {
    const res = await fetch(`${GITHUB_RELEASES_API}?per_page=30&_t=${Date.now()}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'GongXiaoHu-Edge-Sync/3.1.0',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache'
      }
    });
    if (!res.ok) {
      return new Response(JSON.stringify({ ok: false, status: res.status }), {
        status: res.status,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        }
      });
    }
    const raw = await res.json();
    const published = Array.isArray(raw) ? raw.filter((r) => !r.draft) : [];
    const releases = published.map((item, idx) => parseGitHubRelease(item, idx));
    const latest = releases[0];
    return new Response(
      JSON.stringify({
        ok: true,
        repo: GITHUB_REPO,
        syncedAt: new Date().toISOString(),
        latestVersion: latest?.version || 'v3.1.0',
        latestDate: latest?.date || '2026-11-26',
        releases,
        markdown: buildChangelogMarkdown(releases)
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        }
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      }
    });
  }
}
