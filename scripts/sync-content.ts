// Build-time sync script: generates /public/content.json, /public/terms.md, /public/privacy.md, and /public/changelog.md
// directly from the single source of truth (src/data/policySource.ts & src/data/releaseParser.ts)
// so that https://ykt.jiclub.site/content.json is always available and 100% identical on EdgeOne Pages / CDN.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  PRIVACY_DOCUMENT,
  PRIVACY_MARKDOWN,
  TERMS_DOCUMENT,
  TERMS_MARKDOWN
} from '../src/data/policySource.ts';
import {
  GITHUB_RELEASES_API,
  GITHUB_REPO,
  ReleaseLogItem,
  buildChangelogMarkdown,
  parseGitHubRelease
} from '../src/data/releaseParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function main() {
  let releases: ReleaseLogItem[] = [];
  try {
    const res = await fetch(`${GITHUB_RELEASES_API}?per_page=30&_t=${Date.now()}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'GongXiaoHu-BuildSync/3.1.0',
        'Cache-Control': 'no-cache'
      }
    });
    if (res.ok) {
      const rawList = await res.json();
      if (Array.isArray(rawList)) {
        releases = rawList
          .filter((r) => !r.draft)
          .map((item, idx) => parseGitHubRelease(item, idx));
      }
    }
  } catch (err) {
    console.warn('[sync-content] GitHub fetch warning:', (err as Error).message);
  }

  const latest = releases[0];
  const changelogMd = buildChangelogMarkdown(releases);

  const contentJson = {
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
  };

  fs.writeFileSync(
    path.join(ROOT, 'public', 'content.json'),
    JSON.stringify(contentJson, null, 2),
    'utf8'
  );
  fs.writeFileSync(path.join(ROOT, 'public', 'terms.md'), TERMS_MARKDOWN, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'public', 'privacy.md'), PRIVACY_MARKDOWN, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'public', 'changelog.md'), changelogMd, 'utf8');

  console.log(
    `[sync-content] Compiled public/content.json, terms.md, privacy.md, changelog.md from single source of truth (src/data/policySource.ts).`
  );
}

main();
