import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GITHUB_REPO = 'StalinDev54/gongxiaohu';
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases`;

interface ReleaseSection {
  heading?: string;
  items: string[];
}

interface ReleaseAssetItem {
  name: string;
  size: string;
  url: string;
  downloadCount?: number;
}

interface ReleaseLogItem {
  version: string;
  tag: string;
  title: string;
  date: string;
  isLatest?: boolean;
  htmlUrl: string;
  summary?: string;
  sections: ReleaseSection[];
  note?: string;
  rawMarkdown?: string;
  assets: ReleaseAssetItem[];
}

interface GitHubRawAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
  download_count?: number;
}

interface GitHubRawRelease {
  tag_name?: string;
  name?: string;
  published_at?: string;
  created_at?: string;
  html_url?: string;
  body?: string;
  draft?: boolean;
  assets?: GitHubRawAsset[];
}

function cleanMdInline(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function parseGitHubRelease(raw: GitHubRawRelease, index: number): ReleaseLogItem {
  const nameStr = (raw.name || raw.tag_name || '').trim();
  const verMatch =
    nameStr.match(/(\d+\.\d+(?:\.\d+)?)/) ||
    (raw.tag_name || '').match(/(\d+\.\d+(?:\.\d+)?)/);
  const version = verMatch ? `v${verMatch[1]}` : raw.tag_name || nameStr;

  const publishedDate = raw.published_at || raw.created_at || '';
  let date = '';
  if (publishedDate) {
    const ms = Date.parse(publishedDate);
    if (!Number.isNaN(ms)) {
      const d = new Date(ms + 8 * 3600 * 1000);
      date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    } else {
      date = String(publishedDate).slice(0, 10);
    }
  }

  const rawBody = (raw.body || '').replace(/\r\n/g, '\n').trim();
  const lines = rawBody.split('\n');

  const summaryParts: string[] = [];
  const sections: ReleaseSection[] = [];
  let currentSection: ReleaseSection | null = null;
  const noteParts: string[] = [];
  let lastBulletHasColonOnly = false;
  let lastBulletPrefix = '';

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (
      i === 0 &&
      (/^#{1,2}\s+/.test(trimmed) ||
        (/工小湖/.test(trimmed) && /更新日志$/.test(trimmed)))
    ) {
      continue;
    }

    if (trimmed.startsWith('>')) {
      noteParts.push(cleanMdInline(trimmed.replace(/^>\s*/, '')));
      continue;
    }

    const mdHeading = trimmed.match(/^#{2,4}\s+(.+)$/);
    const bracketHeading = trimmed.match(/^【(.+)】$/);
    if (mdHeading || bracketHeading) {
      const headingText = cleanMdInline(
        mdHeading ? mdHeading[1] : bracketHeading![1]
      );
      currentSection = { heading: headingText, items: [] };
      sections.push(currentSection);
      lastBulletHasColonOnly = false;
      continue;
    }

    const isIndented = /^\s{2,}[-*•+]\s+/.test(rawLine);
    const bulletMatch = trimmed.match(/^[-*•+]\s+(.+)$/);

    if (bulletMatch) {
      const itemText = cleanMdInline(bulletMatch[1]);
      if (!currentSection) {
        currentSection = { heading: '更新内容', items: [] };
        sections.push(currentSection);
      }
      if (!isIndented && /[：:]$/.test(itemText)) {
        lastBulletHasColonOnly = true;
        lastBulletPrefix = itemText.replace(/[：:]$/, '');
      } else if (isIndented && lastBulletHasColonOnly) {
        currentSection.items.push(`${lastBulletPrefix}：${itemText}`);
      } else {
        if (!isIndented) {
          lastBulletHasColonOnly = false;
          lastBulletPrefix = '';
        }
        currentSection.items.push(itemText);
      }
      continue;
    }

    const cleanedLine = cleanMdInline(trimmed);
    if (!currentSection && sections.length === 0) {
      summaryParts.push(cleanedLine);
    } else if (currentSection) {
      currentSection.items.push(cleanedLine);
    }
  }

  let summary: string | undefined;
  if (sections.length === 0 && summaryParts.length > 1) {
    sections.push({
      heading: '更新内容',
      items: summaryParts
    });
  } else if (summaryParts.length > 0) {
    summary = summaryParts.join(' ');
  }

  const assets: ReleaseAssetItem[] = Array.isArray(raw.assets)
    ? raw.assets.map((a) => ({
        name: a.name || 'release-asset',
        size: `${((a.size || 0) / (1024 * 1024)).toFixed(1)} MB`,
        url: a.browser_download_url || raw.html_url || GITHUB_RELEASES_URL,
        downloadCount: a.download_count
      }))
    : [];

  const normalizedTitle = /^工小湖/i.test(nameStr)
    ? nameStr.replace(/^工小湖\s*v?/i, '工小湖 v')
    : `工小湖 ${version}`;

  return {
    version,
    tag: raw.tag_name || version,
    title: normalizedTitle,
    date,
    isLatest: index === 0,
    htmlUrl: raw.html_url || GITHUB_RELEASES_URL,
    summary,
    sections,
    note: noteParts.length > 0 ? noteParts.join(' ') : undefined,
    rawMarkdown: rawBody,
    assets
  };
}

function buildChangelogMarkdown(releases: ReleaseLogItem[]): string {
  const latest = releases[0];
  const lines: string[] = [
    '# 工小湖更新记录',
    '',
    `> **当前最新版本**：${latest ? `${latest.version}（${latest.date}发布）` : 'v3.1.0'}`,
    '> **数据来源**：GitHub Releases (`StalinDev54/gongxiaohu`) 实时同步',
    '> **支持平台**：微信小程序 · Android 客户端 · iOS 客户端',
    ''
  ];

  releases.forEach((rel, idx) => {
    lines.push(`## ${rel.title} (${rel.date})`);
    lines.push('');
    if (rel.summary) {
      lines.push(rel.summary);
      lines.push('');
    }
    rel.sections.forEach((sec) => {
      if (sec.heading) {
        lines.push(`### ${sec.heading}`);
        lines.push('');
      }
      sec.items.forEach((item) => {
        lines.push(`- ${item}`);
      });
      lines.push('');
    });
    if (rel.note) {
      lines.push(`> ${rel.note}`);
      lines.push('');
    }
    if (rel.assets.length > 0) {
      lines.push('### 构建产物');
      lines.push('');
      rel.assets.forEach((a) => {
        lines.push(`- [${a.name} (${a.size})](${a.url})`);
      });
      lines.push('');
    }
    if (idx < releases.length - 1) {
      lines.push('---');
      lines.push('');
    }
  });

  return lines.join('\n').trim() + '\n';
}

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

  try {
    const fallbackJson = JSON.parse(
      fs.readFileSync(path.join(__dirname, 'public', 'content.json'), 'utf8')
    );
    if (fallbackJson?.changelog?.releases) {
      return fallbackJson.changelog.releases;
    }
  } catch {
    // ignore
  }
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

    try {
      const staticPath = path.join(__dirname, 'public', 'shop-item.html');
      if (fs.existsSync(staticPath)) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(fs.readFileSync(staticPath, 'utf8'));
        return;
      }
    } catch {
      // ignore
    }

    res.status(502).json({ ok: false, error: 'Failed to fetch live shop item' });
  });

  // 2. Dynamic /content.json and /api/content (merges live GitHub Releases + terms.md + privacy.md)
  const handleContentJson = async (_req: express.Request, res: express.Response) => {
    const releases = await getLiveGitHubReleases();
    const latest = releases[0];
    const termsMd = fs.readFileSync(
      path.join(__dirname, 'public', 'terms.md'),
      'utf8'
    );
    const privacyMd = fs.readFileSync(
      path.join(__dirname, 'public', 'privacy.md'),
      'utf8'
    );
    const changelogMd =
      releases.length > 0
        ? buildChangelogMarkdown(releases)
        : fs.readFileSync(path.join(__dirname, 'public', 'changelog.md'), 'utf8');

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
      app: '工小湖',
      version: latest?.version ? latest.version.replace(/^v/i, '') : '3.1.0',
      latestVersion: latest?.version || 'v3.1.0',
      updatedAt: latest?.date || '2026-11-26',
      syncedAt: new Date().toISOString(),
      githubRepo: GITHUB_REPO,
      endpoints: {
        contentJson: '/content.json',
        releasesApi: '/api/releases',
        termsMarkdown: '/terms.md',
        privacyMarkdown: '/privacy.md',
        changelogMarkdown: '/changelog.md'
      },
      terms: {
        id: 'terms',
        title: '工小湖服务条款',
        updatedAt: '2026-11-26',
        effectiveAt: '2026-10-15',
        markdown: termsMd
      },
      privacy: {
        id: 'privacy',
        title: '工小湖隐私权政策',
        updatedAt: '2026-11-26',
        effectiveAt: '2026-10-15',
        markdown: privacyMd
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
    const md =
      releases.length > 0
        ? buildChangelogMarkdown(releases)
        : fs.readFileSync(path.join(__dirname, 'public', 'changelog.md'), 'utf8');
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.send(md);
  });

  // 4. /terms.md & /privacy.md with explicit UTF-8 headers
  app.get('/terms.md', (_req, res) => {
    const md = fs.readFileSync(path.join(__dirname, 'public', 'terms.md'), 'utf8');
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(md);
  });

  app.get('/privacy.md', (_req, res) => {
    const md = fs.readFileSync(path.join(__dirname, 'public', 'privacy.md'), 'utf8');
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(md);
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
