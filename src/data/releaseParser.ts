// 单一权威数据源 (Single Source of Truth)：
// GitHub Releases 解析器与 Changelog Markdown 生成器，供前端 (src/App.tsx)、Node 服务端 (server.ts)、
// 边缘函数 (functions/api/releases.js) 与构建同步脚本 (scripts/sync-github-releases.mjs) 共同调用。

export const GITHUB_REPO = 'StalinDev54/gongxiaohu';
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
export const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases`;

export interface ReleaseSection {
  heading?: string;
  items: string[];
}

export interface ReleaseAssetItem {
  name: string;
  size: string;
  url: string;
  downloadCount?: number;
}

export interface ReleaseLogItem {
  version: string;
  tag: string;
  title: string;
  date: string;
  updatedAt?: string;
  isLatest?: boolean;
  htmlUrl: string;
  summary?: string;
  sections: ReleaseSection[];
  note?: string;
  rawMarkdown?: string;
  assets: ReleaseAssetItem[];
}

export interface GitHubRawAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
  download_count?: number;
}

export interface GitHubRawRelease {
  tag_name?: string;
  name?: string;
  published_at?: string;
  updated_at?: string;
  created_at?: string;
  html_url?: string;
  body?: string;
  draft?: boolean;
  assets?: GitHubRawAsset[];
}

export function cleanMdInline(text: string): string {
  return String(text || '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export function formatDateUTC8(isoStr?: string): string {
  if (!isoStr) return '';
  const ms = Date.parse(isoStr);
  if (Number.isNaN(ms)) return String(isoStr).slice(0, 10);
  const d = new Date(ms + 8 * 3600 * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function parseGitHubRelease(
  raw: GitHubRawRelease,
  index: number
): ReleaseLogItem {
  const nameStr = (raw.name || raw.tag_name || '').trim();
  const verMatch =
    nameStr.match(/(\d+\.\d+(?:\.\d+)?)/) ||
    (raw.tag_name || '').match(/(\d+\.\d+(?:\.\d+)?)/);
  const version = verMatch ? `v${verMatch[1]}` : raw.tag_name || nameStr;

  const publishedDate = raw.published_at || raw.created_at || '';
  const date = formatDateUTC8(publishedDate);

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

export function buildChangelogMarkdown(releases: ReleaseLogItem[]): string {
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
