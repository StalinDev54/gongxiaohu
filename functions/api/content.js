// EdgeOne Pages / Cloudflare Pages Edge Function for /api/content
// Directly imports the single source of truth (policySource.ts & releaseParser.ts)
import {
  PRIVACY_DOCUMENT,
  PRIVACY_MARKDOWN,
  TERMS_DOCUMENT,
  TERMS_MARKDOWN
} from '../../src/data/policySource.ts';
import {
  GITHUB_RELEASES_API,
  GITHUB_REPO,
  buildChangelogMarkdown,
  parseGitHubRelease
} from '../../src/data/releaseParser.ts';

export async function onRequest() {
  let releases = [];
  try {
    const res = await fetch(`${GITHUB_RELEASES_API}?per_page=30&_t=${Date.now()}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'GongXiaoHu-Edge-Sync/3.1.0',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache'
      }
    });
    if (res.ok) {
      const raw = await res.json();
      const published = Array.isArray(raw) ? raw.filter((r) => !r.draft) : [];
      releases = published.map((item, idx) => parseGitHubRelease(item, idx));
    }
  } catch {
    // ignore
  }

  const latest = releases[0];
  const changelogMd = buildChangelogMarkdown(releases);

  return new Response(
    JSON.stringify({
      ok: true,
      app: '工小湖',
      version: latest?.version ? latest.version.replace(/^v/i, '') : '3.1.0',
      latestVersion: latest?.version || 'v3.1.0',
      updatedAt: latest?.date || '2026-11-26',
      syncedAt: new Date().toISOString(),
      githubRepo: GITHUB_REPO,
      endpoints: {
        contentJson: '/content.json',
        releasesApi: '/api/releases',
        shopItemApi: '/api/shop-item',
        termsMarkdown: '/terms.md',
        privacyMarkdown: '/privacy.md',
        changelogMarkdown: '/changelog.md'
      },
      terms: {
        id: TERMS_DOCUMENT.id,
        title: TERMS_DOCUMENT.title,
        updatedAt: TERMS_DOCUMENT.updatedAt,
        effectiveAt: TERMS_DOCUMENT.effectiveAt,
        markdown: TERMS_MARKDOWN
      },
      privacy: {
        id: PRIVACY_DOCUMENT.id,
        title: PRIVACY_DOCUMENT.title,
        updatedAt: PRIVACY_DOCUMENT.updatedAt,
        effectiveAt: PRIVACY_DOCUMENT.effectiveAt,
        markdown: PRIVACY_MARKDOWN
      },
      changelog: {
        id: 'changelog',
        title: '工小湖更新记录',
        latestVersion: latest?.version || 'v3.1.0',
        updatedAt: latest?.date || '2026-11-26',
        releases,
        markdown: changelogMd
      }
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
}
