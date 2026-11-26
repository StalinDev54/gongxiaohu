// EdgeOne Pages / Cloudflare Pages Edge Function for /api/releases
// Real-time proxy to GitHub Releases API with full ReleaseLogItem parsing and no caching
const GITHUB_REPO = 'StalinDev54/gongxiaohu';
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases`;

function cleanMdInline(text) {
  return String(text || '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function formatDateUTC8(isoStr) {
  if (!isoStr) return '';
  try {
    const ms = Date.parse(isoStr);
    if (Number.isNaN(ms)) return String(isoStr).slice(0, 10);
    const d = new Date(ms + 8 * 3600 * 1000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  } catch {
    return '';
  }
}

function parseGitHubRelease(raw, index) {
  const nameStr = String(raw?.name || raw?.tag_name || '').trim();
  const verMatch =
    nameStr.match(/(\d+\.\d+(?:\.\d+)?)/) ||
    String(raw?.tag_name || '').match(/(\d+\.\d+(?:\.\d+)?)/);
  const version = verMatch ? `v${verMatch[1]}` : raw?.tag_name || nameStr || 'v3.1.0';

  const publishedDate = raw?.published_at || raw?.created_at || '';
  const date = formatDateUTC8(publishedDate);

  const rawBody = String(raw?.body || '').replace(/\r\n/g, '\n').trim();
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

  const assets = Array.isArray(raw?.assets)
    ? raw.assets.map((a) => ({
        name: a?.name || 'release-asset',
        size: `${((a?.size || 0) / (1024 * 1024)).toFixed(1)} MB`,
        url: a?.browser_download_url || raw?.html_url || GITHUB_RELEASES_URL,
        downloadCount: a?.download_count
      }))
    : [];

  const normalizedTitle = /^工小湖/i.test(nameStr)
    ? nameStr.replace(/^工小湖\s*v?/i, '工小湖 v')
    : `工小湖 ${version}`;

  return {
    version,
    tag: raw?.tag_name || version,
    title: normalizedTitle,
    date,
    isLatest: index === 0,
    htmlUrl: raw?.html_url || GITHUB_RELEASES_URL,
    summary,
    sections,
    note: noteParts.length > 0 ? noteParts.join(' ') : undefined,
    rawMarkdown: rawBody,
    assets
  };
}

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
        releases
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
