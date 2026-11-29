import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const GITHUB_REPO = 'StalinDev54/gongxiaohu';
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=30&_t=${Date.now()}`;

function cleanMdInline(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function parseGitHubRelease(raw, index) {
  const nameStr = (raw.name || raw.tag_name || '').trim();
  const verMatch =
    nameStr.match(/(\d+\.\d+(?:\.\d+)?)/) ||
    (raw.tag_name || '').match(/(\d+\.\d+(?:\.\d+)?)/);
  const version = verMatch ? `v${verMatch[1]}` : raw.tag_name || nameStr;

  const publishedDate = raw.published_at || raw.created_at || '';
  const date = publishedDate
    ? new Date(publishedDate).toLocaleDateString('sv-SE', {
        timeZone: 'Asia/Shanghai'
      })
    : '';

  const rawBody = (raw.body || '').replace(/\r\n/g, '\n').trim();
  const lines = rawBody.split('\n');

  const summaryParts = [];
  const sections = [];
  let currentSection = null;
  const noteParts = [];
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
        mdHeading ? mdHeading[1] : bracketHeading[1]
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

  let summary = undefined;
  if (sections.length === 0 && summaryParts.length > 1) {
    sections.push({
      heading: '更新内容',
      items: summaryParts
    });
  } else if (summaryParts.length > 0) {
    summary = summaryParts.join(' ');
  }

  const assets = Array.isArray(raw.assets)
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
    updatedAt: raw.updated_at || raw.published_at || '',
    isLatest: index === 0,
    htmlUrl: raw.html_url || GITHUB_RELEASES_URL,
    summary,
    sections,
    note: noteParts.length > 0 ? noteParts.join(' ') : undefined,
    rawMarkdown: rawBody,
    assets
  };
}

function buildChangelogMarkdown(releases) {
  const latest = releases[0];
  const lines = [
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

async function main() {
  console.log('[sync-github-releases] Fetching live releases from GitHub...');
  const res = await fetch(GITHUB_RELEASES_API, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'GongXiaoHu-BuildSync/3.1.0',
      'Cache-Control': 'no-cache'
    }
  });

  if (!res.ok) {
    console.warn(`[sync-github-releases] GitHub API returned ${res.status}, skipping static sync.`);
    return;
  }

  const rawList = await res.json();
  if (!Array.isArray(rawList) || rawList.length === 0) return;

  const published = rawList.filter((r) => !r.draft);
  const releases = published.map((item, idx) => parseGitHubRelease(item, idx));
  const latest = releases[0];
  const changelogMd = buildChangelogMarkdown(releases);

  // 1. Write public/changelog.md
  fs.writeFileSync(path.join(ROOT, 'public', 'changelog.md'), changelogMd, 'utf8');

  // 2. Write public/content.json
  const termsMd = fs.readFileSync(path.join(ROOT, 'public', 'terms.md'), 'utf8');
  const privacyMd = fs.readFileSync(path.join(ROOT, 'public', 'privacy.md'), 'utf8');
  const contentJson = {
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
  };
  fs.writeFileSync(
    path.join(ROOT, 'public', 'content.json'),
    JSON.stringify(contentJson, null, 2),
    'utf8'
  );

  // 3. Update src/data/docsData.ts
  const docsDataPath = path.join(ROOT, 'src', 'data', 'docsData.ts');
  if (fs.existsSync(docsDataPath)) {
    let docsData = fs.readFileSync(docsDataPath, 'utf8');
    docsData = docsData.replace(
      /export const CHANGELOG_MD = [\s\S]*?;\n/,
      `export const CHANGELOG_MD = ${JSON.stringify(changelogMd)};\n`
    );
    fs.writeFileSync(docsDataPath, docsData, 'utf8');
  }

  console.log(
    `[sync-github-releases] Synced ${releases.length} releases! Latest: ${latest?.version} (${latest?.updatedAt})`
  );
}

async function syncShopItemSnapshot() {
  try {
    console.log('[sync-shop-item] Fetching live shop item from https://shop.jiclub.site/item/1...');
    const res = await fetch(`https://shop.jiclub.site/item/1?_t=${Date.now()}`, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9',
        'Cache-Control': 'no-cache'
      }
    });
    if (!res.ok) {
      console.warn(`[sync-shop-item] Shop returned ${res.status}, skipping static snapshot.`);
      return;
    }
    const html = await res.text();
    if (html.includes('<table') && html.includes('工小湖')) {
      fs.writeFileSync(path.join(ROOT, 'public', 'shop-item.html'), html, 'utf8');
      console.log(`[sync-shop-item] Saved live shop snapshot (${html.length} bytes) to public/shop-item.html`);
    }
  } catch (err) {
    console.warn('[sync-shop-item] Warning:', err.message);
  }
}

async function runAll() {
  await Promise.all([
    main().catch((err) => {
      console.warn('[sync-github-releases] Warning:', err.message);
    }),
    syncShopItemSnapshot()
  ]);
}

runAll();
