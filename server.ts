import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  PRIVACY_DOCUMENT,
  PRIVACY_MARKDOWN,
  TERMS_DOCUMENT,
  TERMS_MARKDOWN
} from './src/data/policySource';
import {
  GITHUB_RELEASES_API,
  GITHUB_REPO,
  GitHubRawRelease,
  ReleaseLogItem,
  buildChangelogMarkdown,
  parseGitHubRelease
} from './src/data/releaseParser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Always fetch live from GitHub Releases (with memory fallback only if GitHub is unreachable)
let lastKnownReleases: ReleaseLogItem[] | null = null;

async function getLiveGitHubReleases(): Promise<ReleaseLogItem[]> {
  try {
    const res = await fetch(`${GITHUB_RELEASES_API}?per_page=30&_t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'GongXiaoHu-Server/3.1.0',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache'
      }
    });
    if (res.ok) {
      const rawList = (await res.json()) as GitHubRawRelease[];
      if (Array.isArray(rawList) && rawList.length > 0) {
        const published = rawList.filter((r) => !r.draft);
        if (published.length > 0) {
          lastKnownReleases = published.map((item, idx) =>
            parseGitHubRelease(item, idx)
          );
          return lastKnownReleases;
        }
      }
    }
  } catch {
    // Fallback to lastKnownReleases or public/content.json on network error
  }

  if (lastKnownReleases) return lastKnownReleases;
  return [];
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Enable CORS so WeChat Mini Program or any client can fetch freely
  app.use((_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    next();
  });

  // 1. Live Releases JSON endpoint (/api/releases)
  app.get('/api/releases', async (_req, res) => {
    const releases = await getLiveGitHubReleases();
    const latest = releases[0];
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
      ok: true,
      repo: GITHUB_REPO,
      syncedAt: new Date().toISOString(),
      latestVersion: latest?.version || 'v3.1.0',
      latestDate: latest?.date || '2026-11-26',
      releases,
      markdown: buildChangelogMarkdown(releases)
    });
  });

  // 1.5 Live Shop Plan HTML proxy endpoint (/api/shop-item)
  let lastKnownShopHtml: string | null = null;
  app.get('/api/shop-item', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    try {
      const upstream = await fetch(`https://shop.jiclub.site/item/1?_t=${Date.now()}`, {
        cache: 'no-store',
        redirect: 'follow',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache'
        }
      });
      if (upstream.ok) {
        const html = await upstream.text();
        if (html.includes('<table') && html.includes('工小湖')) {
          lastKnownShopHtml = html;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.send(html);
          return;
        }
      }
    } catch {
      // fall through to memory / static snapshot fallback
    }

    if (lastKnownShopHtml) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(lastKnownShopHtml);
      return;
    }

    res.status(502).json({ ok: false, error: 'Failed to fetch live shop item' });
  });

  // 2. Dynamic /content.json and /api/content (directly generated from single source of truth src/data/policySource.ts + live GitHub Releases)
  const handleContentJson = async (_req: express.Request, res: express.Response) => {
    const releases = await getLiveGitHubReleases();
    const latest = releases[0];
    const changelogMd = buildChangelogMarkdown(releases);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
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
    });
  };

  app.get('/content.json', handleContentJson);
  app.get('/api/content', handleContentJson);

  // 3. Dynamic /changelog.md (always reflects live GitHub Releases in Markdown format)
  app.get('/changelog.md', async (_req, res) => {
    const releases = await getLiveGitHubReleases();
    const md = buildChangelogMarkdown(releases);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.send(md);
  });

  // 4. Dynamic /terms.md & /privacy.md directly compiled from src/data/policySource.ts
  app.get('/terms.md', (_req, res) => {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.send(TERMS_MARKDOWN);
  });

  app.get('/privacy.md', (_req, res) => {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.send(PRIVACY_MARKDOWN);
  });

  // Vite middleware for development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
