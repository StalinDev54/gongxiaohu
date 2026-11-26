// EdgeOne Pages / Cloudflare Pages Edge Function for /api/releases
// Real-time proxy to GitHub Releases API with no caching
const GITHUB_REPO = 'StalinDev54/gongxiaohu';
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases`;

function formatSemanticVersion(tag) {
  const clean = (tag || '').trim().replace(/^[vV]/, '');
  if (/^\d+\.\d+$/.test(clean)) {
    const [major, rest] = clean.split('.');
    if (rest.length >= 2) {
      return `v${major}.${rest[0]}.${rest.slice(1)}`;
    }
  }
  return `v${clean}`;
}

export async function onRequest(context) {
  try {
    const res = await fetch(`${GITHUB_RELEASES_API}?per_page=30&_t=${Date.now()}`, {
      headers: {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'GongXiaoHu-Edge-Sync/1.0',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
      },
    });
    if (!res.ok) {
      return new Response(JSON.stringify({ ok: false, status: res.status }), {
        status: res.status,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      });
    }
    const raw = await res.json();
    const releases = Array.isArray(raw) ? raw.filter((r) => !r.draft) : [];
    const latestVersion = releases[0] ? formatSemanticVersion(releases[0].tag_name) : 'v3.1.0';
    return new Response(
      JSON.stringify({
        ok: true,
        repo: GITHUB_REPO,
        syncedAt: new Date().toISOString(),
        latestVersion,
        releases,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  }
}
