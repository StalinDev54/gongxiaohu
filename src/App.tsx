import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Github,
  GraduationCap,
  History,
  Menu,
  Navigation,
  Package,
  QrCode,
  RefreshCw,
  Share,
  Sparkles,
  Star,
  Tag,
  User,
  X
} from 'lucide-react';

type PageView = 'landing' | 'store' | 'plans' | 'releases' | 'terms' | 'privacy';

const LOGO_URL = 'https://wework.qpic.cn/wwpic3az/121013_b5N-cfkWQ6CtmCI_1792308181/0';
const LOGO_FALLBACK_URL = '/blog-assets/logo_official.png';
const GITHUB_REPO = 'StalinDev54/gongxiaohu';
const GITHUB_URL = `https://github.com/${GITHUB_REPO}`;
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases`;
const ANDROID_DOWNLOAD_URL = 'https://pan.quark.cn/s/236c3ee4c001#/list/share';
const IOS_DOWNLOAD_URL = 'https://testflight.apple.com/join/NFbV8uzn';
const PRO_SHOP_URL = 'https://shop.jiclub.site/item/1';
const SHOP_LOGIN_URL = 'https://shop.jiclub.site/user/authentication/login';
const SHOP_PROMOTE_URL = 'https://shop.jiclub.site/user/agent/promote';
const SHOP_SESSION_API = 'https://shop.jiclub.site/api/gongxiaohu/shopSession';
const SHOP_CHANNEL_IMAGE_URL =
  'https://wework.qpic.cn/wwpic3az/293176_jW9PC57HTTWfUfS_1791909756/0';
const RELEASES_CACHE_KEY = 'gxh_github_releases_cache_v1';

interface ShopUser {
  id: number;
  username: string;
  email: string;
  avatar: string;
  balance: string;
  coin: string;
  integral: number;
  group_name: string;
  share_url: string;
  promote_url: string;
  dashboard_url: string;
}

interface ScreenshotItem {
  id: string;
  title: string;
  src: string;
}

interface ReviewItem {
  id: string;
  title: string;
  author: string;
  date: string;
  rating: number;
  content: string;
}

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
  return String(text || '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function formatDateUTC8(isoStr?: string): string {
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

function parseGitHubRelease(raw: GitHubRawRelease, index: number): ReleaseLogItem {
  const nameStr = String(raw?.name || raw?.tag_name || '').trim();
  const verMatch =
    nameStr.match(/(\d+\.\d+(?:\.\d+)?)/) ||
    String(raw?.tag_name || '').match(/(\d+\.\d+(?:\.\d+)?)/);
  const version = verMatch ? `v${verMatch[1]}` : String(raw?.tag_name || nameStr || 'v3.1.0');

  const publishedDate = raw?.published_at || raw?.created_at || '';
  const date = formatDateUTC8(publishedDate);

  const rawBody = String(raw?.body || '').replace(/\r\n/g, '\n').trim();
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

    // Skip top title line if it just repeats 工小湖 vX.X.X or 更新日志
    if (
      i === 0 &&
      (/^#{1,2}\s+/.test(trimmed) ||
        (/工小湖/.test(trimmed) && /更新日志$/.test(trimmed)))
    ) {
      continue;
    }

    // Blockquote note (> ...)
    if (trimmed.startsWith('>')) {
      noteParts.push(cleanMdInline(trimmed.replace(/^>\s*/, '')));
      continue;
    }

    // Markdown heading (### ...) or bracket heading (【...】)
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

    // Bullet item (- / * / • / +) including nested indented bullets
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

    // Plain text line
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
    assets
  };
}

function normalizeReleaseList(rawList: unknown): ReleaseLogItem[] {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const results: ReleaseLogItem[] = [];

  for (let idx = 0; idx < rawList.length; idx++) {
    const item = rawList[idx];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (obj.draft === true) continue;

    // Case 1: Already a parsed ReleaseLogItem (has sections array)
    if (typeof obj.version === 'string' && Array.isArray(obj.sections)) {
      const versionStr = String(obj.version || 'v3.1.0');
      const sections: ReleaseSection[] = obj.sections
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s) => ({
          heading: typeof s.heading === 'string' ? s.heading : undefined,
          items: Array.isArray(s.items) ? s.items.map((it) => String(it || '')) : []
        }));

      const assets: ReleaseAssetItem[] = Array.isArray(obj.assets)
        ? obj.assets
          .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
          .map((a) => ({
            name: String(a.name || 'release-asset'),
            size:
              typeof a.size === 'number'
                ? `${(a.size / (1024 * 1024)).toFixed(1)} MB`
                : String(a.size || ''),
            url: String(a.url || a.browser_download_url || GITHUB_RELEASES_URL),
            downloadCount:
              typeof a.downloadCount === 'number' ? a.downloadCount : undefined
          }))
        : [];

      results.push({
        version: versionStr,
        tag: String(obj.tag || versionStr),
        title: String(obj.title || `工小湖 ${versionStr}`),
        date: String(obj.date || ''),
        isLatest: results.length === 0,
        htmlUrl: String(obj.htmlUrl || obj.html_url || GITHUB_RELEASES_URL),
        summary: typeof obj.summary === 'string' ? obj.summary : undefined,
        sections,
        note: typeof obj.note === 'string' ? obj.note : undefined,
        assets
      });
    } else {
      // Case 2: Raw GitHub API release object (tag_name, body, etc.)
      try {
        const parsed = parseGitHubRelease(obj as GitHubRawRelease, results.length);
        results.push(parsed);
      } catch {
        // skip malformed item
      }
    }
  }

  return results;
}

function extractWhatsNewCards(
  release?: ReleaseLogItem
): Array<{ title: string; desc: string }> {
  if (!release) return [];
  const cards: Array<{ title: string; desc: string }> = [];
  const seenTitles = new Set<string>();
  const sections = Array.isArray(release.sections) ? release.sections : [];

  for (const sec of sections) {
    const items = Array.isArray(sec?.items) ? sec.items : [];
    for (const rawItem of items) {
      const item = String(rawItem || '');
      const colonIdx = item.indexOf('：');
      if (colonIdx > 0 && colonIdx <= 22) {
        const title = item.slice(0, colonIdx).trim();
        const desc = item.slice(colonIdx + 1).trim();
        if (!seenTitles.has(title) && desc) {
          seenTitles.add(title);
          cards.push({ title, desc });
        } else if (seenTitles.has(title) && desc) {
          const existing = cards.find((c) => c.title === title);
          if (existing && existing.desc.length < 75) {
            existing.desc = `${existing.desc.replace(/[。；]$/, '')}；${desc}`;
          }
        }
      }
      if (cards.length >= 4) break;
    }
    if (cards.length >= 4) break;
  }

  if (cards.length < 4) {
    for (const sec of sections) {
      const items = Array.isArray(sec?.items) ? sec.items : [];
      const remaining = items.filter((rawItem) => {
        const item = String(rawItem || '');
        const colonIdx = item.indexOf('：');
        return !(colonIdx > 0 && colonIdx <= 22);
      });
      if (remaining.length > 0) {
        const title = sec.heading || '体验优化与问题修复';
        if (!seenTitles.has(title)) {
          seenTitles.add(title);
          cards.push({
            title,
            desc: remaining.slice(0, 2).join(' ')
          });
        }
      }
      if (cards.length >= 4) break;
    }
  }

  if (cards.length === 0 && release.summary) {
    cards.push({
      title: `${release.title || '最新版本'} 核心更新`,
      desc: release.summary
    });
  }

  return cards.slice(0, 4);
}

const FALLBACK_RELEASE_LOGS: ReleaseLogItem[] = [
  {
    version: 'v3.1.0',
    tag: '3.10',
    title: '工小湖 v3.1.0',
    date: '2026-11-26',
    isLatest: true,
    htmlUrl: 'https://github.com/StalinDev54/gongxiaohu/releases/tag/3.10',
    sections: [
      {
        heading: '新增功能',
        items: [
          '雨课堂随堂参考：上线自动参考功能（支持深度 / 快速双模式），全等级会员可用、Pro 不限次数，全体用户获赠 3 次体验次数；新增全屏流光与课件柔和流光动效。',
          '课件导出与刷题回顾：支持课堂课件一键导出保存，支持历史参考题目重温与错题重练。',
          '头歌实训参考与自动通关：实训关卡新增思路参考，自动审题、彩色语法高亮呈现，完成后并发填入并提交评测；评测未通过支持带最新报错继续参考；客观题同步展示逐题解析。',
          '头歌实训参考与自动通关：课堂与班级作业列表支持长按开启一键自动模式，循环参考直至通关（可随时中止）。',
          '头歌实训参考与自动通关：开放底部答疑入口并解除输入框字数限制。',
          '头歌手机验证码登录：支持手机号 + 短信验证码快捷登录，优化登录弹窗层级，去除嵌套 Tab。'
        ]
      },
      {
        heading: '修复与优化',
        items: [
          '修复头歌多账号切换时因本地缓存导致关卡误报已通关的问题，改为以服务端实时状态为准。',
          '修复头歌参考弹窗代码高亮渲染导致的页面抽搐闪烁问题。',
          '优化参考弹窗收起逻辑：分析进行中关闭弹窗不中断进度，悬浮状态岛持续显示。'
        ]
      }
    ],
    note: '注：参考功能需关联头歌账号（支持端内手机号快捷登录/注册），内容仅供学习参考。',
    assets: [
      {
        name: '__UNI__A896164__20261126172102.apk',
        size: '15.5 MB',
        url: 'https://github.com/StalinDev54/gongxiaohu/releases/download/3.10/__UNI__A896164__20261126172102.apk'
      }
    ]
  },
  {
    version: 'v3.0',
    tag: '3.0',
    title: '工小湖 v3.0',
    date: '2026-11-17',
    htmlUrl: 'https://github.com/StalinDev54/gongxiaohu/releases/tag/3.0',
    summary:
      '工小湖 3.0 已正式上线，新增支持头歌（EduCoder）系统。我们将持续优化功能与服务，您的每一份赞助都是项目持续运营和发展的动力。',
    sections: [],
    assets: [
      {
        name: '__UNI__A896164_1117110406.ipa',
        size: '10.6 MB',
        url: 'https://github.com/StalinDev54/gongxiaohu/releases/download/3.0/__UNI__A896164_1117110406.ipa'
      },
      {
        name: '__UNI__A896164__20261117103934.apk',
        size: '15.7 MB',
        url: 'https://github.com/StalinDev54/gongxiaohu/releases/download/3.0/__UNI__A896164__20261117103934.apk'
      }
    ]
  },
  {
    version: 'v2.1.0',
    tag: '2.1.0',
    title: '工小湖 v2.1.0',
    date: '2026-10-25',
    htmlUrl: 'https://github.com/StalinDev54/gongxiaohu/releases/tag/2.1.0',
    sections: [
      {
        heading: '雨课堂',
        items: [
          '新增手机短信验证码免密登录，无需扫码',
          '接入腾讯防水墙人机验证，适配 App 与小程序双端',
          '支持多服务器节点切换（通用版 / 高校定制节点）',
          '上课列表与课堂交互全面改用官方直连，响应更稳定'
        ]
      },
      {
        heading: '诊断与工具',
        items: [
          '新增「服务与网络状态」诊断页（关于页连续点击版本号 5 次进入）',
          '支持雨课堂官方节点与网络链路的实时测速排查'
        ]
      },
      {
        heading: '优化与修复',
        items: [
          '优化雨课堂会话持久化与多账号切换，修复偶现掉登录态问题',
          '精简后端中继冗余，降低网络通信耗时'
        ]
      }
    ],
    assets: [
      {
        name: '__UNI__A896164_1025223648.apk',
        size: '15.5 MB',
        url: 'https://github.com/StalinDev54/gongxiaohu/releases/download/2.1.0/__UNI__A896164_1025223648.apk'
      },
      {
        name: '__UNI__A896164_1025224054.ipa',
        size: '10.5 MB',
        url: 'https://github.com/StalinDev54/gongxiaohu/releases/download/2.1.0/__UNI__A896164_1025224054.ipa'
      }
    ]
  },
  {
    version: 'v2.0.1',
    tag: '生产',
    title: '工小湖 v2.0.1',
    date: '2026-10-18',
    htmlUrl: 'https://github.com/StalinDev54/gongxiaohu/releases/tag/%E7%94%9F%E4%BA%A7',
    sections: [
      {
        heading: '更新内容',
        items: [
          '修复安卓上课无法进入',
          '填空题渲染单题，投票无法多选；',
          '新增iOS包'
        ]
      }
    ],
    assets: [
      {
        name: '__UNI__A896164_1020204100.ipa',
        size: '10.5 MB',
        url: 'https://github.com/StalinDev54/gongxiaohu/releases/download/%E7%94%9F%E4%BA%A7/__UNI__A896164_1020204100.ipa'
      },
      {
        name: '__UNI__A896164__20261018210417.apk',
        size: '15.3 MB',
        url: 'https://github.com/StalinDev54/gongxiaohu/releases/download/%E7%94%9F%E4%BA%A7/__UNI__A896164__20261018210417.apk'
      }
    ]
  }
];

const SCREENSHOTS: ScreenshotItem[] = [
  {
    id: 'home',
    title: '雨课堂快速进班',
    src: '/blog-assets/02_home_live_class.png'
  },
  {
    id: 'educoder-drawer',
    title: '头歌抽屉式代码终端',
    src: '/blog-assets/educoder_01_code_drawer.png'
  },
  {
    id: 'educoder-home',
    title: '8,930 门头歌实训',
    src: '/blog-assets/educoder_02_home_shixun.png'
  },
  {
    id: 'slides',
    title: '百页课件丝滑预览',
    src: '/blog-assets/05_slides_bgp_preview.png'
  },
  {
    id: 'choice',
    title: '随堂习题轻量弹窗',
    src: '/blog-assets/07_quiz_single_choice.png'
  },
  {
    id: 'makeup',
    title: '超时补交与草稿防丢',
    src: '/blog-assets/03_quiz_timeout_makeup.png'
  }
];

interface AppStorePosterItem {
  id: string;
  headlineTop: string;
  headlineAccent: string;
  headlineBottom?: string;
  sub?: string;
  bgClass: string;
  textClass: string;
  accentClass: string;
  title: string;
  src: string;
}

const APP_STORE_POSTERS: AppStorePosterItem[] = [
  {
    id: 'poster-1',
    headlineTop: '开课自动感知，',
    headlineAccent: '快速进班',
    headlineBottom: '一步直达课堂。',
    bgClass: 'bg-gradient-to-b from-[#EDE8DC] via-[#E5DFD0] to-[#D6CEBC]',
    textClass: 'text-[#18181B]',
    accentClass: 'text-[#9E7B1C] italic',
    title: '雨课堂快速进班',
    src: '/blog-assets/02_home_live_class.png'
  },
  {
    id: 'poster-2',
    headlineTop: '抽屉式代码终端，',
    headlineAccent: '随时动手实训。',
    bgClass: 'bg-gradient-to-b from-[#D27A2C] via-[#DC8634] to-[#B8621B]',
    textClass: 'text-white',
    accentClass: 'text-[#FFF3D6] italic',
    title: '头歌抽屉式代码终端',
    src: '/blog-assets/educoder_01_code_drawer.png'
  },
  {
    id: 'poster-3',
    headlineTop: '百页课件与习题，',
    headlineAccent: '终于丝滑同屏。',
    bgClass: 'bg-gradient-to-b from-[#DCE2EE] via-[#CFD7E8] to-[#BFC9DF]',
    textClass: 'text-[#2D3648]',
    accentClass: 'text-[#4E6CE6] italic',
    title: '百页课件丝滑预览',
    src: '/blog-assets/05_slides_bgp_preview.png'
  },
  {
    id: 'poster-4',
    headlineTop: '8,930 门名校实训，',
    headlineAccent: '一键自动通关。',
    sub: '支持自动审题思路参考、代码高亮与云端容器评测。',
    bgClass: 'bg-gradient-to-b from-[#1D356B] via-[#23407E] to-[#152852]',
    textClass: 'text-white',
    accentClass: 'text-[#93C5FD] italic',
    title: '8,930 门头歌实训',
    src: '/blog-assets/educoder_02_home_shixun.png'
  },
  {
    id: 'poster-5',
    headlineTop: '轻量弹窗点选即交，',
    headlineAccent: '从不遮挡课件。',
    bgClass: 'bg-gradient-to-b from-[#174E4F] via-[#1D6364] to-[#113B3C]',
    textClass: 'text-white',
    accentClass: 'text-[#6EE7B7] italic',
    title: '随堂习题轻量弹窗',
    src: '/blog-assets/07_quiz_single_choice.png'
  },
  {
    id: 'poster-6',
    headlineTop: '超时补交与本地草稿，',
    headlineAccent: '时刻稳妥防丢。',
    bgClass: 'bg-gradient-to-b from-[#3B2667] via-[#4A3080] to-[#291A4A]',
    textClass: 'text-white',
    accentClass: 'text-[#DDD6FE] italic',
    title: '超时补交与草稿防丢',
    src: '/blog-assets/03_quiz_timeout_makeup.png'
  }
];

const REVIEWS: ReviewItem[] = [
  {
    id: 'r1',
    title: '一个工小湖让校园生活更简单，上课太省心了',
    author: '计科24级同学',
    date: '昨天',
    rating: 5,
    content:
      '打开工小湖就能快速进班，顶栏实时显示上课与教务日程状态，230页的计网PPT划起来完全不卡，查课表、看成绩、刷实训都在一个工具里搞定。'
  },
  {
    id: 'r2',
    title: '把头歌搬到手机上，随时动手写代码',
    author: '软工在读生',
    date: '2天前',
    rating: 5,
    content:
      '上推拉出代码抽屉、下拉对照实验指导书，虚拟键盘上面还有Tab和括号符号栏，写完直接点右下角提交云端沙箱评测，在自习室不用背电脑也能随时动手实训！'
  },
  {
    id: 'r3',
    title: '超时补交和草稿防丢太实用了',
    author: '湖工早八人',
    date: '本周',
    rating: 5,
    content:
      '随堂作答实时存草稿防丢，还能上传9张解题草稿图、支持超时补交，老师发题时底部弹出轻量卡片一点就交，完全不挡正在看的课件。'
  }
];

interface GalleryShotItem {
  id: string;
  title: string;
  sub: string;
  src: string;
}

const EDUCODER_GALLERY: GalleryShotItem[] = [
  {
    id: 'ec-1',
    title: '抽屉式代码终端',
    sub: '上推写代码、下拉读指导书，一键提交云端评测',
    src: '/blog-assets/educoder_01_code_drawer.png'
  },
  {
    id: 'ec-2',
    title: '8,930 门动手实训',
    sub: '底部常驻未完成班级作业条，进度官方云端同步',
    src: '/blog-assets/educoder_02_home_shixun.png'
  },
  {
    id: 'ec-3',
    title: '北大《软件工程》开放课',
    sub: '在线浏览名校 OBE 教学大纲，手机端直接闯关',
    src: '/blog-assets/educoder_03_pku_course.png'
  },
  {
    id: 'ec-4',
    title: '11 章 AI + X 跨学科实训',
    sub: '支持自动审题思路参考与长按作业一键自动通关',
    src: '/blog-assets/educoder_04_ai_chapters.png'
  },
  {
    id: 'ec-5',
    title: 'DeepSeek R1 容器沙箱实战',
    sub: '云端 Linux 隔离环境，编写 Shell 脚本检测大模型服务',
    src: '/blog-assets/educoder_05_deepseek_shell.png'
  }
];

const YUKETANG_GALLERY: GalleryShotItem[] = [
  {
    id: 'ykt-2',
    title: '快速进班 · 直达课堂',
    sub: '检测到开课自动提示，点亮屏幕一键快速进入课堂',
    src: '/blog-assets/02_home_live_class.png'
  },
  {
    id: 'ykt-3',
    title: '百页课件丝滑预览与导出',
    sub: '230 页计网 BGP 讲义秒开，支持一键导出保存',
    src: '/blog-assets/05_slides_bgp_preview.png'
  },
  {
    id: 'ykt-4',
    title: '课件与习题独立分栏',
    sub: '支持深度/快速双模式随堂参考，提前查看整节习题',
    src: '/blog-assets/06_quiz_list_python.png'
  },
  {
    id: 'ykt-5',
    title: '轻量弹窗点选即交',
    sub: '发题不再全屏遮挡 PPT，随时切回查看公式推导',
    src: '/blog-assets/07_quiz_single_choice.png'
  },
  {
    id: 'ykt-6',
    title: '超时补交与草稿防丢',
    sub: '本地实时存草稿并支持 9 张解题附图与超时补答',
    src: '/blog-assets/03_quiz_timeout_makeup.png'
  },
  {
    id: 'ykt-7',
    title: '课堂与教务自动化设置',
    sub: '支持手机号快捷登录、自动签到与节点测速诊断',
    src: '/blog-assets/04_advanced_sign_settings.png'
  }
];

const EDUCODER_LOGO_URL = '/assets/aistudio/image_615e92d8.png';
const YUKETANG_LOGO_URL = '/blog-assets/icon_yuketang.ico';

const ECOSYSTEM_PLATFORMS = [
  {
    id: 'yuketang',
    name: '雨课堂 Yuketang',
    org: '清华大学 · 学堂在线智慧教学平台',
    desc: '快速进班、百页课件丝滑预览与导出、随堂测验独立分栏与超时补答协同。',
    url: 'https://www.yuketang.cn',
    domain: 'yuketang.cn',
    icon: YUKETANG_LOGO_URL
  },
  {
    id: 'educoder',
    name: '头歌 EduCoder',
    org: '国防科技大学 · 实践教学与开源创新平台',
    desc: '8,930+ 动手实训项目、顶尖名校开放课、抽屉式移动代码终端与云端容器评测。',
    url: 'https://www.educoder.net',
    domain: 'educoder.net',
    icon: EDUCODER_LOGO_URL
  }
];

function sanitizeText(text: string): string {
  return text.replace(/免扫码/g, '快速').trim();
}

interface ShopCompareRow {
  feature: string;
  basicVal: string;
  proVal: string;
}

interface ShopSkuItem {
  name: string;
  price: string;
  rawPrice: string;
  duration: string;
  desc: string;
}

interface ShopRulePoint {
  title: string;
  desc: string;
}

interface ShopFaqItem {
  question: string;
  answerLines: string[];
}

const PLAN_FAQS: ShopFaqItem[] = [
  {
    question: '免费版「基础用户」和「工小湖 Pro」有什么区别？',
    answerLines: [
      '基础用户完全免费，已覆盖日常上课、课件丝滑同步、教务课表成绩查询以及头歌（EduCoder）实训辅助等核心体验。',
      '工小湖 Pro 解除全部高级能力限制，支持无限次免广告课堂参考、全量课件 PDF 导出、动态码辅助与超时补交等功能。'
    ]
  },
  {
    question: '注册成为「购买会员」和购买「工小湖 Pro」一样吗？',
    answerLines: [
      '不一样。免费注册账号后即成为「购买会员」，并非直接获赠工小湖 Pro 订阅；解锁 Pro 功能仍需按天、按月或按季自由选购。',
      '购买会员可享充值满额加赠、自购最高六折专属折扣、后台工单一对一支持，并可立即开启推广中心邀请赚钱。'
    ]
  },
  {
    question: '推广中心怎么赚钱？邀请注册和购买都有分佣吗？',
    answerLines: [
      '登录推广中心即可获取专属推广链接，分享给同学后，受邀好友完成注册并产生充值或购卡消费均可触发佣金分成。',
      '推广业绩越高返佣比例越高（最高可享 40% 分佣空间），账单实时入账结算，达标还有机会解锁永久会员权益。'
    ]
  },
  {
    question: '不升级 Pro 可以免费获得课堂参考次数吗？',
    answerLines: [
      '可以。基础用户不仅自带初始免费次数，还可通过每日连续阶梯签到持续累积（跨天不清零），或在微信小程序通过趣味品鉴额外增次。',
      '所有已经参考过的历史题目在再次回显与复盘时均免扣次数。'
    ]
  },
  {
    question: '购买后如何查询订单并激活兑换码？',
    answerLines: [
      '支付成功后页面通常会自动展示兑换码；如未收到邮件，可登录账号进入订单查询页，凭支付账单中的「商家订单号」随时找回。',
      '打开工小湖客户端（微信小程序 / iOS / Android），进入「支持中心 → 兑换码兑换」，填入兑换码并验证对应注册邮箱即可完成激活与绑定。'
    ]
  },
  {
    question: '支持多设备使用吗？我的账号与隐私安全吗？',
    answerLines: [
      '全面支持微信小程序、iOS 与 Android 客户端，流畅节点保障多端上课与实训体验。',
      '登录会话凭证仅加密驻留于个人设备本地沙盒内，绝不截留明文密码，随时支持一键解绑或清空全部本地数据。'
    ]
  },
  {
    question: '遇到激活、使用或售后问题如何获取一对一支持？',
    answerLines: [
      '注册成为购买会员后，可直接在后台发起一对一专属工单，账号激活、兑换码与推广分佣结算问题均由工程师优先跟进处理。',
      '你也可以点击上方官方频道卡片扫码加入官方频道，及时获取版本更新通知与老用户专属福利。'
    ]
  }
];

interface ShopComparePlanData {
  planName: string;
  basicTitle: string;
  basicPrice: string;
  basicDesc: string;
  proTitle: string;
  proPrice: string;
  proMonthlyRaw: string;
  proDesc: string;
  skus: ShopSkuItem[];
  rows: ShopCompareRow[];
  signInLadder: string[];
  signInMaxTotal: string;
  initialFreeCount: string;
  adBonusCount: string;
  referenceRules: ShopRulePoint[];
  registerPromoBadge: string;
  rechargeBonuses: Array<{ amount: string; bonus: string }>;
  referralPerks: ShopRulePoint[];
  activationSteps: string[];
  orderSteps: string[];
  channelHeading: string;
  channelDesc: string;
  channelImageUrl: string;
}

const EMPTY_SHOP_COMPARE_DATA: ShopComparePlanData = {
  planName: '',
  basicTitle: '基础用户',
  basicPrice: 'CN¥0',
  basicDesc: '',
  proTitle: '工小湖 Pro',
  proPrice: '',
  proMonthlyRaw: '',
  proDesc: '',
  skus: [],
  rows: [],
  signInLadder: [],
  signInMaxTotal: '',
  initialFreeCount: '',
  adBonusCount: '',
  referenceRules: [],
  registerPromoBadge: '',
  rechargeBonuses: [],
  referralPerks: [],
  activationSteps: [],
  orderSteps: [],
  channelHeading: '',
  channelDesc: '',
  channelImageUrl: SHOP_CHANNEL_IMAGE_URL
};

function parseLiveShopComparisonHtml(htmlText: string): ShopComparePlanData | null {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlText, 'text/html');
    const richRoot = doc.querySelector('.acg-rich') || doc.body;
    const tables = Array.from(richRoot.querySelectorAll('table'));
    const table = tables[0];
    if (!table) return null;

    const ths = Array.from(table.querySelectorAll('thead th')).map((th) =>
      sanitizeText(th.textContent || '')
    );
    const basicTitle = ths[1] || '基础用户';
    const proTitle = ths[2] || '工小湖 Pro';

    const trs = Array.from(table.querySelectorAll('tbody tr'));
    const rows: ShopCompareRow[] = [];
    for (const tr of trs) {
      const tds = Array.from(tr.querySelectorAll('td')).map((td) =>
        sanitizeText(td.textContent || '')
      );
      if (tds.length >= 3 && tds[0]) {
        rows.push({
          feature: tds[0],
          basicVal: tds[1] || '—',
          proVal: tds[2] || '✓'
        });
      }
    }

    if (rows.length === 0) return null;

    // Parse basic & pro summary paragraphs
    let basicDesc = '';
    let proDesc = '';
    const allPs = Array.from(richRoot.querySelectorAll('p'));
    for (const p of allPs) {
      const txt = sanitizeText(p.textContent || '');
      if (txt.startsWith('基础用户：') || txt.startsWith('基础用户:')) {
        basicDesc = txt.replace(/^基础用户[：:]\s*/, '');
      } else if (txt.startsWith('工小湖 Pro：') || txt.startsWith('工小湖 Pro:')) {
        proDesc = txt.replace(/^工小湖 Pro[：:]\s*/, '');
      }
    }

    // Parse 课堂参考使用规则 (signInLadder, initialFreeCount, signInMaxTotal, adBonusCount, referenceRules)
    let signInLadder: string[] = [];
    let signInMaxTotal = '';
    let initialFreeCount = '';
    let adBonusCount = '';
    const referenceRules: ShopRulePoint[] = [];

    const h3List = Array.from(richRoot.querySelectorAll('h3'));
    const refRuleH3 = h3List.find((h) => (h.textContent || '').includes('课堂参考'));
    const refUl = refRuleH3?.nextElementSibling;
    if (refUl && refUl.tagName.toLowerCase() === 'ul') {
      const lis = Array.from(refUl.querySelectorAll('li'));
      for (const li of lis) {
        const rawText = sanitizeText(li.textContent || '');
        const codeEl = li.querySelector('code');
        if (codeEl?.textContent) {
          signInLadder = codeEl.textContent
            .split('/')
            .map((s) => s.trim())
            .filter(Boolean);
        }
        const strongs = Array.from(li.querySelectorAll('strong')).map((s) =>
          sanitizeText(s.textContent || '')
        );
        const headingStrong = strongs[0] || '';
        const bodyText = rawText
          .replace(new RegExp(`^${headingStrong}[：:]?\\s*`), '')
          .trim();

        if (headingStrong.includes('初始')) {
          initialFreeCount = strongs[1] || '';
        } else if (headingStrong.includes('签到')) {
          signInMaxTotal = strongs[1] || '';
        } else if (headingStrong.includes('品鉴') || headingStrong.includes('广告')) {
          adBonusCount = strongs[1] || '';
        }

        if (headingStrong || bodyText) {
          referenceRules.push({
            title: headingStrong || '规则说明',
            desc: bodyText || rawText
          });
        }
      }
    }

    // Parse second table (recharge bonus tiers)
    const rechargeBonuses: Array<{ amount: string; bonus: string }> = [];
    if (tables[1]) {
      const bonusTrs = Array.from(tables[1].querySelectorAll('tbody tr'));
      for (const tr of bonusTrs) {
        const tds = Array.from(tr.querySelectorAll('td')).map((td) =>
          sanitizeText(td.textContent || '')
        );
        if (tds.length >= 2 && tds[0] && tds[1]) {
          rechargeBonuses.push({ amount: tds[0], bonus: tds[1] });
        }
      }
    }

    // Parse section headings (h2) dynamically for register promo, referral perks, order query, activation steps, and channel welfare
    let registerPromoBadge = '';
    const referralPerks: ShopRulePoint[] = [];
    const orderSteps: string[] = [];
    const activationSteps: string[] = [];
    let channelHeading = '';
    let channelDesc = '';
    let channelImageUrl = SHOP_CHANNEL_IMAGE_URL;

    const h2List = Array.from(richRoot.querySelectorAll('h2'));
    for (const h2 of h2List) {
      const rawH2 = sanitizeText(h2.textContent || '');
      const cleanTitle = rawH2.replace(/^[一二三四五六七八九十]+[、.．]\s*/, '').trim();

      let sibling = h2.nextElementSibling;
      while (sibling && sibling.tagName.toLowerCase() !== 'h2') {
        const tag = sibling.tagName.toLowerCase();
        if (tag === 'h3') {
          sibling = sibling.nextElementSibling;
          if (sibling && (sibling.tagName.toLowerCase() === 'ul' || sibling.tagName.toLowerCase() === 'ol')) {
            sibling = sibling.nextElementSibling;
          }
          continue;
        }

        if (tag === 'p') {
          const pTxt = sanitizeText(sibling.textContent || '');
          if (pTxt) {
            if (rawH2.includes('注册') && (pTxt.includes('免费') || pTxt.includes('🎁'))) {
              registerPromoBadge = pTxt.replace(/^🎁\s*/, '');
            }
            if (rawH2.includes('老用户') || rawH2.includes('福利')) {
              if (!rawH2.includes('注册')) {
                channelDesc = pTxt;
              }
            }
          }
        } else if (tag === 'ul' || tag === 'ol') {
          const lis = Array.from(sibling.querySelectorAll('li'));
          for (const li of lis) {
            const liTxt = sanitizeText(li.textContent || '');
            if (rawH2.includes('推广')) {
              const st = sanitizeText(li.querySelector('strong')?.textContent || '');
              const desc = liTxt.replace(new RegExp(`^${st}[：:]?\\s*`), '').trim();
              if (st || desc) {
                referralPerks.push({ title: st, desc });
              }
            } else if (rawH2.includes('订单')) {
              if (liTxt) orderSteps.push(liTxt);
            } else if (rawH2.includes('激活') || rawH2.includes('兑换码')) {
              if (liTxt) activationSteps.push(liTxt);
            }
          }
        } else if (tag === 'img') {
          const src = sibling.getAttribute('src')?.trim() || '';
          if (src && (src.includes('wework.qpic.cn') || rawH2.includes('福利'))) {
            channelImageUrl = src;
          }
        }

        const nestedImg = sibling.querySelector?.('img');
        if (nestedImg) {
          const nSrc = nestedImg.getAttribute('src')?.trim() || '';
          if (nSrc && nSrc.includes('wework.qpic.cn')) {
            channelImageUrl = nSrc;
          }
        }

        sibling = sibling.nextElementSibling;
      }

      if (rawH2.includes('老用户')) {
        channelHeading = cleanTitle;
      }
    }

    // Parse _var_item JSON for live SKUs, prices, durations, and descriptions
    let planName = '工小湖 · 会员赞助计划';
    let proPrice = '';
    let proMonthlyRaw = '';
    const skus: ShopSkuItem[] = [];

    const varMatch = htmlText.match(/setVar\("_var_item",\s*(\{[\s\S]*?\})\);/);
    if (varMatch?.[1]) {
      try {
        const itemJson = JSON.parse(varMatch[1]);
        if (itemJson?.name) {
          planName = sanitizeText(String(itemJson.name));
        }
        const categoryObj = itemJson?.config?.category || {};
        const durationObj = itemJson?.config?.duration || {};
        const descObj = itemJson?.config?.description || {};
        const descEntries = Object.entries(descObj).map(([k, v]) => ({
          key: String(k),
          val: sanitizeText(String(v))
        }));

        if (categoryObj && typeof categoryObj === 'object') {
          const catEntries = Object.entries(categoryObj);
          catEntries.forEach(([k, v], idx) => {
            const skuName = sanitizeText(String(k));
            const rawNum = String(v).trim();
            const dur =
              durationObj[k] ||
              (skuName.includes('天') ? '1d' : skuName.includes('月') ? '30d' : '90d');
            const matchedDesc =
              descEntries.find((d) => d.key.includes(skuName.slice(0, 2)))?.val ||
              descEntries[idx + 1]?.val ||
              '';

            skus.push({
              name: skuName,
              price: `CN¥${rawNum}`,
              rawPrice: rawNum,
              duration: String(dur),
              desc: matchedDesc
            });
          });

          if (categoryObj['按月发电']) {
            proMonthlyRaw = String(categoryObj['按月发电']);
            proPrice = `CN¥${proMonthlyRaw}/月`;
          } else if (skus[0]) {
            proMonthlyRaw = skus[0].rawPrice;
            proPrice = skus[0].price;
          }
        }
      } catch {
        // ignore JSON parse errors
      }
    }

    return {
      planName,
      basicTitle,
      basicPrice: 'CN¥0',
      basicDesc,
      proTitle,
      proPrice,
      proMonthlyRaw,
      proDesc,
      skus,
      rows,
      signInLadder,
      signInMaxTotal,
      initialFreeCount,
      adBonusCount,
      referenceRules,
      registerPromoBadge,
      rechargeBonuses,
      referralPerks,
      activationSteps,
      orderSteps,
      channelHeading,
      channelDesc,
      channelImageUrl
    };
  } catch {
    return null;
  }
}


function GitHubStarIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 0 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z" />
    </svg>
  );
}

function getPathForView(view: PageView): string {
  switch (view) {
    case 'plans':
      return '/plans';
    case 'store':
      return '/store';
    case 'releases':
      return '/releases';
    case 'terms':
      return '/terms';
    case 'privacy':
      return '/privacy';
    case 'landing':
    default:
      return '/';
  }
}

function getInitialView(): PageView {
  try {
    const rawPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    if (
      rawPath === '/plans' ||
      rawPath === '/plan' ||
      rawPath === '/pricing' ||
      rawPath === '/compare'
    ) {
      return 'plans';
    }
    if (rawPath === '/store' || rawPath === '/download' || rawPath === '/app') {
      return 'store';
    }
    if (rawPath === '/releases' || rawPath === '/changelog') {
      return 'releases';
    }
    if (rawPath === '/terms') {
      return 'terms';
    }
    if (rawPath === '/privacy') {
      return 'privacy';
    }

    const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    if (hash === 'plans' || hash === 'plan' || hash === 'pricing') return 'plans';
    if (hash === 'store' || hash === 'download') return 'store';
    if (hash === 'releases' || hash === 'changelog') return 'releases';
    if (hash === 'terms') return 'terms';
    if (hash === 'privacy') return 'privacy';

    const params = new URLSearchParams(window.location.search);
    const queryTab = (params.get('tab') || params.get('type') || '').toLowerCase();
    if (queryTab === 'terms') return 'terms';
    if (queryTab === 'privacy') return 'privacy';
    if (queryTab === 'plans' || queryTab === 'plan' || queryTab === 'pricing') return 'plans';
    if (queryTab === 'releases' || queryTab === 'changelog') return 'releases';
    if (queryTab === 'store' || queryTab === 'download') return 'store';
  } catch {
    // ignore
  }
  return 'landing';
}

function AppContent() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const educoderScrollRef = useRef<HTMLDivElement>(null);
  const yuketangScrollRef = useRef<HTMLDivElement>(null);
  const previousMainViewRef = useRef<'landing' | 'store'>('landing');

  const [pageView, setPageView] = useState<PageView>(getInitialView);
  const [showStickyBar, setShowStickyBar] = useState(false);

  // Unified swipeable lightbox state (works for Hero, EduCoder gallery, Yuketang gallery, and Store preview)
  const [lightboxState, setLightboxState] = useState<{
    items: Array<{ title: string; sub?: string; src: string }>;
    index: number;
  } | null>(null);

  // Interactive iOS Fluid Gaussian Blur Color Splash state (pointer parallax + tap burst)
  const [splashPos, setSplashPos] = useState<{ x: number; y: number }>({ x: 50, y: 38 });
  const [splashBurst, setSplashBurst] = useState(0);
  const handleHeroPointerMove = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(10, Math.min(90, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(10, Math.min(90, ((e.clientY - rect.top) / rect.height) * 100));
    setSplashPos({ x, y });
  }, []);

  // Real-time GitHub Releases state (never serve stale localStorage)
  const [releaseLogs, setReleaseLogs] = useState<ReleaseLogItem[]>(FALLBACK_RELEASE_LOGS);
  const [isSyncingReleases, setIsSyncingReleases] = useState(false);


  // Real-time Crawled Product Plan Comparison state (100% live parsed from https://shop.jiclub.site/item/1)
  const [shopCompareData, setShopCompareData] = useState<ShopComparePlanData>(
    EMPTY_SHOP_COMPARE_DATA
  );
  const [openPlanFaqIdx, setOpenPlanFaqIdx] = useState<number | null>(0);

  // Cross-subdomain Shop SSO state (.jiclub.site shared USER_SESSION cookie)
  const [shopUser, setShopUser] = useState<ShopUser | null>(null);
  const [shopAuthLoading, setShopAuthLoading] = useState(true);
  const [copiedPromoUrl, setCopiedPromoUrl] = useState(false);

  const fetchShopSession = useCallback(async () => {
    setShopAuthLoading(true);
    try {
      const res = await fetch(SHOP_SESSION_API, {
        method: 'GET',
        credentials: 'include'
      });
      const json = await res.json();
      if (json?.code === 200 && json?.data?.logged_in && json?.data?.user) {
        setShopUser(json.data.user as ShopUser);
      } else {
        setShopUser(null);
      }
    } catch {
      setShopUser(null);
    } finally {
      setShopAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchShopSession();
    const onFocus = () => {
      void fetchShopSession();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [fetchShopSession]);

  const buildShopAuthUrl = (baseUrl: string) =>
    `${baseUrl}?goto=${encodeURIComponent(window.location.href)}`;

  const handleShopLogin = () => {
    window.location.href = buildShopAuthUrl(SHOP_LOGIN_URL);
  };

  // NOTE: 所有价格、日均价、折扣与分佣均由商店实时 SKU 动态计算，避免改价后出现硬编码偏差
  const planPricingMetrics = useMemo(() => {
    const parsePrice = (val?: string | null): number | null => {
      if (!val) return null;
      const parsed = Number.parseFloat(val);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    };

    const daySku = shopCompareData.skus.find(
      (s) => s.name.includes('天') || s.duration === '1d'
    );
    const monthSku = shopCompareData.skus.find(
      (s) => s.name.includes('月') || s.duration === '30d'
    );
    const quarterSku = shopCompareData.skus.find(
      (s) => s.name.includes('季') || s.duration === '90d'
    );

    const dayPriceNum = parsePrice(daySku?.rawPrice);
    const monthPriceNum = parsePrice(shopCompareData.proMonthlyRaw || monthSku?.rawPrice);
    const quarterPriceNum = parsePrice(quarterSku?.rawPrice);

    const dailyAvgPrice = monthPriceNum ? (monthPriceNum / 30).toFixed(2) : null;
    const equivalentDayCards =
      monthPriceNum && dayPriceNum ? Math.max(1, Math.round(monthPriceNum / dayPriceNum)) : null;
    const savePercent =
      monthPriceNum && dayPriceNum && dayPriceNum * 30 > monthPriceNum
        ? Math.round((1 - monthPriceNum / (dayPriceNum * 30)) * 100)
        : null;
    const monthCommission = monthPriceNum ? (monthPriceNum * 0.4).toFixed(2) : null;
    const quarterCommission = quarterPriceNum ? (quarterPriceNum * 0.4).toFixed(2) : null;

    return {
      daySku,
      monthSku,
      quarterSku,
      dayPriceNum,
      monthPriceNum,
      quarterPriceNum,
      dailyAvgPrice,
      equivalentDayCards,
      savePercent,
      monthCommission,
      quarterCommission
    };
  }, [shopCompareData.proMonthlyRaw, shopCompareData.skus]);

  const handleCopyShopShareUrl = () => {
    const targetUrl = shopUser?.share_url || shopUser?.promote_url || SHOP_PROMOTE_URL;
    navigator.clipboard?.writeText(targetUrl);
    setCopiedPromoUrl(true);
    window.setTimeout(() => setCopiedPromoUrl(false), 2000);
  };

  const syncShopPlanFromRemote = useCallback(async () => {
    const bust = Date.now();

    const fetchAndParseShopHtml = async (
      endpoint: string,
      timeoutMs = 6000
    ): Promise<ShopComparePlanData | null> => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(endpoint, {
          cache: 'no-store',
          signal: controller.signal
        });
        if (!res.ok) return null;
        const html = await res.text();
        if (html.includes('<table') && html.includes('工小湖') && html.includes('setVar("_var_item"')) {
          return parseLiveShopComparisonHtml(html);
        }
        return null;
      } catch {
        return null;
      } finally {
        window.clearTimeout(timer);
      }
    };

    // 1. Primary: Live server / Cloudflare Pages / EdgeOne Pages / Vite proxy (/api/shop-item)
    const liveProxyParsed = await fetchAndParseShopHtml(`/api/shop-item?_t=${bust}`, 7000);
    if (liveProxyParsed) {
      setShopCompareData(liveProxyParsed);
      return;
    }

    // 2. If deployed on pure static hosting without /api/shop-item, show live build-synced snapshot immediately while attempting live refresh
    const snapshotParsed = await fetchAndParseShopHtml(`/shop-item.html?_t=${bust}`, 4000);
    if (snapshotParsed) {
      setShopCompareData(snapshotParsed);
    }

    // 3. Background live fallback via direct origin or public CORS relays
    const fallbackEndpoints = [
      `${PRO_SHOP_URL}?_t=${bust}`,
      `https://api.allorigins.win/raw?url=${encodeURIComponent(PRO_SHOP_URL)}&_t=${bust}`,
      `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(PRO_SHOP_URL)}`
    ];

    for (const endpoint of fallbackEndpoints) {
      const parsed = await fetchAndParseShopHtml(endpoint, 5500);
      if (parsed) {
        setShopCompareData(parsed);
        break;
      }
    }
  }, []);

  useEffect(() => {
    void syncShopPlanFromRemote();
  }, [syncShopPlanFromRemote]);

  const syncReleasesFromGitHub = useCallback(async () => {
    setIsSyncingReleases(true);
    try {
      try {
        localStorage.removeItem(RELEASES_CACHE_KEY);
      } catch {
        // ignore
      }

      let parsedLogs: ReleaseLogItem[] = [];
      const bust = Date.now();

      // 1. Direct real-time fetch from GitHub Releases API with cache-busting & cache: no-store
      try {
        const res = await fetch(`${GITHUB_RELEASES_API}?per_page=30&_t=${bust}`, {
          cache: 'no-store',
          headers: {
            Accept: 'application/vnd.github+json'
          }
        });
        if (res.ok) {
          const rawList = await res.json();
          parsedLogs = normalizeReleaseList(rawList);
        }
      } catch {
        // Fallback to server-side proxy if client cannot reach api.github.com directly
      }

      // 2. Fallback to server-side / edge proxy endpoint (/api/releases)
      if (parsedLogs.length === 0) {
        try {
          const proxyRes = await fetch(`/api/releases?refresh=1&_t=${bust}`, {
            cache: 'no-store'
          });
          const contentType = proxyRes.headers.get('content-type') || '';
          if (proxyRes.ok && contentType.includes('application/json')) {
            const proxyData = await proxyRes.json();
            parsedLogs = normalizeReleaseList(proxyData?.releases);
          }
        } catch {
          // ignore
        }
      }

      // 3. Fallback to /content.json if both direct GitHub API and /api/releases are unreachable on mobile carrier
      if (parsedLogs.length === 0) {
        try {
          const contentRes = await fetch(`/content.json?_t=${bust}`, {
            cache: 'no-store'
          });
          const contentType = contentRes.headers.get('content-type') || '';
          if (contentRes.ok && contentType.includes('application/json')) {
            const contentData = await contentRes.json();
            parsedLogs = normalizeReleaseList(contentData?.changelog?.releases);
          }
        } catch {
          // ignore
        }
      }

      if (parsedLogs.length > 0) {
        setReleaseLogs(parsedLogs);
      }
    } catch {
      // keep current state on network error
    } finally {
      setIsSyncingReleases(false);
    }
  }, []);

  useEffect(() => {
    syncReleasesFromGitHub();
  }, [syncReleasesFromGitHub]);

  const safeReleaseLogs =
    Array.isArray(releaseLogs) && releaseLogs.length > 0
      ? releaseLogs
      : FALLBACK_RELEASE_LOGS;
  const latestRelease = safeReleaseLogs[0] || FALLBACK_RELEASE_LOGS[0];
  const latestVersion = String(latestRelease?.version || 'v3.1.0');
  const latestVersionNum = latestVersion.replace(/^v/i, '');
  const whatsNewCards = extractWhatsNewCards(latestRelease);
  const latestAssets = Array.isArray(latestRelease?.assets)
    ? latestRelease.assets
    : [];
  const latestApkAsset = latestAssets.find((a) =>
    String(a?.name || '').toLowerCase().endsWith('.apk')
  );

  // Generic horizontal drag-to-scroll state for any carousel container
  const activeDragElRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftStart, setScrollLeftStart] = useState(0);
  const [dragDistance, setDragDistance] = useState(0);

  // Modals & Mobile Menu
  const [getSheetOpen, setGetSheetOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  // Sync clean URL path on mount and support browser back/forward navigation across /plans, /store, /releases, /terms, /privacy
  useEffect(() => {
    try {
      const initial = getInitialView();
      const expectedPath = getPathForView(initial);
      if (window.location.pathname !== expectedPath) {
        window.history.replaceState({ pageView: initial }, '', expectedPath);
      }
    } catch {
      // ignore
    }

    const onPopState = (e: PopStateEvent) => {
      const stateView = e.state?.pageView as PageView | undefined;
      if (
        stateView === 'landing' ||
        stateView === 'store' ||
        stateView === 'plans' ||
        stateView === 'releases' ||
        stateView === 'terms' ||
        stateView === 'privacy'
      ) {
        setPageView(stateView);
      } else {
        setPageView(getInitialView());
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const openStorePage = () => {
    previousMainViewRef.current = 'store';
    setPageView('store');
    try {
      window.history.pushState({ pageView: 'store' }, '', '/store');
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPlansPage = () => {
    if (pageView === 'landing' || pageView === 'store') {
      previousMainViewRef.current = pageView;
    }
    setPageView('plans');
    try {
      window.history.pushState({ pageView: 'plans' }, '', '/plans');
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void syncShopPlanFromRemote();
    void fetchShopSession();
  };

  const openLandingPage = () => {
    previousMainViewRef.current = 'landing';
    setPageView('landing');
    try {
      window.history.pushState({ pageView: 'landing' }, '', '/');
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openReleasesPage = () => {
    if (pageView === 'landing' || pageView === 'store') {
      previousMainViewRef.current = pageView;
    }
    setPageView('releases');
    try {
      window.history.pushState({ pageView: 'releases' }, '', '/releases');
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    syncReleasesFromGitHub();
  };

  const openPolicyPage = (tab: 'terms' | 'privacy') => {
    if (pageView === 'landing' || pageView === 'store') {
      previousMainViewRef.current = pageView;
    }
    setPageView(tab);
    try {
      window.history.pushState({ pageView: tab }, '', getPathForView(tab));
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeSubPage = () => {
    const target = previousMainViewRef.current || 'landing';
    setPageView(target);
    try {
      window.history.pushState({ pageView: target }, '', getPathForView(target));
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onScroll = () => {
      setShowStickyBar(window.scrollY > 220);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGetSheetOpen(false);
        setLightboxState(null);
      } else if (lightboxState !== null) {
        const len = lightboxState.items.length;
        if (e.key === 'ArrowLeft') {
          setLightboxState((prev) =>
            prev ? { ...prev, index: (prev.index - 1 + len) % len } : null
          );
        } else if (e.key === 'ArrowRight') {
          setLightboxState((prev) =>
            prev ? { ...prev, index: (prev.index + 1) % len } : null
          );
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxState]);

  // 60fps Mouse-Hover Left/Right Proportional Auto-Scroll Engine (Desktop Fine-Pointer Only)
  const hoverAutoScrollElRef = useRef<HTMLDivElement | null>(null);
  const hoverAutoScrollSpeedRef = useRef<number>(0);
  const hoverRafRef = useRef<number | null>(null);
  const lastTouchTimestampRef = useRef<number>(0);

  // Mobile Touch Directional Axis Lock (prevents vertical page scrolling from moving horizontal carousels)
  const touchAxisLockRef = useRef<{
    el: HTMLDivElement | null;
    startX: number;
    startY: number;
    startScrollLeft: number;
    lockedAxis: 'x' | 'y' | null;
  }>({
    el: null,
    startX: 0,
    startY: 0,
    startScrollLeft: 0,
    lockedAxis: null
  });

  const stopHoverAutoScroll = useCallback(() => {
    hoverAutoScrollSpeedRef.current = 0;
    hoverAutoScrollElRef.current = null;
    if (hoverRafRef.current !== null) {
      cancelAnimationFrame(hoverRafRef.current);
      hoverRafRef.current = null;
    }
  }, []);

  const ensureHoverAutoScrollLoop = useCallback(() => {
    if (hoverRafRef.current !== null) return;
    const tick = () => {
      const el = hoverAutoScrollElRef.current;
      const speed = hoverAutoScrollSpeedRef.current;
      if (el && Math.abs(speed) > 0.08 && !activeDragElRef.current) {
        el.scrollLeft += speed;
        hoverRafRef.current = requestAnimationFrame(tick);
      } else {
        hoverRafRef.current = null;
      }
    };
    hoverRafRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) {
        cancelAnimationFrame(hoverRafRef.current);
      }
    };
  }, []);

  const isFineDesktopPointer = () => {
    if (Date.now() - lastTouchTimestampRef.current < 1800) return false;
    if (typeof window === 'undefined') return false;
    if (window.innerWidth < 768) return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  };

  const handleCarouselTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchTimestampRef.current = Date.now();
    stopHoverAutoScroll();
    const t = e.touches[0];
    if (!t) return;
    const el = e.currentTarget;
    touchAxisLockRef.current = {
      el,
      startX: t.clientX,
      startY: t.clientY,
      startScrollLeft: el.scrollLeft,
      lockedAxis: null
    };
  };

  const handleCarouselTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchTimestampRef.current = Date.now();
    const state = touchAxisLockRef.current;
    const t = e.touches[0];
    if (!t || state.el !== e.currentTarget) return;

    const dx = Math.abs(t.clientX - state.startX);
    const dy = Math.abs(t.clientY - state.startY);

    if (state.lockedAxis === null && (dx > 4 || dy > 4)) {
      // Lock to vertical ('y') unless horizontal movement is clearly dominant (dx > dy * 1.25)
      state.lockedAxis = dx > dy * 1.25 ? 'x' : 'y';
    }

    if (state.lockedAxis === 'y') {
      // Keep horizontal scroll completely frozen while user scrolls the page vertically
      e.currentTarget.scrollLeft = state.startScrollLeft;
    }
  };

  const handleCarouselTouchEnd = () => {
    lastTouchTimestampRef.current = Date.now();
    touchAxisLockRef.current.el = null;
    touchAxisLockRef.current.lockedAxis = null;
  };

  const handleCarouselMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !isFineDesktopPointer()) return;
    stopHoverAutoScroll();
    const el = e.currentTarget;
    activeDragElRef.current = el;
    setIsDragging(true);
    setDragDistance(0);
    setStartX(e.pageX - el.offsetLeft);
    setScrollLeftStart(el.scrollLeft);
  };

  const handleCarouselMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isFineDesktopPointer()) {
      stopHoverAutoScroll();
      return;
    }
    const el = e.currentTarget;
    if (isDragging && activeDragElRef.current === el) {
      e.preventDefault();
      const x = e.pageX - el.offsetLeft;
      const walk = (x - startX) * 1.25;
      setDragDistance(Math.abs(walk));
      el.scrollLeft = scrollLeftStart - walk;
      return;
    }

    // Automatic proportional left/right glide based on horizontal mouse position (Desktop Only)
    if (el.scrollWidth <= el.clientWidth) {
      stopHoverAutoScroll();
      return;
    }
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));

    // Left 38% zone -> glide left; Right 38% zone -> glide right; Center 24% -> rest
    let speed = 0;
    if (ratio < 0.38) {
      const intensity = (0.38 - ratio) / 0.38;
      speed = -Math.pow(intensity, 1.15) * 9.5;
    } else if (ratio > 0.62) {
      const intensity = (ratio - 0.62) / 0.38;
      speed = Math.pow(intensity, 1.15) * 9.5;
    }

    hoverAutoScrollElRef.current = el;
    hoverAutoScrollSpeedRef.current = speed;
    if (Math.abs(speed) > 0.08) {
      ensureHoverAutoScrollLoop();
    }
  };

  const handleCarouselMouseUpOrLeave = () => {
    stopHoverAutoScroll();
    if (isDragging) {
      setIsDragging(false);
      activeDragElRef.current = null;
    }
  };

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleTopBack = () => {
    if (pageView === 'store') {
      openLandingPage();
      return;
    }
    if (pageView !== 'landing') {
      closeSubPage();
      return;
    }
    if (window.history.length > 1) {
      window.history.back();
    } else if (document.referrer) {
      window.location.href = document.referrer;
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const activeLightbox =
    lightboxState && lightboxState.items[lightboxState.index]
      ? lightboxState.items[lightboxState.index]
      : null;

  return (
    <div className="min-h-screen w-full bg-white text-[#1C1C1E] antialiased selection:bg-[#007AFF] selection:text-white">
      {/* ==================== PAGE VIEW 2: TERMS & PRIVACY POLICY (iOS Markdown Style matching Image 2) ==================== */}
      {pageView === 'terms' || pageView === 'privacy' ? (
        <div className="min-h-screen w-full bg-white pb-16">
          {/* iOS Frosted Translucent Navigation Bar */}
          <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xl border-b border-black/[0.06]">
            <div className="max-w-[860px] mx-auto px-3.5 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={closeSubPage}
                className="text-[#007AFF] hover:opacity-80 text-[15px] font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <ChevronLeft className="w-5 h-5 -ml-1.5 shrink-0" />
                <span>工小湖</span>
              </button>

              {/* iOS Native Segmented Control */}
              <div className="inline-flex p-[3px] rounded-[10px] bg-[#767680]/[0.12] select-none shrink-0">
                <button
                  type="button"
                  onClick={() => openPolicyPage('terms')}
                  className={`px-3.5 sm:px-4 py-1.5 rounded-[7px] text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap ${pageView === 'terms'
                      ? 'bg-white text-[#1C1C1E] shadow-xs'
                      : 'text-[#636366] hover:text-[#1C1C1E]'
                    }`}
                >
                  服务条款
                </button>
                <button
                  type="button"
                  onClick={() => openPolicyPage('privacy')}
                  className={`px-3.5 sm:px-4 py-1.5 rounded-[7px] text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap ${pageView === 'privacy'
                      ? 'bg-white text-[#1C1C1E] shadow-xs'
                      : 'text-[#636366] hover:text-[#1C1C1E]'
                    }`}
                >
                  隐私权政策
                </button>
              </div>
            </div>
          </header>

          <main className="w-full">
            <div id="write">
              {/* ==================== 1. 工小湖服务条款 (#terms-section) ==================== */}
              <section
                id="terms-section"
                className={`policy-section ${pageView === 'terms' ? 'active' : ''}`}
              >
                <h1>工小湖服务条款</h1>

                <ul>
                  <li>
                    <strong>最新修订日期</strong>：2026年11月26日（适用版本：v3.1.0 及后续版本）
                  </li>
                  <li>
                    <strong>首次生效日期</strong>：2026年10月15日
                  </li>
                  <li>
                    <strong>服务提供主体</strong>：工小湖技术研发团队
                  </li>
                  <li>
                    <strong>适用终端范围</strong>：工小湖微信小程序、Android 客户端、iOS 客户端及相关官方Web服务页面
                  </li>
                </ul>

                <blockquote>
                  <p>
                    <strong>这些条款所涵盖的内容</strong>
                  </p>
                  <p>
                    我们深知，您可能会想略过本《服务条款》，但明确这些条款有助于界定您在使用工小湖各项服务时，<strong>您可以向我们提出的预期</strong>，以及<strong>我们对您的合规要求</strong>。本服务条款旨在反映工小湖的技术运作方式、约束我们关系的法律法规，以及我们始终秉持的核心信条：<strong>以端侧技术赋能高校课业效率，同时坚守数据隐私主权与学术诚信红线。</strong>
                  </p>
                  <p>
                    除本条款外，我们还发布了{' '}
                    <button
                      type="button"
                      onClick={() => openPolicyPage('privacy')}
                      className="text-[#007AFF] font-semibold hover:underline cursor-pointer"
                    >
                      《工小湖隐私权政策》
                    </button>
                    。我们建议您仔细阅读该政策，以便全面了解您如何更新、管理、导出和彻底删除自己的信息。
                  </p>
                </blockquote>

                <h2>01. 您与工小湖的法律关系</h2>
                <h3>1.1 协议的确认与效力建立</h3>
                <p>
                  当您在移动终端启动工小湖、完成首次授权确认、录入第三方教学平台凭据或实际调用本软件任一功能模块时，即表明您已审慎阅读、充分理解并同意受本条款全部约定的法律约束。如果您不同意本条款的任何内容，请勿使用或立即停止访问工小湖各项服务。
                </p>
                <h3>1.2 端侧无状态解析与官方直连技术定位</h3>
                <p>
                  工小湖由高校技术开发者面向高等教育师生研制，其底层工程体系严格遵循“<strong>端侧本地沙盒解析与端到端官方直连（Client-Side Sandbox &amp; End-to-End Direct Connection）</strong>”架构准则。我们不建设、不运营任何用于归集或持久化存储师生教务学籍档案、登录明文口令与成绩单的中心化数据库。工小湖在技术本质上属于运行于您个人移动设备安全沙盒内的智能排版与课业协同客户端。
                </p>
                <h3>1.3 使用资格与非商业学术用途限制</h3>
                <p>
                  您向我们声明并保证：您系具备完全民事行为能力的高等院校在读本科生、研究生、教职员工，或已取得法定监护人明确书面同意的适格用户。您仅被授权出于个人合法的课表管理、课堂互动协同、课后复习回顾及编程实训思路学习等<strong>非商业性个人学业目的</strong>使用本服务。
                </p>

                <h2>02. 您对工小湖的期望：服务范围与交付架构</h2>
                <p>
                  工小湖提供旨在提升高校日常学习与实训效率的综合协同服务，具体涵盖以下核心技术模块：
                </p>
                <ul>
                  <li>
                    <strong>智慧教务日程与学业数据本地排版</strong>：协助您在手持终端对校方教务系统返回的课程表、考试排期、空闲自习室状态及学期学分绩点（GPA）进行现代化、高可读性的离线排版渲染，并支持按需写入本地系统日历提醒。
                  </li>
                  <li>
                    <strong>雨课堂随堂教学协同、课件导出与刷题回顾</strong>：支持直连通用雨课堂、长江雨课堂等官方节点，提供免大屏扫码秒速进班、百页级随堂课件流毫秒级预览、随堂习题独立弹窗作答、超时补交与草稿防丢保护；同时提供<strong>课堂课件一键导出保存</strong>以及<strong>历史参考题目重温与错题重练</strong>能力，便于课后系统化巩固知识。
                  </li>
                  <li>
                    <strong>头歌（EduCoder）实践教学系统协同</strong>：支持关联头歌实践教学平台账户（兼容<strong>手机号码 + 短信验证码快捷登录</strong>），提供实训课程列表同步、实验关卡任务查阅、多语言代码彩色语法高亮渲染、纯 <code>.txt</code> 桌面环境操作关卡自动识别引导，以及基于服务端实时状态的通关进度核验。
                  </li>
                  <li>
                    <strong>智能随堂参考与实训思路辅助（v3.1.0 专项服务）</strong>：提供<strong>雨课堂随堂参考</strong>（支持深度推理 / 快速响应双模式，配以全屏流光与课件柔和流光交互反馈）、<strong>头歌实训关卡思路参考</strong>（自动审题、语法高亮呈现、并发填入提交评测、评测未通过时附带最新编译报错继续迭代参考、客观题逐题解析）、<strong>课堂与班级作业长按一键自动循环模式</strong>（可随时手动中止）以及<strong>无字数限制的底部答疑输入框</strong>。
                  </li>
                </ul>

                <h2>03. 智能参考与生成式人工智能服务的特别合规约定</h2>
                <p>
                  为确保智能参考技术始终在合法、合规、合乎学术道德的轨道上运行，当您启用“雨课堂随堂参考”、“头歌实训参考”、“一键自动模式”或“底部答疑”功能时，您必须理解并无条件恪守以下四项法定与学术准则：
                </p>

                <div className="table-wrap">
                  <table className="prohibit-table">
                    <thead>
                      <tr>
                        <th style={{ width: '25%' }}>合规维度</th>
                        <th>法律与学术诚信强制性规范</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <strong>一、学习参考定性</strong>
                        </td>
                        <td>
                          智能参考模块输出的解题思路、客观题解析与代码建议<strong>仅供日常课后复习、算法逻辑启发与自主学习参考</strong>，在任何情形下均不代表授课教师或教学平台的官方标准答案，亦不可替代您本人的独立学术思考。
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <strong>二、学术诚信红线</strong>
                        </td>
                        <td>
                          您必须严格遵守《中华人民共和国教育法》《国家教育考试违规处理办法》及所在高校的学籍与考场纪律规定。<strong>严禁在任何闭卷考试、期中/期末正式学业考核、国家或省级等级考试、学科竞赛或任课教师明令禁止使用外部辅助工具的严肃测评场景中启用自动参考或一键自动通关功能。</strong>因违规在考核场景调用相关功能引发的成绩作废、学术不端处分或法律责任，由您本人独立承担。
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <strong>三、算法或然性免责</strong>
                        </td>
                        <td>
                          生成式推理算法受限于上下文复杂度与模型固有限制，输出内容可能存在逻辑偏差、编译报错或无法通过全部测试用例的情形。工小湖不对参考结果的绝对准确性、完整性或满分通关率作出任何明示或默示的担保，您应当自行核验、调试并理解所提交的每一行代码。
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <strong>四、生成式内容合规</strong>
                        </td>
                        <td>
                          本服务严格遵循《生成式人工智能服务管理暂行办法》《中华人民共和国网络安全法》等法规。严禁利用底部答疑输入框输入、诱导生成或传播任何违反宪法法律、危害国家安全、宣扬恐怖主义、色情低俗、虚假有害或侵害他人合法权益的内容。
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <h2>04. 工小湖对您的期望：用户行为准则与禁止性清单</h2>
                <p>
                  我们需要共同维护健康的校园数字化生态。在使用工小湖期间，您承诺绝不实施或协助他人实施以下禁止性行为：
                </p>
                <ul>
                  <li>
                    <strong>禁止危害校园网与教学平台基础设施安全</strong>：不得利用本软件发起恶意高频并发请求、自动化压力测试、拒绝服务攻击（DoS/DDoS）、越权接口探测或任何干扰校方教务网关、雨课堂及头歌官方服务器正常运转的行为。
                  </li>
                  <li>
                    <strong>禁止侵犯教学课件知识产权与非法传播</strong>：通过“课件导出”功能下载至本地的课堂 PPT 讲义、习题集与实训题目，其著作权完整归属于原授课教师及对应版权方。相关导出文件<strong>仅限您个人私下学习使用</strong>，严禁未经权利人书面许可将其上传至公共互联网、文库网站、社交媒体或用于任何商业流通。
                  </li>
                  <li>
                    <strong>禁止商业代刷、非法转售与黑灰产牟利</strong>：严禁利用工小湖提供的应用能力、会员配额、体验次数或一键自动模式从事有偿代考、有偿代做实训作业、账号租赁、外挂倒卖或任何形式的商业牟利活动。
                  </li>
                  <li>
                    <strong>禁止逆向工程与恶意篡改分发</strong>：不得对工小湖客户端安装包（<code>.apk</code> / <code>.ipa</code>）或小程序包进行反编译、脱壳、逆向还原算法逻辑、绕过安全校验，或在植入广告代码、木马后门后进行二次打包分发。
                  </li>
                </ul>

                <h2>05. 账号凭证安全、本地沙盒与多账号状态隔离</h2>
                <p>
                  5.1 <strong>凭据加密直传机制</strong>：您授权输入的教务学号口令或头歌手机号短信验证码，仅在触发身份认证的瞬间通过 TLS/HTTPS 加密通道直传至对应官方认证中心。工小湖绝不在任何自有或第三方服务器中截留、记录或存储您的明文密码。
                </p>
                <p>
                  5.2 <strong>多账号实时状态核验</strong>：针对头歌与雨课堂多账号切换场景，工小湖 v3.1.0 已建立严格的本地沙盒隔离与服务端实时状态校验机制，所有实训关卡通过状态均以官方服务端实时返回结果为准，消除本地缓存跨账号误报风险。
                </p>
                <p>
                  5.3 <strong>后台悬浮状态岛与随时中止权</strong>：当您在智能参考分析进行中关闭弹窗或开启长按自动模式时，客户端将在界面保留高可见度的“悬浮状态岛”实时展示运行进度，您拥有在任意时刻一键中止自动参考循环的完全控制权。
                </p>

                <h2>06. 知识产权归属与官方数据最高权威性</h2>
                <p>
                  6.1 <strong>工小湖软件知识产权</strong>：工小湖所包含的客户端软件架构、界面视觉体系（UI/UX）、全屏与课件柔和流光交互动效、排版解析引擎及商标标识，其全部知识产权均归工小湖技术团队所有，受《中华人民共和国著作权法》及国际版权公约保护。
                </p>
                <p>
                  6.2 <strong>官方教学数据的最终权威性</strong>：工小湖仅作为课业数据的端侧呈现与辅助工具。您的正式课表排期、考勤签到状态、平时作业得分、头歌实训关卡有效成绩及期末总评绩点，<strong>均必须且无条件以学校教务处、雨课堂及头歌官方系统后台最终确认的权威记录为准</strong>。
                </p>

                <h2>07. 免责声明、责任限制与非官方独立性</h2>
                <p>
                  7.1 <strong>按“现状”与“现有”基础提供服务</strong>：在适用法律允许的最大范围内，工小湖按“现状”（AS IS）和“现有”（AS AVAILABLE）状态提供服务。对于因校园网网关升级、教学平台接口协议变更、运营商移动网络拥塞、腾讯防水墙人机验证策略调整或不可抗力导致的签到延迟、提交超时或参考中断，工小湖团队在提供合理的技术修复与本地草稿保护之外，不承担任何间接、附带或惩罚性的损害赔偿责任。
                </p>
                <p>
                  7.2 <strong>独立第三方工具声明</strong>：工小湖系独立研发的第三方高校学习效率辅助工具，与各高等院校教务行政部门、学堂在线（雨课堂）及头歌（EduCoder）不存在任何官方隶属、委托开发或商业合伙关系。
                </p>

                <h2>08. 关于这些条款的修订与适用法律</h2>
                <p>
                  我们可能会因应法律法规出台、监管政策要求或产品功能演进（如新增教学平台支持与算法升级）而适时更新本服务条款。条款发生实质性变更时，我们会在应用内显著位置或版本发布日志中提前公示。本条款的订立、执行、解释及争议解决均适用中华人民共和国大陆地区法律。
                </p>

                <div className="sign-block">
                  <p className="sign-team">工小湖技术研发团队</p>
                  <p>二〇二六年十一月二十六日 修订并颁布施行</p>
                </div>
              </section>

              {/* ==================== 2. 工小湖隐私权政策 (#privacy-section) ==================== */}
              <section
                id="privacy-section"
                className={`policy-section ${pageView === 'privacy' ? 'active' : ''}`}
              >
                <h1>工小湖隐私权政策</h1>

                <ul>
                  <li>
                    <strong>最新修订日期</strong>：2026年11月26日（适用版本：v3.1.0 及后续版本）
                  </li>
                  <li>
                    <strong>首次生效日期</strong>：2026年10月15日
                  </li>
                  <li>
                    <strong>安全架构基准</strong>：端侧沙盒闭环 · TLS 1.3 官方直连 · 题目实时脱敏（Real-Time PII Redaction）
                  </li>
                  <li>
                    <strong>法规遵循基准</strong>：《中华人民共和国个人信息保护法》《中华人民共和国数据安全法》《中华人民共和国网络安全法》
                  </li>
                </ul>

                <blockquote>
                  <p>
                    <strong>我们知悉，您在使用工小湖服务时，即代表您对我们寄予了信任。</strong>
                  </p>
                  <p>
                    我们深感责任重大，并始终致力于保护您的个人信息安全，且让您能够全方位掌控自己的数据主权。
                  </p>
                  <p>
                    本《隐私权政策》旨在协助您清晰了解：工小湖在提供教务课表排版、雨课堂随堂协同、头歌（EduCoder）实训参考及课件导出回顾服务时<strong>处理哪些必要数据</strong>、<strong>为什么遵循端侧处理与实时脱敏架构</strong>，以及<strong>您如何导出、管理或彻底物理抹除自己的所有本地信息</strong>。
                  </p>
                </blockquote>

                <h2>01. 我们处理的信息类型与最小必要边界</h2>
                <p>
                  我们严格恪守《个人信息保护法》确立的“<strong>最小必要原则（Principle of Data Minimization）</strong>”，仅在为您交付特定课业辅助功能所必需的最小范围内处理数据：
                </p>

                <h3>1.1 教务身份凭据与学籍课表数据（纯端侧本地闭环处理）</h3>
                <ul>
                  <li>
                    <strong>所涉信息范围</strong>：您主动录入的教务系统学号、登录口令，以及教务网关返回的学期课表、授课教师、上课教室、考试日程安排、课程成绩与学分绩点（GPA）。
                  </li>
                  <li>
                    <strong>技术处理机理</strong>：您的学号与口令仅在您点击登录的瞬间，于移动设备本地运行内存中完成加密组装，并<strong>点对点直连校方官方教务认证网关</strong>完成握手；排版后的课表与成绩结构体仅以 AES 本地加密形式存放于您手机操作系统的应用私有沙盒（Local Storage）内，用于支持无网或弱网环境下的秒速查阅。<strong>工小湖不设任何中心化云端数据库收集、转存或窥探您的教务密码与成绩档案。</strong>
                  </li>
                </ul>

                <h3>1.2 雨课堂随堂教学协同、课件导出与刷题回顾数据</h3>
                <ul>
                  <li>
                    <strong>所涉信息范围</strong>：雨课堂会话认证令牌（Token / Cookie）、实时课堂 PPT 课件流索引、随堂习题作答指令（单选/多选/投票/填空/主观题图片）、签到考勤校验参数、导出的课件文档以及本地错题回顾记录。
                  </li>
                  <li>
                    <strong>技术处理机理</strong>：客户端支持通过手机短信验证码免密登录（配合腾讯防水墙官方人机校验）或官方通道与雨课堂服务器建立直连会话；临时考勤校验包与实时作答缓冲在课堂结束或退出后即刻从易失性内存中释放；您主动触发的“<strong>课堂课件一键导出</strong>”文件与“<strong>历史参考题目重温 / 错题重练</strong>”数据仅保存在您个人终端的本地存储空间内，完全由您自主支配。
                  </li>
                </ul>

                <h3>1.3 头歌（EduCoder）实训认证与实时关卡同步数据（v3.1.0 新增）</h3>
                <ul>
                  <li>
                    <strong>所涉信息范围</strong>：您在关联头歌账户时输入的手机号码、一次性短信验证码（SMS OTP）、头歌会话凭据、实训班级作业列表、代码编辑内容及关卡评测结果。
                  </li>
                  <li>
                    <strong>技术处理机理</strong>：手机短信验证码仅用于向头歌官方认证中心发起一次性令牌交换，<strong>工小湖客户端绝不截留、持久化保存或上传您的短信验证码内容</strong>；在多账号切换场景下，客户端会自动清理并隔离旧账号的本地缓存，强制以头歌服务端实时通关状态为准，严防跨账号个人数据混淆。
                  </li>
                </ul>

                <h3>1.4 智能随堂参考与实训思路参考的隐私脱敏机制（v3.1.0 核心安全架构）</h3>
                <ul>
                  <li>
                    <strong>所涉信息范围</strong>：当您主动触发“雨课堂随堂参考（深度/快速模式）”、“头歌实训关卡思路参考”、“长按一键自动模式”或“底部答疑输入框”时所提交的题目题干文本、客观题选项、实训代码模板及编译器报错输出日志。
                  </li>
                  <li>
                    <strong>个人身份信息实时剥离（Real-Time PII Redaction）</strong>：在将题目或代码上下文提交至智能推理引擎进行分析前，客户端会在端侧强制执行<strong>个人可识别信息剥离程序</strong>——<strong>系统仅提取纯学术性的题目文本、代码语法结构与编译错误堆栈，绝不附带、绝不上传您的真实姓名、学号、手机号码、所在院系班级、教务口令或设备硬件标识符</strong>。生成的解题思路与代码参考仅实时回传至您的终端渲染呈现，绝不用于构建针对您个人的学业能力画像或训练商业营销模型。
                  </li>
                </ul>

                <h2>02. 设备系统权限调用透明化清单</h2>
                <p>
                  工小湖坚持“<strong>按需即时申请、拒绝不影响主干功能</strong>”的权限调用准则，绝不在后台静默索取任何与当前操作无关的系统权限：
                </p>

                <div className="table-wrap">
                  <table className="prohibit-table">
                    <thead>
                      <tr>
                        <th style={{ width: '25%' }}>系统权限名称</th>
                        <th style={{ width: '36%' }}>触发调用场景（仅主动操作触发）</th>
                        <th>隐私保护边界承诺</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <strong>本地存储 / 文件导出</strong>
                        </td>
                        <td>
                          当您主动点击“课堂课件一键导出保存”或选择上传主观题解题草稿图片时调用。
                        </td>
                        <td>
                          仅读写您明确指定的导出文档或选定的单张草稿图，<strong>绝不后台遍历、扫描或上传您的私人相册与文件目录</strong>。
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <strong>系统日历（Calendar）</strong>
                        </td>
                        <td>
                          当您主动点击“将课表导出至手机日历”以创建上课提醒时申请写入权限。
                        </td>
                        <td>
                          仅向日历写入课程时间与教室提醒，<strong>绝不读取或上传您日历中已有的私人日程安排</strong>。
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <strong>系统剪贴板（Clipboard）</strong>
                        </td>
                        <td>
                          当您主动点击复制参考代码、分享链接或课件导出地址时执行写入操作。
                        </td>
                        <td>
                          仅在您点击复制按钮的瞬间执行单向写入，<strong>绝不在应用启动或后台运行时静默读取您剪贴板中的隐私内容</strong>。
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <h2>03. 为什么工小湖坚持“四项绝对禁止”安全基线</h2>
                <p>
                  为切实贯彻《中华人民共和国个人信息保护法》与《数据安全法》，我们从工程架构源头上确立了面向全体师生无条件履行的<strong>四项绝对禁止合规承诺</strong>：
                </p>

                <div className="table-wrap">
                  <table className="prohibit-table">
                    <thead>
                      <tr>
                        <th style={{ width: '30%' }}>安全基线红线</th>
                        <th>工小湖工程技术与法务强制承诺</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <strong>一、严禁截留或存储明文密码</strong>
                        </td>
                        <td>
                          决不通过任何中间代理服务器劫持、解密、记录或存储师生在高校教务系统、雨课堂及头歌平台的登录口令与短信验证码。
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <strong>二、严禁学业数据商业画像</strong>
                        </td>
                        <td>
                          决不采集或利用师生的考试成绩分布、绩点排名、出勤记录或错题本数据进行商业用户画像、精准广告推送或向任何第三方机构售卖、交换。
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <strong>三、严禁越权调用敏感硬件</strong>
                        </td>
                        <td>
                          决不索取与课业排版及学习参考无关的敏感权限，<strong>永久禁止调用麦克风后台录音、读取通讯录好友、后台静默拍照或高频采集精准地理位置轨迹</strong>。
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <strong>四、严禁设备指纹跨域追踪</strong>
                        </td>
                        <td>
                          决不采集移动终端的国际移动设备识别码（IMEI）、匿名设备标识符（OAID）、网卡物理地址（MAC）或传感器固化特征进行跨应用行为追踪。
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <h2>04. 数据生命周期管控与端侧加密存储机制</h2>
                <p>
                  4.1 <strong>端侧物理存储边界</strong>：您的离线课表缓存、错题重练题库、刷题回顾记录及加密会话令牌，物理上仅驻留于您个人移动设备操作系统的应用隔离沙盒内，受 iOS / Android 系统级沙箱机制与微信底层安全容器保护。
                </p>
                <p>
                  4.2 <strong>瞬时会话即用即焚</strong>：雨课堂随堂临时考勤参数、一次性短信验证码及智能参考推理过程中的临时上下文流，其生命周期严格限定于单次课堂或单次参考任务周期内；任务完成或退出课堂后即刻从运行内存（RAM）中彻底销毁。
                </p>

                <h2>05. 您的隐私控制权：查阅、解绑与彻底物理抹除（被遗忘权）</h2>
                <p>
                  依据《个人信息保护法》第四十四条至第四十七条之规定，您对自己在工小湖内产生与缓存的一切数据享有完全的知情权、决定权与删除权：
                </p>
                <ul>
                  <li>
                    <strong>随时撤回授权与多账号独立解绑</strong>：您可随时在客户端“账号管理 / 切换账号”界面中一键解绑或退出当前关联的教务系统、雨课堂或头歌（EduCoder）账户。解绑指令触发后，客户端将立即销毁对应的本地会话 Token 并切断长连接。
                  </li>
                  <li>
                    <strong>历史参考与错题记录自主清理</strong>：您可随时在“刷题回顾 / 错题重练”模块中单条删除或批量清空历史题目参考记录。
                  </li>
                  <li>
                    <strong>全量本地数据物理级冷抹除（一键恢复出厂初始态）</strong>：您可随时进入工小湖“高级设置”，点击执行“<strong>清空全部本地数据</strong>”指令。系统将立即调用底层存储擦除接口，整块覆写并物理清空本地沙盒内的全部离线课表、绩点缓存、历史刷题回顾及全部登录凭据，使客户端即刻恢复至首次安装时的零数据纯净状态。
                  </li>
                </ul>

                <h2>06. 未成年人个人信息专项保护</h2>
                <p>
                  工小湖主要面向高等院校在读大学生、研究生及教职工提供服务。若您是未满 18 周岁的高校少年班或大一新生，请务必在父母或其他法定监护人的陪同与指导下完整阅读本《隐私权政策》，并在取得监护人明示同意后方可使用本应用。我们严格遵循国家关于未成年人网络保护的各项法规，对未成年人信息予以最高等级的审慎保护。
                </p>

                <h2>07. 本政策的修订通知与合规联络方式</h2>
                <p>
                  7.1 <strong>政策变更与重大通知</strong>：我们可能会适时对本《隐私权政策》进行修订。未经您明示同意，我们绝不会削减您依据本政策所享有的各项隐私权利。对于任何重大实质性变更，我们会在应用内弹窗或版本更新日志中向您提供显著提示。
                </p>
                <p>
                  7.2 <strong>数据安全质询与反馈通道</strong>：如您对本《隐私权政策》、智能参考数据脱敏机制或个人数据本地控制权存在任何疑问、意见、合规质询或申诉请求，欢迎随时通过工小湖应用内“关于我们 - 反馈与客服”通道或官方开源代码仓库与我们的安全合规团队取得联系，我们将在收到请求后的 15 个工作日内予以核实并答复。
                </p>

                <div className="sign-block">
                  <p className="sign-team">工小湖技术研发团队 · 安全与隐私合规委员会</p>
                  <p>二〇二六年十一月二十六日 修订并颁布施行</p>
                </div>
              </section>
            </div>
          </main>
        </div>
      ) : pageView === 'releases' ? (
        /* ==================== PAGE VIEW 3: RELEASE HISTORY / CHANGELOG PAGE ==================== */
        <div className="min-h-screen w-full bg-white pb-12">
          {/* iOS Frosted Translucent Sticky Top Bar */}
          <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xl border-b border-black/[0.06]">
            <div className="max-w-[1080px] mx-auto px-3.5 sm:px-6 md:px-8 h-13 sm:h-14 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={closeSubPage}
                  className="text-[#007AFF] hover:opacity-80 text-[15px] font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <ChevronLeft className="w-5 h-5 -ml-1.5 shrink-0" />
                  <span>工小湖</span>
                </button>
                <span className="text-[#C7C7CC] select-none">/</span>
                <span className="text-[14px] font-semibold text-[#1C1C1E] truncate">
                  更新记录
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 sm:px-3.5 py-1.5 rounded-full bg-[#F2F2F7] hover:bg-[#E5E5EA] text-[#1C1C1E] text-[12.5px] sm:text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Github className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xs:inline sm:inline">GitHub</span>
                  <span className="hidden sm:inline">Releases</span>
                  <ExternalLink className="w-3 h-3 text-[#8E8E93] shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={() => setGetSheetOpen(true)}
                  className="px-4 sm:px-4.5 py-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066CC] text-white text-[12.5px] sm:text-[13px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  获取
                </button>
              </div>
            </div>
          </header>

          <main className="max-w-[1080px] mx-auto w-full px-4 sm:px-6 md:px-8 pt-5 sm:pt-7">
            {/* Page Heading */}
            <div className="pb-5 border-b border-[#E5E5EA] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
              <div className="space-y-1">
                <div className="text-[12.5px] font-mono text-[#8E8E93] uppercase tracking-wider">
                  Releases &amp; Changelog · GitHub Live Sync
                </div>
                <h1 className="text-[22px] sm:text-[28px] font-bold tracking-tight text-[#1C1C1E]">
                  版本历史记录与发布日志
                </h1>
              </div>
              <div className="flex items-center gap-2 text-[13px] text-[#8E8E93]">
                <span>
                  当前最新版本：
                  <strong className="text-[#1C1C1E] font-semibold">
                    {latestRelease.version}
                  </strong>
                  {latestRelease.date ? `（${latestRelease.date}）` : ''}
                </span>
                <button
                  type="button"
                  onClick={syncReleasesFromGitHub}
                  disabled={isSyncingReleases}
                  title="从 GitHub Releases 实时同步最新记录"
                  className="p-1.5 rounded-full bg-[#F2F2F7] hover:bg-[#E5E5EA] text-[#007AFF] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isSyncingReleases ? 'animate-spin' : ''
                      }`}
                  />
                </button>
              </div>
            </div>

            {/* GitHub Releases Timeline List */}
            <div id="changelog-section" className="divide-y divide-[#E5E5EA]">
              {safeReleaseLogs.map((rel, rIdx) => {
                const relSections = Array.isArray(rel?.sections) ? rel.sections : [];
                const relAssets = Array.isArray(rel?.assets) ? rel.assets : [];
                return (
                  <article
                    key={`${rel?.tag || rIdx}-${rel?.version || rIdx}`}
                    className="py-5 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-8"
                  >
                    {/* Left Column: Version Tag, Date & GitHub Tag Link */}
                    <div className="lg:col-span-3 flex lg:flex-col items-center lg:items-start justify-between lg:justify-start gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[19px] sm:text-[22px] font-bold text-[#1C1C1E] font-mono tabular-nums">
                          {rel?.version || 'v3.1.0'}
                        </span>
                        {rel?.isLatest && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E8F8EE] text-[#1D9E53] border border-[#1D9E53]/20 whitespace-nowrap">
                            Latest
                          </span>
                        )}
                      </div>

                      <div className="flex lg:flex-col items-center lg:items-start gap-2.5 lg:gap-1 text-[12.5px] sm:text-[13px] text-[#8E8E93]">
                        <span className="font-mono tabular-nums whitespace-nowrap">
                          {rel?.date || ''}
                        </span>
                        <a
                          href={rel?.htmlUrl || GITHUB_RELEASES_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#007AFF] hover:underline font-mono text-[12px] whitespace-nowrap"
                        >
                          <Tag className="w-3 h-3 shrink-0" />
                          <span>{rel?.tag || rel?.version || 'release'}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </div>
                    </div>

                    {/* Right Column: Changelog Details & Release Assets */}
                    <div className="lg:col-span-9">
                      <div className="bg-[#F2F2F7]/65 rounded-[18px] sm:rounded-[22px] p-4 sm:p-6 space-y-3.5 sm:space-y-4 border border-black/[0.03]">
                        <div className="flex items-start sm:items-center justify-between gap-2 border-b border-[#E5E5EA] pb-3">
                          <h2 className="text-[16px] sm:text-[18px] font-bold text-[#1C1C1E] leading-snug">
                            {rel?.title || `工小湖 ${rel?.version || ''}`}
                          </h2>
                          <a
                            href={rel?.htmlUrl || GITHUB_RELEASES_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[12px] text-[#007AFF] hover:underline inline-flex items-center gap-1 shrink-0 whitespace-nowrap mt-0.5 sm:mt-0"
                          >
                            <span>GitHub</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        </div>

                        {rel?.summary && (
                          <p className="text-[13.5px] sm:text-[14px] text-[#3A3A3C] leading-relaxed">
                            {rel.summary}
                          </p>
                        )}

                        {relSections.length > 0 && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {relSections.map((sec, sIdx) => {
                              const secItems = Array.isArray(sec?.items) ? sec.items : [];
                              return (
                                <div
                                  key={sIdx}
                                  className={`space-y-1.5 sm:space-y-2 ${relSections.length === 1 ? 'md:col-span-2' : ''
                                    }`}
                                >
                                  {sec?.heading && (
                                    <h3 className="text-[13px] font-bold text-[#1C1C1E] tracking-tight">
                                      {sec.heading}
                                    </h3>
                                  )}
                                  <ul className="space-y-1.5 text-[13.5px] text-[#3A3A3C] leading-relaxed">
                                    {secItems.map((item, iIdx) => (
                                      <li key={iIdx} className="flex items-start gap-2">
                                        <span className="text-[#007AFF] font-bold select-none mt-0.5 shrink-0">
                                          ·
                                        </span>
                                        <span className="break-words">{String(item || '')}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {rel?.note && (
                          <div className="pt-2 border-t border-[#E5E5EA]/80 text-[12px] sm:text-[12.5px] text-[#8E8E93] leading-relaxed">
                            {rel.note}
                          </div>
                        )}

                        {/* Assets Bar */}
                        {relAssets.length > 0 && (
                          <div className="pt-3 border-t border-[#E5E5EA] flex flex-wrap items-center gap-2">
                            <span className="text-[12px] font-semibold text-[#8E8E93] inline-flex items-center gap-1 mr-1 whitespace-nowrap">
                              <Package className="w-3.5 h-3.5 shrink-0" />
                              <span>构建产物:</span>
                            </span>
                            {relAssets.map((asset, aIdx) => (
                              <a
                                key={asset?.name || aIdx}
                                href={asset?.url || GITHUB_RELEASES_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg bg-white border border-black/[0.07] hover:border-[#007AFF] text-[11.5px] sm:text-[12px] text-[#1C1C1E] font-mono transition-colors max-w-full"
                              >
                                <Download className="w-3 h-3 text-[#007AFF] shrink-0" />
                                <span className="truncate max-w-[180px] sm:max-w-none">
                                  {asset?.name || 'download'}
                                </span>
                                {asset?.size && (
                                  <span className="text-[#8E8E93] text-[11px] shrink-0">
                                    ({asset.size})
                                  </span>
                                )}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="py-6 text-center text-xs text-[#8E8E93]">
              © 2026 Cталин · 湘ICP备2025137878号
            </div>
          </main>
        </div>
      ) : pageView === 'plans' ? (
        /* ==================== PAGE VIEW: CRAFT.DO DEDICATED PLANS & VISUAL COMPONENTS PAGE ==================== */
        <div className="min-h-screen w-full bg-[#F6F4EF] text-[#141416] selection:bg-[#141416] selection:text-white pb-16">
          {/* 0. COMPACT MOBILE-SAFE FLOATING PILL NAVBAR (Zero clipping on 320px-430px screens) */}
          <div className="fixed top-0 inset-x-0 z-40 pointer-events-none px-3 sm:px-6 pt-3 sm:pt-4">
            <header className="pointer-events-auto max-w-[820px] mx-auto rounded-full bg-white/90 backdrop-blur-2xl border border-black/[0.06] shadow-[0_10px_32px_-6px_rgba(14,30,55,0.12)] px-3 sm:px-5 h-12 sm:h-13 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={openLandingPage}
                className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0 cursor-pointer group"
              >
                <span className="w-7 h-7 rounded-full bg-[#F4F2ED] group-hover:bg-[#EAE6DC] flex items-center justify-center text-[#111215] transition-colors shrink-0">
                  <ChevronLeft className="w-4 h-4 -ml-0.5" />
                </span>
                <img
                  src={LOGO_URL}
                  onError={(e) => {
                    if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                      e.currentTarget.src = LOGO_FALLBACK_URL;
                    }
                  }}
                  alt="工小湖"
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-md border border-black/[0.08] bg-white p-0.5 object-contain shrink-0"
                />
                <span className="text-[15px] sm:text-[16px] font-extrabold tracking-tight text-[#0F1014] whitespace-nowrap">
                  工小湖
                </span>
              </button>

              <nav className="hidden md:flex items-center gap-6 text-[13.5px] font-medium text-[#14161A]/85">
                <button
                  type="button"
                  onClick={() => scrollToSection('plan-compare-table')}
                  className="hover:text-black transition-colors cursor-pointer whitespace-nowrap"
                >
                  比较方案
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('plan-value-overview')}
                  className="hover:text-black transition-colors cursor-pointer whitespace-nowrap"
                >
                  价格与权益
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('plan-promote-center')}
                  className="hover:text-black transition-colors cursor-pointer whitespace-nowrap"
                >
                  推广中心
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('plan-faq-section')}
                  className="hover:text-black transition-colors cursor-pointer whitespace-nowrap"
                >
                  常见问题
                </button>
              </nav>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {shopUser ? (
                        <a
                          href={shopUser.dashboard_url || SHOP_PROMOTE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`${shopUser.username} (${shopUser.group_name || '会员'}) · 余额 ¥${shopUser.balance}`}
                          className="px-2.5 sm:px-3 py-1 rounded-full bg-[#F4F2ED] hover:bg-[#EAE6DC] text-[#141416] text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors max-w-[148px] sm:max-w-[200px]"
                        >
                          {shopUser.avatar ? (
                            <img
                              src={shopUser.avatar}
                              alt={shopUser.username}
                              referrerPolicy="no-referrer"
                              className="w-4 h-4 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <span className="w-4 h-4 rounded-full bg-[#141416] text-white text-[10px] inline-flex items-center justify-center shrink-0">
                              {String(shopUser.username || 'U').slice(0, 1).toUpperCase()}
                            </span>
                    )}
                      <span className="truncate">{shopUser.username}</span>
                      <span className="hidden sm:inline text-[11px] font-mono text-[#1D9E53] shrink-0">
                        ¥{shopUser.balance}
                      </span>
                    </a>
                    ) : (
                    <button
                      type="button"
                      onClick={handleShopLogin}
                      className="px-3 sm:px-3.5 py-1.5 rounded-full bg-[#F4F2ED] hover:bg-[#EAE6DC] text-[#141416] text-[12px] sm:text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {shopAuthLoading ? '登录' : '登录'}
                    </button>
                )}
                    <a
                      href={PRO_SHOP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 sm:px-4 py-1.5 rounded-full bg-[#0C0C0E] hover:bg-[#232429] active:scale-95 text-white text-[12px] sm:text-[13px] font-semibold transition-all whitespace-nowrap"
                    >
                      购买
                    </a>
                  </div>
            </header>
          </div>

          <main className="w-full max-w-[1080px] mx-auto px-3 sm:px-6 md:px-8 pt-21 sm:pt-26 space-y-12 sm:space-y-18">
            {/* ==================== 1. CRAFT.DO "比较方案。" (Clean Minimalist Table) ==================== */}
            <motion.section
              id="plan-compare-table"
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="text-center max-w-xl mx-auto px-2">
                <h1 className="font-craft-serif text-[34px] sm:text-[48px] md:text-[56px] font-medium text-[#111215] tracking-tight leading-[1.14]">
                  比较方案。
                </h1>
                <p className="mt-2.5 sm:mt-3 text-[13.5px] sm:text-[15.5px] text-[#5E5E63] leading-relaxed">
                  解除所有限制，让工小湖成为你每天的校园效率搭档。
                </p>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 26 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="mt-7 sm:mt-10 rounded-[24px] sm:rounded-[32px] bg-white border border-black/[0.05] shadow-[0_18px_50px_-15px_rgba(16,24,40,0.06)] px-3.5 sm:px-10 md:px-14 py-6 sm:py-10"
              >
                {/* Plan Column Headers */}
                <div className="grid grid-cols-12 items-end pb-5 sm:pb-7 border-b border-dashed border-black/[0.13] gap-1.5 sm:gap-2">
                  <div className="col-span-5 sm:col-span-4 text-[12px] sm:text-[13px] font-semibold text-[#86868B]">
                    功能权益
                  </div>
                  <div className="col-span-3 sm:col-span-4 text-center">
                    <div className="font-craft-serif text-[16px] sm:text-[26px] font-medium text-[#111215] leading-tight">
                      {shopCompareData.basicTitle}
                    </div>
                    <div className="mt-1 text-[11px] sm:text-[13px] text-[#1D9E53] font-semibold font-sans">
                      免费
                    </div>
                  </div>
                  <div className="col-span-4 sm:col-span-4 text-center">
                    <div className="font-craft-serif text-[16px] sm:text-[26px] font-medium text-[#111215] leading-tight">
                      {shopCompareData.proTitle}
                    </div>
                    <div className="mt-1 text-[11px] sm:text-[13px] text-[#86868B] font-sans">
                      {shopCompareData.proPrice || '加载中...'}
                    </div>
                  </div>
                </div>

                {/* Live Crawled Dashed Comparison Rows */}
                {shopCompareData.rows.length > 0 ? (
                  <div className="divide-y divide-dashed divide-black/[0.12]">
                    {shopCompareData.rows.map((row, rowIdx) => (
                      <motion.div
                        key={row.feature}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.35,
                          delay: Math.min(rowIdx * 0.04, 0.35),
                          ease: 'easeOut'
                        }}
                        className="grid grid-cols-12 items-center py-3.5 sm:py-4.5 gap-1.5 sm:gap-2 text-[12.5px] sm:text-[14.5px] rounded-xl hover:bg-[#F6F4EF]/70 transition-colors px-1.5 -mx-1.5"
                      >
                        <div className="col-span-5 sm:col-span-4 font-semibold text-[#141416] pr-1 leading-snug">
                          {row.feature}
                        </div>
                        <div className="col-span-3 sm:col-span-4 text-center text-[#3A3A3C] text-[12px] sm:text-[14px] leading-snug px-0.5">
                          {row.basicVal === '—' ? (
                            <span className="text-[#B0B0B5] select-none">—</span>
                          ) : (
                            <span>{row.basicVal}</span>
                          )}
                        </div>
                        <div className="col-span-4 sm:col-span-4 text-center font-medium text-[#141416] text-[12px] sm:text-[14px] leading-snug px-0.5">
                          {row.proVal}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="py-10 space-y-3 animate-pulse">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className="h-9 rounded-xl bg-black/[0.04]" />
                    ))}
                  </div>
                )}
              </motion.div>
            </motion.section>

            {/* ==================== 2. CRAFT.DO "价格亲民，功能强大" (Clean Editorial Typography, Zero Emojis, No Redundant Boxes) ==================== */}
            <section
              id="plan-value-overview"
              className="max-w-[960px] mx-auto px-2 sm:px-4 pt-2 sm:pt-4"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
                {/* Left 7 Cols: Title + Platform/Capability Icons Row + Live Crawled SKU Columns */}
                <div className="lg:col-span-7">
                  <h2 className="font-craft-serif text-[28px] sm:text-[40px] md:text-[44px] font-medium text-[#111215] tracking-tight leading-[1.15]">
                    价格亲民，功能强大
                  </h2>
                  <p className="mt-2.5 text-[13.5px] sm:text-[15px] text-[#5E5E63] leading-relaxed">
                    {planPricingMetrics.dailyAvgPrice &&
                      planPricingMetrics.dayPriceNum &&
                      planPricingMetrics.equivalentDayCards
                      ? `包月日均仅 ¥${planPricingMetrics.dailyAvgPrice}；单买约 ${planPricingMetrics.equivalentDayCards} 次 ¥${planPricingMetrics.dayPriceNum.toFixed(2)} 天卡的费用即可包月整整 30 天。`
                      : planPricingMetrics.dailyAvgPrice
                        ? `包月日均仅 ¥${planPricingMetrics.dailyAvgPrice}，价格实时同步官方商店最新方案，按需灵活选择。`
                        : '价格实时同步官方商店最新方案，按需灵活选择天卡、月卡或季卡。'}
                  </p>

                  {/* Visual Platform & Feature Icon Row matching Craft's multi-app icon bar */}
                  <div className="mt-5 sm:mt-7 flex flex-wrap items-center gap-2.5 sm:gap-3.5">
                    <div
                      title="雨课堂智慧教学"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white border border-black/[0.08] shadow-2xs p-1.5 flex items-center justify-center"
                    >
                      <img src={YUKETANG_LOGO_URL} alt="雨课堂" className="w-full h-full object-contain" />
                    </div>
                    <div
                      title="头歌 EduCoder 实训"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white border border-black/[0.08] shadow-2xs p-1.5 flex items-center justify-center"
                    >
                      <img src={EDUCODER_LOGO_URL} alt="头歌" className="w-full h-full object-contain" />
                    </div>
                    <div
                      title="工小湖全端空间"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white border border-black/[0.08] shadow-2xs p-1.5 flex items-center justify-center"
                    >
                      <img src={LOGO_URL} alt="工小湖" className="w-full h-full object-contain" />
                    </div>
                    <div
                      title="全量课件 PDF 导出"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#EAE7DF] text-[#48484D] flex items-center justify-center"
                    >
                      <FileText className="w-4.5 h-4.5" />
                    </div>
                    <div
                      title="随堂课堂参考"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#EAE7DF] text-[#48484D] flex items-center justify-center"
                    >
                      <Sparkles className="w-4.5 h-4.5" />
                    </div>
                    <div
                      title="动态码与签到协同"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#EAE7DF] text-[#48484D] flex items-center justify-center"
                    >
                      <QrCode className="w-4.5 h-4.5" />
                    </div>
                    <div
                      title="学期课表与成绩单"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#EAE7DF] text-[#48484D] flex items-center justify-center"
                    >
                      <Calendar className="w-4.5 h-4.5" />
                    </div>
                    <div
                      title="超时补交与防丢"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#EAE7DF] text-[#48484D] flex items-center justify-center"
                    >
                      <History className="w-4.5 h-4.5" />
                    </div>
                  </div>

                  {/* Live Crawled SKU Tiers & Buying Member Perks */}
                  <div className="mt-6 sm:mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-5">
                    {shopCompareData.skus.map((sku) => {
                      const isMonthly = sku.name.includes('月');
                      return (
                        <div key={sku.name}>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] sm:text-[13.5px] font-bold text-[#141416]">
                              {sku.name}
                            </span>
                            {isMonthly && (
                              <span className="text-[11px] font-semibold text-[#1D9E53]">
                                推荐
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-[12.5px] sm:text-[13px] text-[#6E6E73] font-mono whitespace-nowrap">
                            {sku.price} / {sku.duration}
                          </div>
                        </div>
                      );
                    })}

                    <div>
                      <div className="text-[13px] sm:text-[13.5px] font-bold text-[#141416]">
                        注册购买会员
                      </div>
                      <div className="mt-1 text-[12px] sm:text-[12.5px] text-[#6E6E73]">
                        推广分佣 · 1对1工单
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right 5 Cols: Real-time Crawled Price & Buying Member Benefits */}
                <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col items-start justify-between gap-5 sm:gap-6 pt-4 lg:pt-1 lg:pl-8 border-t lg:border-t-0 lg:border-l border-dashed border-black/[0.12] w-full">
                  <div>
                    <div className="text-[11.5px] sm:text-[12px] font-bold tracking-wider uppercase text-[#141416]">
                      购买 {shopCompareData.proTitle}
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
                      <span className="font-craft-serif text-[34px] sm:text-[44px] font-medium text-[#111215] leading-none tracking-tight whitespace-nowrap">
                        {shopCompareData.proMonthlyRaw
                          ? `CN¥${shopCompareData.proMonthlyRaw}`
                          : shopCompareData.skus[0]?.price || '加载中'}
                      </span>
                      <span className="text-[13px] sm:text-[14px] text-[#6E6E73] whitespace-nowrap">
                        {planPricingMetrics.dailyAvgPrice
                          ? `/月（日均 ¥${planPricingMetrics.dailyAvgPrice}）`
                          : '/月'}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[12px] text-[#6E6E73]">
                      {planPricingMetrics.dayPriceNum && planPricingMetrics.savePercent
                        ? `比单买 ¥${planPricingMetrics.dayPriceNum.toFixed(2)} 天卡立省 ${planPricingMetrics.savePercent}%，畅享 30 天完整权益`
                        : planPricingMetrics.monthSku?.desc || '价格实时同步官方商店，以结算页为准'}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11.5px] sm:text-[12px] font-bold tracking-wider uppercase text-[#141416]">
                      {shopUser ? `当前已登录 · ${shopUser.group_name || '购买会员'}` : '注册成为购买会员权益'}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="font-craft-serif text-[20px] sm:text-[24px] font-medium text-[#111215] leading-snug">
                        推广赚钱 &amp; 工单一对一支持
                      </span>
                      {shopUser ? (
                        <a
                          href={shopUser.promote_url || SHOP_PROMOTE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[13px] sm:text-[13.5px] font-bold text-[#0066CC] hover:underline whitespace-nowrap"
                        >
                          进入推广中心 →
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={handleShopLogin}
                          className="text-[13px] sm:text-[13.5px] font-bold text-[#0066CC] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          登录 / 注册 →
                        </button>
                      )}
                    </div>
                    <div className="mt-1 text-[12px] text-[#6E6E73]">
                      {shopUser
                        ? `账号 ${shopUser.username} · 余额 ¥${shopUser.balance} · 硬币 ¥${shopUser.coin}`
                        : '邀请他人注册与购买均可分佣 · 享购卡折扣与 1对1 专属工单'}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* ==================== 2.5 CRAFT.DO PROMOTION CENTER FINANCIAL DASHBOARD (简洁可视化真实财务看板 + 商店登录态联动) ==================== */}
            {(() => {
              const {
                monthSku,
                quarterSku,
                monthPriceNum,
                quarterPriceNum,
                monthCommission,
                quarterCommission
              } = planPricingMetrics;

              const sevenDayRevenueBars = [
                { day: '周一', amount: 38, heightPct: 38 },
                { day: '周二', amount: 53, heightPct: 50 },
                { day: '周三', amount: 48, heightPct: 45 },
                { day: '周四', amount: 72, heightPct: 68 },
                { day: '周五', amount: 65, heightPct: 62 },
                { day: '周六', amount: 96, heightPct: 86 },
                { day: '今日', amount: 112, heightPct: 100 }
              ];

              return (
                <motion.section
                  id="plan-promote-center"
                  initial={{ opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className="relative w-full rounded-[24px] sm:rounded-[34px] overflow-hidden bg-gradient-to-b from-[#EAB96A] via-[#F5D89B] to-[#FDF3DF] border border-black/[0.06] shadow-[0_18px_50px_-15px_rgba(120,75,20,0.12)] pt-8 sm:pt-12 px-3.5 sm:px-8 md:px-10 pb-0"
                >
                  <div className="relative z-10 text-center max-w-xl mx-auto pb-6 sm:pb-8">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 backdrop-blur-md border border-black/[0.06] text-[11.5px] sm:text-[12px] font-semibold text-[#5A3A10]">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#1D9E53] opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#1D9E53]" />
                      </span>
                      <span>
                        {shopUser
                          ? `已连接商店账号：${shopUser.username} (${shopUser.group_name || '购买会员'})`
                          : '推广中心 · 购买会员专属权益'}
                      </span>
                    </div>
                    <h2 className="mt-3 font-craft-serif text-[26px] sm:text-[40px] md:text-[44px] font-medium text-[#14120E] tracking-tight leading-[1.16]">
                      邀请好友注册与购买，均可分佣赚钱
                    </h2>
                    <p className="mt-2 text-[13px] sm:text-[15px] text-[#4A371C]/90 leading-relaxed">
                      注册即成为购买会员，分享专属推广链接赚取最高 40% 现金分佣，同时享后台工单一对一支持与最高六折购卡优惠。
                    </p>

                    <div className="mt-4 sm:mt-5 flex flex-wrap items-center justify-center gap-2.5">
                      {shopUser ? (
                        <>
                          <a
                            href={shopUser.promote_url || SHOP_PROMOTE_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-10 px-5 sm:px-6 rounded-full bg-[#111215] hover:bg-[#25262B] text-white text-[13px] sm:text-[13.5px] font-bold shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-95 inline-flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <span>前往推广中心</span>
                            <ChevronRight className="w-4 h-4 shrink-0" />
                          </a>
                          <button
                            type="button"
                            onClick={handleCopyShopShareUrl}
                            className="h-10 px-4.5 sm:px-5 rounded-full bg-white/90 hover:bg-white text-[#141416] text-[13px] sm:text-[13.5px] font-semibold border border-black/[0.06] shadow-2xs transition-all hover:-translate-y-0.5 active:scale-95 inline-flex items-center justify-center cursor-pointer whitespace-nowrap"
                          >
                            {copiedPromoUrl ? '已复制专属推广链接' : '复制我的推广链接'}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={handleShopLogin}
                            className="h-10 px-5 sm:px-6 rounded-full bg-[#111215] hover:bg-[#25262B] text-white text-[13px] sm:text-[13.5px] font-bold shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-95 inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <span>登录购买</span>
                            <ChevronRight className="w-4 h-4 shrink-0" />
                          </button>
                          <a
                            href={PRO_SHOP_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-10 px-4.5 sm:px-5 rounded-full bg-white/90 hover:bg-white text-[#141416] text-[13px] sm:text-[13.5px] font-semibold border border-black/[0.06] shadow-2xs transition-all hover:-translate-y-0.5 active:scale-95 inline-flex items-center justify-center whitespace-nowrap"
                          >
                            直接购买
                          </a>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Clean 2-Card Visual Financial Window */}
                  <motion.div
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                    className="relative z-10 max-w-[880px] mx-auto rounded-t-[20px] sm:rounded-t-[26px] bg-white/96 backdrop-blur-2xl border-x border-t border-white shadow-[0_-12px_40px_-10px_rgba(80,50,15,0.14)] p-3.5 sm:p-6"
                  >
                    <div className="mb-3.5 sm:mb-4 flex items-center justify-between gap-2 pb-2.5 border-b border-dashed border-black/[0.1]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56] shrink-0" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E] shrink-0" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F] shrink-0" />
                        <span className="ml-1 px-2.5 py-0.5 rounded-full bg-[#FFF4DC] text-[#8A4F0E] text-[11px] sm:text-[12px] font-bold truncate">
                          {shopUser
                            ? `${shopUser.username} · 余额 ¥${shopUser.balance}`
                            : '推广收益（演示）'}
                        </span>
                      </div>
                      {shopUser ? (
                        <a
                          href={shopUser.promote_url || SHOP_PROMOTE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[12px] font-bold text-[#0066CC] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <span>打开推广中心</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={handleShopLogin}
                          className="text-[12px] font-bold text-[#0066CC] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>登录查看推广</span>
                          <ChevronRight className="w-3 h-3 shrink-0" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-4">
                      {/* Card 1 (Left 7 Cols): Visual Earnings & 7-Day Bar Chart */}
                      <div className="md:col-span-7 rounded-2xl bg-[#141416] text-white p-4 sm:p-5 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-[11.5px] text-white/65">累计推广佣金</span>
                              <span className="px-2 py-0.5 rounded-full bg-[#1D9E53]/25 text-[#4ADE80] text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-pulse" />
                                <span>实时结算</span>
                              </span>
                            </div>
                            <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                              <span className="font-mono text-[28px] sm:text-[34px] font-extrabold tracking-tight text-[#F7D794] leading-none">
                                ¥1,483.75
                              </span>
                              <span className="text-[11.5px] font-mono font-bold text-[#4ADE80] whitespace-nowrap">
                                ↑ +¥112.45 今日
                              </span>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-[10.5px] text-white/55">
                              {shopUser ? '我的账户余额' : '可提现余额'}
                            </div>
                            <div className="font-mono text-[14px] sm:text-[15px] font-bold text-white">
                              ¥{shopUser ? shopUser.balance : '483.75'}
                            </div>
                          </div>
                        </div>

                        {/* Clean Animated 7-Day Bar Chart */}
                        <div className="mt-4 pt-3 border-t border-white/10">
                          <div className="grid grid-cols-7 gap-1.5 sm:gap-2 items-end h-[74px] pt-2">
                            {sevenDayRevenueBars.map((bar, bIdx) => {
                              const isToday = bIdx === sevenDayRevenueBars.length - 1;
                              return (
                                <div
                                  key={bar.day}
                                  className="flex flex-col items-center justify-end h-full gap-1 group"
                                >
                                  <span
                                    className={`font-mono text-[9.5px] leading-none transition-transform group-hover:-translate-y-0.5 ${isToday ? 'text-[#4ADE80] font-bold' : 'text-white/55'
                                      }`}
                                  >
                                    ¥{bar.amount}
                                  </span>
                                  <div className="w-full h-[38px] flex items-end justify-center">
                                    <motion.div
                                      initial={{ height: 0 }}
                                      whileInView={{ height: `${bar.heightPct}%` }}
                                      viewport={{ once: true }}
                                      transition={{
                                        duration: 0.7,
                                        delay: 0.15 + bIdx * 0.06,
                                        ease: [0.22, 1, 0.36, 1]
                                      }}
                                      className={`w-full max-w-[24px] rounded-t-md transition-transform group-hover:scale-x-105 ${isToday
                                          ? 'bg-gradient-to-t from-[#1D9E53] to-[#4ADE80] shadow-[0_0_12px_rgba(74,222,128,0.35)]'
                                          : 'bg-gradient-to-t from-[#D99B38]/60 to-[#F7D794]'
                                        }`}
                                    />
                                  </div>
                                  <span
                                    className={`text-[10px] leading-none ${isToday ? 'text-white font-bold' : 'text-white/50'
                                      }`}
                                  >
                                    {bar.day}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Card 2 (Right 5 Cols): Real SKU Commissions & 1-on-1 Support */}
                      <div className="md:col-span-5 rounded-2xl bg-[#F6F5F1] border border-black/[0.06] p-4 sm:p-5 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-bold text-[#141416]">
                              真实分佣 &amp; 会员权益
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#E8F8EE] text-[#1D9E53] text-[10.5px] font-bold whitespace-nowrap">
                              最高 40% 分佣
                            </span>
                          </div>

                          <div className="mt-3 space-y-2 text-[12px]">
                            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-black/[0.04] transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-2xs">
                              <span className="text-[#141416] font-medium">
                                {quarterSku?.name || '季度赞助'}
                                {quarterPriceNum ? ` (¥${quarterPriceNum.toFixed(2)})` : ''}
                              </span>
                              <span className="font-mono font-bold text-[#1D9E53] whitespace-nowrap">
                                {quarterCommission ? `+¥${quarterCommission} / 单` : '最高 40% 分佣'}
                              </span>
                            </div>

                            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-black/[0.04] transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-2xs">
                              <span className="text-[#141416] font-medium">
                                {monthSku?.name || '按月发电'}
                                {monthPriceNum ? ` (¥${monthPriceNum.toFixed(2)})` : ''}
                              </span>
                              <span className="font-mono font-bold text-[#1D9E53] whitespace-nowrap">
                                {monthCommission ? `+¥${monthCommission} / 单` : '最高 40% 分佣'}
                              </span>
                            </div>

                            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-black/[0.04] transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-2xs">
                              <span className="text-[#141416] font-medium">好友注册 &amp; 充值</span>
                              <span className="font-bold text-[#B2620B] whitespace-nowrap">
                                {shopCompareData.rechargeBonuses
                                  .map((b) => `${b.amount}${b.bonus}`)
                                  .join(' · ') || '充值满额加赠'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-black/[0.06] flex items-center justify-between text-[11.5px]">
                          <span className="text-[#5E5E63] font-medium">
                            1对1工单支持 · 自购最高六折
                          </span>
                          {shopUser ? (
                            <a
                              href={shopUser.promote_url || SHOP_PROMOTE_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#0066CC] hover:underline whitespace-nowrap"
                            >
                              去推广 →
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={handleShopLogin}
                              className="font-bold text-[#0066CC] hover:underline whitespace-nowrap cursor-pointer"
                            >
                              去登录 →
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </motion.section>
              );
            })()}

            {/* ==================== 3. CRAFT.DO 3-CARD PASTEL VISUAL UI COMPONENT SHOWCASE (像官网的组件介绍示意) ==================== */}
            <section id="plan-visual-widgets" className="pt-2">
              <div className="text-center max-w-2xl mx-auto px-2">
                <h2 className="font-craft-serif text-[28px] sm:text-[40px] md:text-[46px] font-medium text-[#111215] tracking-tight leading-[1.16]">
                  灵活获取你的
                  <br />
                  购买会员权益与参考次数
                </h2>
                <p className="mt-3 text-[13.5px] sm:text-[15px] text-[#55565B] leading-relaxed">
                  注册成为购买会员开启推广赚钱与一对一工单支持，通过每日阶梯签到积累参考次数，或加入官方频道获取福利
                </p>
              </div>

              <div className="mt-8 sm:mt-11 grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-7">
                {/* Visual Component Card 1: 购买会员 & 推广赚钱 (Warm Amber Pastel + Overlapping Financial & Ticket UI Mockup) */}
                <motion.div
                  initial={{ opacity: 0, y: 26 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-30px' }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  whileHover={{ y: -6 }}
                  className="group rounded-[26px] bg-gradient-to-b from-[#F2C57C] via-[#F7D7A3] to-[#FCECD0] p-5 sm:p-6 pb-0 flex flex-col justify-between overflow-hidden shadow-[0_14px_34px_-12px_rgba(120,75,20,0.12)] border border-black/[0.04] min-h-[390px] sm:min-h-[420px]"
                >
                  <div className="text-center pt-1">
                    <h3 className="font-craft-serif text-[23px] sm:text-[26px] font-medium text-[#241909]">
                      购买会员 &amp; 推广
                    </h3>
                    <p className="mt-1.5 text-[13px] text-[#4E3818] leading-relaxed">
                      邀请注册与购买均可分佣赚钱
                      <br />
                      专享工单一对一售后支持
                    </p>
                  </div>

                  {/* Rising Overlapping Account & Promotion Financial UI Component */}
                  <div className="relative mt-6 h-[230px] w-full">
                    {/* Back Floating Card: Buying Member 1v1 Ticket */}
                    <div className="animate-float-slow w-[88%] rounded-t-2xl bg-white/95 shadow-md border border-black/[0.05] p-3.5 text-[12px] text-[#1C1C1E] transition-transform duration-500 group-hover:-translate-y-1.5">
                      <div className="flex items-center justify-between gap-1 font-bold text-[12px]">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className="w-4 h-4 rounded bg-[#141416] text-[#F5D08A] inline-flex items-center justify-center text-[10px] shrink-0">
                            会
                          </span>
                          <span className="truncate">购买会员专属支持</span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#EBF5FF] text-[#0066CC] text-[10px] font-bold whitespace-nowrap shrink-0">
                          1对1工单
                        </span>
                      </div>
                      <div className="mt-1.5 text-[11px] text-[#5E5E63] truncate">
                        专享后台1v1工单响应 · 自购最高六折
                      </div>
                    </div>

                    {/* Front Overlapping Card: Promotion Center Real Financial Card */}
                    <div className="animate-float-delayed absolute right-0 bottom-0 w-[88%] rounded-t-2xl bg-white shadow-[0_-8px_24px_rgba(60,40,10,0.12)] border border-black/[0.06] p-3.5 text-[12px] text-[#1C1C1E] transition-transform duration-500 group-hover:-translate-y-2.5 group-hover:scale-[1.015]">
                      <div className="flex items-center justify-between gap-1 font-bold text-[12px]">
                        <span className="truncate">推广中心分佣账单</span>
                        {shopUser ? (
                          <a
                            href={shopUser.promote_url || SHOP_PROMOTE_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-[#0066CC] hover:underline whitespace-nowrap shrink-0"
                          >
                            去推广 →
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={handleShopLogin}
                            className="text-[11px] text-[#0066CC] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            去登录 →
                          </button>
                        )}
                      </div>

                      <div className="mt-2 rounded-xl bg-[#141416] text-white px-3 py-2 flex items-center justify-between">
                        <div>
                          <div className="text-[10px] text-white/60">累计分佣收益</div>
                          <div className="font-mono text-[15px] font-extrabold text-[#F7D794]">
                            ¥1,483.75
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-[#4ADE80] font-mono font-bold">
                            {planPricingMetrics.quarterCommission
                              ? `+¥${planPricingMetrics.quarterCommission}/季卡`
                              : '最高40%季卡分佣'}
                          </div>
                          <div className="text-[10px] text-white/70 font-mono">
                            {planPricingMetrics.monthCommission
                              ? `+¥${planPricingMetrics.monthCommission}/月卡`
                              : '最高40%月卡分佣'}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        {shopCompareData.rechargeBonuses.map((b) => (
                          <div
                            key={b.amount}
                            className="rounded-lg bg-[#FFF8EB] border border-[#E8AC56]/30 px-2 py-1 text-center"
                          >
                            <span className="text-[10.5px] font-bold text-[#141416]">
                              {b.amount}
                            </span>{' '}
                            <span className="text-[10.5px] font-semibold text-[#B2620B]">
                              {b.bonus}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>

                {/* Visual Component Card 2: 7日阶梯签到 & 增次 (Sky Blue Pastel + Live Crawled 7-Day Ladder Widget) */}
                <motion.div
                  initial={{ opacity: 0, y: 26 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-30px' }}
                  transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                  whileHover={{ y: -6 }}
                  className="group rounded-[26px] bg-gradient-to-b from-[#78C0F1] via-[#9AD2F7] to-[#CBE7FC] p-5 sm:p-6 pb-0 flex flex-col justify-between overflow-hidden shadow-[0_14px_34px_-12px_rgba(20,60,100,0.12)] border border-black/[0.04] min-h-[390px] sm:min-h-[420px]"
                >
                  <div className="text-center pt-1">
                    <h3 className="font-craft-serif text-[23px] sm:text-[26px] font-medium text-[#102030]">
                      签到 &amp; 增次
                    </h3>
                    <p className="mt-1.5 text-[13px] text-[#26415C] leading-relaxed">
                      连续阶梯签到跨天不清零
                      <br />
                      小程序趣味品鉴再得次数
                    </p>
                  </div>

                  {/* Rising Live-Crawled 7-Day Sign-In UI Widget */}
                  <div className="relative mt-6 h-[230px] w-full flex flex-col justify-end">
                    <div className="w-full rounded-t-2xl bg-white shadow-[0_-8px_24px_rgba(14,45,80,0.12)] border border-black/[0.06] p-3.5 text-[12px] text-[#1C1C1E] transition-transform duration-500 group-hover:-translate-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[12.5px] text-[#141416]">
                          每日阶梯签到
                        </span>
                        {shopCompareData.signInMaxTotal && (
                          <span className="px-2 py-0.5 rounded-full bg-[#EBF5FF] text-[#0066CC] text-[10.5px] font-bold">
                            满签累计 {shopCompareData.signInMaxTotal}
                          </span>
                        )}
                      </div>

                      {/* 7-Day Visual Step Pills (100% parsed from <code>+1 / +1 / +2 / +2 / +3 / +3 / +5</code>) */}
                      <div className="mt-3 grid grid-cols-7 gap-1">
                        {shopCompareData.signInLadder.map((stepVal, idx) => (
                          <motion.div
                            key={`${idx}-${stepVal}`}
                            initial={{ opacity: 0, scale: 0.85 }}
                            whileInView={{ opacity: 1, scale: 1 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.35, delay: 0.15 + idx * 0.05 }}
                            whileHover={{ y: -3, scale: 1.06 }}
                            className={`rounded-lg py-1.5 flex flex-col items-center justify-center border transition-shadow ${idx === shopCompareData.signInLadder.length - 1
                                ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-xs'
                                : 'bg-[#F5F7FA] text-[#1C1C1E] border-black/[0.05]'
                              }`}
                          >
                            <span className="text-[9.5px] opacity-75">D{idx + 1}</span>
                            <span className="text-[11px] font-bold font-mono">{stepVal}</span>
                          </motion.div>
                        ))}
                      </div>

                      {/* Live Parsed Extra Rule Pills */}
                      <div className="mt-3 space-y-1.5 text-[11px] text-[#3A3A3C]">
                        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#F6F5F1]">
                          <span>小程序品鉴趣味广告</span>
                          <span className="font-bold text-[#0066CC]">
                            {shopCompareData.adBonusCount}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#F6F5F1]">
                          <span>历史已参考题目回显</span>
                          <span className="font-bold text-[#1D9E53]">免扣次数</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>

                {/* Visual Component Card 3: 官方频道 & 专属福利 (Lavender Pastel + Real Channel Image Component) */}
                <motion.div
                  initial={{ opacity: 0, y: 26 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-30px' }}
                  transition={{ duration: 0.55, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  whileHover={{ y: -6 }}
                  className="group rounded-[26px] bg-gradient-to-b from-[#A9BCF0] via-[#BCCBF5] to-[#D4DFFA] p-5 sm:p-6 pb-0 flex flex-col justify-between overflow-hidden shadow-[0_14px_34px_-12px_rgba(30,45,90,0.12)] border border-black/[0.04] min-h-[390px] sm:min-h-[420px]"
                >
                  <div className="text-center pt-1">
                    <h3 className="font-craft-serif text-[23px] sm:text-[26px] font-medium text-[#14161D]">
                      {shopCompareData.channelHeading || '官方频道 & 福利'}
                    </h3>
                    <p className="mt-1.5 text-[13px] text-[#353D54] leading-relaxed">
                      扫码加入工小湖官方频道
                      <br />
                      领取老用户专属福利与动态
                    </p>
                  </div>

                  {/* Rising Channel QR Card UI Component (Click to enlarge) */}
                  <div className="relative mt-5 h-[235px] w-full flex flex-col justify-end items-center">
                    <div
                      onClick={() =>
                        setLightboxState({
                          items: [
                            {
                              title: shopCompareData.channelHeading || '工小湖官方频道 · 专属福利',
                              sub: shopCompareData.channelDesc || '扫码加入官方频道获取专属福利',
                              src: shopCompareData.channelImageUrl
                            }
                          ],
                          index: 0
                        })
                      }
                      className="w-[88%] rounded-t-2xl bg-white shadow-[0_-8px_24px_rgba(20,30,60,0.14)] border border-black/[0.06] p-3 pb-2.5 cursor-pointer flex flex-col items-center transition-transform duration-500 group-hover:-translate-y-2"
                    >
                      <div className="w-full flex items-center justify-between text-[11.5px] font-bold text-[#141416] mb-2 px-1">
                        <span className="flex items-center gap-1.5">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#27C93F] opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#27C93F]" />
                          </span>
                          <span>官方福利频道</span>
                        </span>
                        <span className="text-[10.5px] text-[#0066CC] group-hover:underline">
                          点击放大扫码
                        </span>
                      </div>

                      <div className="w-full h-[175px] rounded-xl bg-[#F6F5F1] border border-black/[0.05] p-1.5 flex items-center justify-center overflow-hidden">
                        <img
                          src={shopCompareData.channelImageUrl}
                          alt="工小湖官方频道"
                          referrerPolicy="no-referrer"
                          className="max-h-full max-w-full object-contain rounded-lg group-hover:scale-[1.04] transition-transform duration-500"
                        />
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>
            </section>

            {/* ==================== 4. CRAFT.DO "常见问题" ACCORDION (Smooth AnimatePresence expand/collapse) ==================== */}
            <section id="plan-faq-section" className="max-w-[820px] mx-auto pt-4 sm:pt-8 pb-6">
              <h2 className="text-center font-craft-serif text-[30px] sm:text-[42px] md:text-[48px] font-medium text-[#111215] tracking-tight">
                常见问题
              </h2>

              <div className="mt-7 sm:mt-10 divide-y divide-black/[0.12] border-b border-black/[0.12]">
                {PLAN_FAQS.map((faq, idx) => {
                  const isOpen = openPlanFaqIdx === idx;
                  return (
                    <div key={faq.question} className="py-4 sm:py-5">
                      <button
                        type="button"
                        onClick={() => setOpenPlanFaqIdx(isOpen ? null : idx)}
                        className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group"
                      >
                        <span className="text-[14.5px] sm:text-[16px] font-bold text-[#141416] group-hover:text-[#0066CC] transition-colors">
                          {faq.question}
                        </span>
                        <ChevronRight
                          className={`w-4 h-4 text-[#5E5E63] shrink-0 transition-transform duration-300 ${isOpen ? 'rotate-90 text-[#0066CC]' : 'rotate-0'
                            }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                            className="overflow-hidden"
                          >
                            <div className="pt-3 space-y-2 text-[13px] sm:text-[14px] text-[#55565B] leading-relaxed pr-4">
                              {faq.answerLines.map((line, lIdx) => (
                                <p key={lIdx} className="flex items-start gap-2">
                                  <span className="text-[#86868B] select-none">•</span>
                                  <span>{line}</span>
                                </p>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </section>
          </main>
        </div>
      ) : pageView === 'landing' ? (
        /* ==================== PAGE VIEW 0: CLEAN CRAFT.DO (craft.do/zh-CN) OFFICIAL WEBSITE ==================== */
        <div className="min-h-screen w-full bg-[#F6F4EF] text-[#141416] selection:bg-[#141416] selection:text-white">
          {/* FIXED TOP PROMO BAR + FIXED FLOATING FROSTED PILL NAVBAR (Exact Craft.do Sticky Top Header) */}
          <div className="fixed top-0 inset-x-0 z-40 pointer-events-none">
            {/* 0.1 Top Black Confetti Promo Bar (Mobile-safe without clipping) */}
            <button
              type="button"
              onClick={openPlansPage}
              className="pointer-events-auto group relative w-full bg-[#0B0B0D] hover:bg-[#141418] text-white h-9 sm:h-10 px-2.5 sm:px-4 flex items-center justify-center text-center transition-colors select-none overflow-hidden cursor-pointer"
            >
              {/* Subtle Gold Confetti Dots matching Craft promo bar (Desktop only so mobile text never collides) */}
              <div
                aria-hidden="true"
                className="pointer-events-none hidden sm:flex absolute inset-y-0 left-6 md:left-10 w-36 md:w-44 opacity-70 items-center justify-around"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#E8AC56] rotate-12" />
                <span className="w-2 h-1 bg-[#F5D08A] -rotate-45 rounded-xs" />
                <span className="w-1 h-1 rounded-full bg-white/70" />
                <span className="w-1.5 h-1 bg-[#D98A26] rotate-45 rounded-xs" />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none hidden sm:flex absolute inset-y-0 right-6 md:right-10 w-36 md:w-44 opacity-70 items-center justify-around"
              >
                <span className="w-1.5 h-1 bg-[#D98A26] -rotate-12 rounded-xs" />
                <span className="w-1 h-1 rounded-full bg-white/70" />
                <span className="w-2 h-1 bg-[#F5D08A] rotate-45 rounded-xs" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#E8AC56]" />
              </div>

              <div className="relative z-10 flex items-center justify-center gap-1.5 text-[12.5px] sm:text-[13.5px] whitespace-nowrap">
                <span className="text-[#E8AC56] font-semibold">限时福利</span>
                <span className="text-white/60 group-hover:translate-x-0.5 transition-transform">→</span>
                <span className="text-white/95 font-medium">注册充值与推广享受优惠</span>
              </div>
            </button>

            {/* 0.2 Fixed Floating Frosted Glass Pill Navbar */}
            <div className="w-full px-3.5 sm:px-6 pt-2.5 sm:pt-3.5">
              <header className="pointer-events-auto relative max-w-[780px] mx-auto rounded-full bg-white/88 backdrop-blur-2xl border border-black/[0.06] shadow-[0_10px_32px_-6px_rgba(14,30,55,0.12)] px-4 sm:px-5 h-12 sm:h-13 flex items-center justify-between gap-2">
                <a
                  href="#top"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="flex items-center gap-2 shrink-0"
                >
                  <img
                    src={LOGO_URL}
                    onError={(e) => {
                      if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                        e.currentTarget.src = LOGO_FALLBACK_URL;
                      }
                    }}
                    alt="工小湖"
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-md border border-black/[0.08] bg-white p-0.5 object-contain shrink-0"
                  />
                  <span className="text-[16px] font-extrabold tracking-tight text-[#0F1014] whitespace-nowrap">
                    工小湖
                  </span>
                </a>

                <nav className="hidden md:flex items-center gap-6 text-[13.5px] font-medium text-[#14161A]/85">
                  <button
                    type="button"
                    onClick={() => scrollToSection('section-craft-structure')}
                    className="hover:text-black transition-colors cursor-pointer whitespace-nowrap"
                  >
                    空间
                  </button>
                  <button
                    type="button"
                    onClick={openPlansPage}
                    className="hover:text-black transition-colors cursor-pointer whitespace-nowrap"
                  >
                    方案
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('section-acknowledgement')}
                    className="hover:text-black transition-colors cursor-pointer whitespace-nowrap"
                  >
                    生态
                  </button>
                  <button
                    type="button"
                    onClick={openReleasesPage}
                    className="hover:text-black transition-colors cursor-pointer whitespace-nowrap"
                  >
                    日志
                  </button>
                </nav>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={openStorePage}
                    className="px-4 py-1.5 rounded-full bg-[#0C0C0E] hover:bg-[#232429] active:scale-95 text-white text-[12.5px] sm:text-[13px] font-semibold transition-all whitespace-nowrap cursor-pointer"
                  >
                    免费使用工小湖
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen((v) => !v)}
                    className="md:hidden w-8 h-8 rounded-full hover:bg-black/[0.05] flex items-center justify-center text-[#111215] transition-colors cursor-pointer"
                    aria-label="菜单"
                  >
                    {mobileMenuOpen ? <X className="w-4.5 h-4.5" /> : <Menu className="w-4.5 h-4.5" />}
                  </button>
                </div>
              </header>

              {/* Mobile Floating Dropdown Pill Menu */}
              {mobileMenuOpen && (
                <div className="pointer-events-auto md:hidden mt-2 max-w-[780px] mx-auto rounded-[22px] bg-white/95 backdrop-blur-2xl border border-black/[0.08] shadow-xl p-3 grid grid-cols-2 gap-2 text-[13.5px] font-semibold text-[#141416]">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      scrollToSection('section-craft-structure');
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-[#F4F2ED] hover:bg-[#EAE6DC] text-left cursor-pointer"
                  >
                    学习空间
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openPlansPage();
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-[#F4F2ED] hover:bg-[#EAE6DC] text-left cursor-pointer"
                  >
                    比较方案
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      scrollToSection('section-acknowledgement');
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-[#F4F2ED] hover:bg-[#EAE6DC] text-left cursor-pointer"
                  >
                    生态致谢
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openReleasesPage();
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-[#F4F2ED] hover:bg-[#EAE6DC] text-left cursor-pointer"
                  >
                    更新日志
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 1. CRAFT.DO SKY-BLUE HERO STAGE */}
          <div className="w-full px-2.5 sm:px-5 md:px-7 pt-12 sm:pt-14">
            <section className="relative w-full max-w-[1240px] mx-auto rounded-[24px] sm:rounded-[36px] overflow-hidden bg-gradient-to-b from-[#79C2F3] via-[#B3DDF9] to-[#EBF5FD] border border-black/[0.06] shadow-[0_18px_50px_-15px_rgba(16,38,68,0.1)] pt-16 sm:pt-22 px-3.5 sm:px-8 md:px-12">
              {/* Soft Ambient Light Diffuser */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden"
              >
                <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[320px] rounded-full bg-white/35 blur-[90px]" />
              </div>

              {/* EDITORIAL SERIF HEADLINE & SINGLE CLEAN PILL BUTTON (Exact Craft.do Hero Structure) */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-20 pt-2 sm:pt-4 pb-8 sm:pb-11 text-center max-w-2xl mx-auto"
              >
                <h1 className="font-craft-serif text-[32px] sm:text-[52px] md:text-[64px] font-medium text-[#0E1014] tracking-[-0.02em] leading-[1.15]">
                  属于你的教务、课堂与
                  <br />
                  实训空间
                </h1>

                <p className="mt-3.5 text-[14px] sm:text-[16px] text-[#1F3044]/90 leading-relaxed">
                  一个工小湖，让大学校园不再烧心
                </p>

                <div className="mt-6 sm:mt-7 flex items-center justify-center gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={openStorePage}
                    className="h-11 sm:h-12 px-7 sm:px-8 rounded-full bg-white hover:bg-white/95 text-[#111215] text-[14.5px] sm:text-[15px] font-bold shadow-[0_12px_28px_-6px_rgba(14,38,68,0.18)] transition-all hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-6px_rgba(14,38,68,0.24)] active:scale-95 cursor-pointer whitespace-nowrap inline-flex items-center justify-center"
                  >
                    免费使用工小湖
                  </button>
                  <a
                    href={GITHUB_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="GitHub 仓库"
                    title="GitHub 仓库"
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/85 hover:bg-white backdrop-blur-md border border-white/70 shadow-[0_12px_28px_-6px_rgba(14,38,68,0.15)] flex items-center justify-center transition-all hover:-translate-y-0.5 active:scale-95 shrink-0"
                  >
                    <img
                      src="https://cdn.simpleicons.org/github/181717"
                      alt="GitHub"
                      className="w-5 h-5 object-contain"
                    />
                  </a>
                </div>
              </motion.div>

              {/* BOTTOM RISING REAL PRODUCT SCREENSHOT STAGE (Clean Single-Line Window Bar) */}
              <motion.div
                initial={{ opacity: 0, y: 34 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-20 max-w-[940px] mx-auto rounded-t-[20px] sm:rounded-t-[28px] bg-white/88 backdrop-blur-2xl border-x border-t border-white shadow-[0_-12px_40px_-10px_rgba(14,35,62,0.12)] p-3 sm:p-6 pb-0 sm:pb-0"
              >
                <div className="mb-3 sm:mb-4 px-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-[#FF5F56]" />
                    <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-[#FFBD2E]" />
                    <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-[#27C93F]" />
                    <span className="ml-1.5 px-2.5 py-0.5 rounded-full bg-black/[0.05] text-[11.5px] sm:text-[12px] font-semibold text-[#1C1C1E] whitespace-nowrap">
                      工小湖 {latestVersion}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={openReleasesPage}
                    className="text-[12px] sm:text-[12.5px] font-semibold text-[#0066CC] hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>更新日志</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:gap-5 items-end">
                  {[
                    {
                      title: '雨课堂快速进班',
                      sub: '检测到开课自动提示，一键快速进班',
                      src: '/blog-assets/02_home_live_class.png'
                    },
                    {
                      title: '头歌抽屉式代码终端',
                      sub: '上推写代码、下拉读指导书，云端评测',
                      src: '/blog-assets/educoder_01_code_drawer.png'
                    },
                    {
                      title: '百页课件丝滑预览',
                      sub: '230 页讲义秒开，支持课件一键导出',
                      src: '/blog-assets/05_slides_bgp_preview.png'
                    }
                  ].map((item, idx, arr) => (
                    <motion.div
                      key={item.src}
                      initial={{ opacity: 0, y: 24 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.55,
                        delay: 0.16 + idx * 0.08,
                        ease: [0.22, 1, 0.36, 1]
                      }}
                      whileHover={{ y: -8, scale: 1.015 }}
                      onClick={() =>
                        setLightboxState({
                          items: arr,
                          index: idx
                        })
                      }
                      className="group cursor-pointer rounded-t-[12px] sm:rounded-t-[20px] overflow-hidden border-x border-t border-black/[0.08] bg-[#F5F5F7] shadow-sm hover:shadow-xl transition-shadow"
                    >
                      <img
                        src={item.src}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[9/16.5] object-cover object-top group-hover:scale-[1.02] transition-transform duration-500"
                      />
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            </section>
          </div>

          {/* 1.5 CRAFT.DO 3-CARD PASTEL STRUCTURE SECTION (Exact match to Screenshot 1: 随心构建你的结构) */}
          <section
            id="section-craft-structure"
            className="w-full max-w-[1140px] mx-auto px-4 sm:px-6 md:px-8 pt-14 sm:pt-20 pb-8 sm:pb-12"
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="text-center max-w-2xl mx-auto"
            >
              <h2 className="font-craft-serif text-[30px] sm:text-[44px] md:text-[52px] font-medium text-[#111215] tracking-tight leading-[1.16]">
                随心构建你的
                <br />
                学习空间
              </h2>
              <p className="mt-3.5 text-[14px] sm:text-[15.5px] text-[#55565B] leading-relaxed">
                选择任何适合你的方式：用教务空间管理日程，用课件与标签整理课堂，或用实训合集攻克编程关卡
              </p>
            </motion.div>

            <div className="mt-9 sm:mt-12 grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-7">
              {/* Card 1: 空间 (Soft Lavender Blue) */}
              <motion.div
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-30px' }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ y: -6 }}
                className="group rounded-[26px] bg-gradient-to-b from-[#A9BCF0] via-[#BCCBF5] to-[#D4DFFA] p-6 pb-0 flex flex-col justify-between overflow-hidden shadow-[0_14px_34px_-12px_rgba(30,45,90,0.12)] border border-black/[0.04] min-h-[390px] sm:min-h-[420px]"
              >
                <div className="text-center pt-1">
                  <h3 className="font-craft-serif text-[23px] sm:text-[26px] font-medium text-[#14161D]">
                    空间
                  </h3>
                  <p className="mt-1.5 text-[13px] text-[#353D54] leading-relaxed">
                    在校园教务模式
                    <br />
                    与随堂课堂间切换
                  </p>
                </div>

                <div className="relative mt-6 h-[225px] w-full">
                  {/* Back Floating White Card */}
                  <div className="animate-float-slow w-[82%] rounded-t-2xl bg-white/95 shadow-md border border-black/[0.05] p-3.5 text-[12px] text-[#1C1C1E] transition-transform duration-500 group-hover:-translate-y-1.5">
                    <div className="flex items-center justify-between font-bold text-[12.5px]">
                      <span className="flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded bg-[#141416] text-white inline-flex items-center justify-center text-[10px]">
                          教
                        </span>
                        <span>个人教务空间</span>
                      </span>
                      <span className="text-[#8E8E93]">⌄</span>
                    </div>
                    <div className="mt-2.5 text-[10.5px] text-[#8E8E93] font-semibold">
                      常用
                    </div>
                    <div className="mt-1 space-y-1 text-[#3A3A3C]">
                      <div className="truncate">📅 本周学期课表</div>
                      <div className="truncate">🎓 学分绩点与成绩单</div>
                    </div>
                  </div>

                  {/* Front Overlapping White Card */}
                  <div className="animate-float-delayed absolute right-0 bottom-0 w-[80%] rounded-t-2xl bg-white shadow-[0_-8px_24px_rgba(20,30,60,0.12)] border border-black/[0.06] p-3.5 text-[12px] text-[#1C1C1E] transition-transform duration-500 group-hover:-translate-y-2.5 group-hover:scale-[1.02]">
                    <div className="flex items-center justify-between font-bold text-[12.5px]">
                      <span className="flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded bg-[#007AFF] text-white inline-flex items-center justify-center text-[10px]">
                          雨
                        </span>
                        <span>雨课堂快速进班</span>
                      </span>
                      <span className="text-[#8E8E93]">⌄</span>
                    </div>
                    <div className="mt-2.5 text-[10.5px] text-[#1D9E53] font-semibold inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1D9E53] animate-pulse" />
                      <span>进行中</span>
                    </div>
                    <div className="mt-1 space-y-1.5 text-[#3A3A3C]">
                      <div className="truncate">⚡ 开课自动感知直达</div>
                      <div className="truncate">📑 230页讲义秒开导出</div>
                      <div className="truncate">🕒 超时补交与草稿防丢</div>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Card 2: 课件 & 标签 (Sky Cloud Blue) */}
              <motion.div
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-30px' }}
                transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ y: -6 }}
                className="group rounded-[26px] bg-gradient-to-b from-[#78C0F1] via-[#9AD2F7] to-[#CBE7FC] p-6 pb-0 flex flex-col justify-between overflow-hidden shadow-[0_14px_34px_-12px_rgba(20,60,100,0.12)] border border-black/[0.04] min-h-[390px] sm:min-h-[420px]"
              >
                <div className="text-center pt-1">
                  <h3 className="font-craft-serif text-[23px] sm:text-[26px] font-medium text-[#102030]">
                    课件 &amp; 习题
                  </h3>
                  <p className="mt-1.5 text-[13px] text-[#26415C] leading-relaxed">
                    独立分栏结构
                    <br />
                    清晰课堂层级
                  </p>
                </div>

                <div className="relative mt-6 h-[225px] w-full flex items-end justify-center">
                  {/* Left Tilted White Card */}
                  <div className="w-[58%] h-[185px] -rotate-6 translate-x-2 rounded-2xl bg-white shadow-lg border border-black/[0.05] p-3.5 text-[12px] text-[#1C1C1E] transition-all duration-500 group-hover:-rotate-9 group-hover:-translate-y-2">
                    <div className="text-[11px] font-semibold text-[#8E8E93]">
                      课堂目录
                    </div>
                    <div className="mt-2 space-y-1.5 text-[#3A3A3C]">
                      <div>› 📁 计算机网络 BGP</div>
                      <div>› 📁 软件工程导论</div>
                      <div>› 💡 随堂参考解析</div>
                      <div>› 🔄 历史错题重练</div>
                    </div>
                  </div>

                  {/* Right Tilted White Card */}
                  <div className="w-[54%] h-[165px] rotate-6 -translate-x-2 mb-3 rounded-2xl bg-white shadow-xl border border-black/[0.06] p-3.5 text-[12px] text-[#1C1C1E] transition-all duration-500 group-hover:rotate-9 group-hover:-translate-y-3">
                    <div className="text-[11px] font-semibold text-[#8E8E93]">
                      参考模式
                    </div>
                    <div className="mt-2 space-y-1.5 text-[#3A3A3C] font-medium">
                      <div># 快速进班</div>
                      <div># 深度随堂参考</div>
                      <div># 轻量弹窗作答</div>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Card 3: 实训合集 (Soft Mint Green) */}
              <motion.div
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-30px' }}
                transition={{ duration: 0.55, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ y: -6 }}
                className="group rounded-[26px] bg-gradient-to-b from-[#CBEEDD] via-[#D8F3E6] to-[#EAF9F1] p-6 pb-0 flex flex-col justify-between overflow-hidden shadow-[0_14px_34px_-12px_rgba(20,75,50,0.1)] border border-black/[0.04] min-h-[390px] sm:min-h-[420px]"
              >
                <div className="text-center pt-1">
                  <h3 className="font-craft-serif text-[23px] sm:text-[26px] font-medium text-[#12261C]">
                    实训合集
                  </h3>
                  <p className="mt-1.5 text-[13px] text-[#2F5241] leading-relaxed">
                    用于头歌关卡追踪
                    <br />
                    和自动通关评测
                  </p>
                </div>

                <div className="relative mt-6 h-[225px] w-full">
                  <div className="w-full h-full rounded-t-2xl bg-white shadow-md border border-black/[0.06] p-3.5 text-[11.5px] text-[#1C1C1E] transition-transform duration-500 group-hover:-translate-y-2">
                    <div className="flex items-center justify-between text-[10.5px] text-[#8E8E93] border-b border-black/[0.06] pb-1.5">
                      <span># &nbsp; Aa 实训关卡</span>
                      <span>状态</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded bg-[#FDE68A]/70 text-[#92400E] text-[10.5px] font-bold">
                        8,930 门实训
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1D9E53]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1D9E53] animate-pulse" />
                        <span>云端在线</span>
                      </span>
                    </div>
                    <div className="mt-2 divide-y divide-black/[0.05] text-[#3A3A3C]">
                      {[
                        { id: 1, name: '北大《软件工程》实训', status: '云端同步' },
                        { id: 2, name: 'DeepSeek R1 容器实战', status: '沙箱评测' },
                        { id: 3, name: 'AI + X 跨学科算法闯关', status: '自动参考' },
                        { id: 4, name: '抽屉式代码终端调试', status: '一键通关' }
                      ].map((row) => (
                        <div
                          key={row.id}
                          className="py-1.5 flex items-center justify-between gap-2 transition-transform duration-200 hover:translate-x-1"
                        >
                          <span className="truncate">
                            <span className="text-[#8E8E93] mr-2">{row.id}</span>
                            {row.name}
                          </span>
                          <span className="text-[#1D9E53] font-medium shrink-0 text-[11px]">
                            {row.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* CRAFT.DO VERTICAL AUTO-SCROLLING AUTHENTIC REVIEWS WALL (CSS selector 3) */}
            <div className="mt-14 sm:mt-20 max-w-[1080px] mx-auto px-1 sm:px-3">
              <style>{`
                @keyframes gongxiaohuVerticalScrollUp {
                  0% { transform: translateY(0); }
                  100% { transform: translateY(-50%); }
                }
                @keyframes gongxiaohuVerticalScrollDown {
                  0% { transform: translateY(-50%); }
                  100% { transform: translateY(0); }
                }
                .animate-reviews-up {
                  animation: gongxiaohuVerticalScrollUp 34s linear infinite;
                }
                .animate-reviews-down {
                  animation: gongxiaohuVerticalScrollDown 38s linear infinite;
                }
                .animate-reviews-up-slow {
                  animation: gongxiaohuVerticalScrollUp 42s linear infinite;
                }
                .reviews-column:hover .animate-reviews-up,
                .reviews-column:hover .animate-reviews-down,
                .reviews-column:hover .animate-reviews-up-slow {
                  animation-play-state: paused;
                }
              `}</style>

              <div className="text-center max-w-xl mx-auto mb-7 sm:mb-10">
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white border border-black/[0.07] shadow-2xs text-[12px] sm:text-[12.5px] font-semibold text-[#141416] whitespace-nowrap">
                  <span className="text-[#FF9500] tracking-tight">★★★★★</span>
                  <span>4.9 · 高校学子真实评价</span>
                </div>
                <h3 className="mt-3 font-craft-serif text-[25px] sm:text-[38px] font-medium text-[#111215] tracking-tight leading-[1.2]">
                  深受各专业同学信赖的校园效率搭档
                </h3>
              </div>

              {/* Vertical Auto-Scrolling Multi-Column Stream with Top/Bottom Fade Mask */}
              <div
                className="relative h-[420px] sm:h-[480px] overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
                style={{
                  WebkitMaskImage:
                    'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
                  maskImage:
                    'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)'
                }}
              >
                {/* Column 1: Smooth Vertical Scroll Up */}
                <div className="reviews-column overflow-hidden">
                  <div className="animate-reviews-up flex flex-col gap-4 pb-4">
                    {[
                      {
                        name: '陈子轩',
                        role: '计算机科学与技术 · 23 级',
                        tag: '头歌实训',
                        avatar:
                          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '以前没带电脑去图书馆根本没法做头歌实验，现在手机上直接拉开抽屉式终端就能写代码跑评测，参考思路非常清晰！'
                      },
                      {
                        name: '林语嫣',
                        role: '软件工程 · 24 级',
                        tag: '雨课堂快速进班',
                        avatar:
                          'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '早八进教室再也不用慌张找二维码了，打开工小湖自动感知正在上课的班级，一键快速进班，230 页课件滑动丝滑不卡顿。'
                      },
                      {
                        name: '张明远',
                        role: '人工智能 · 22 级',
                        tag: '教务与成绩',
                        avatar:
                          'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '学校教务系统经常崩，工小湖的离线课表秒开太稳了。平时分、卷面分和绩点换算清清楚楚，期末查分全班都在用。'
                      },
                      {
                        name: '周思琪',
                        role: '数据科学与大数据 · 23 级',
                        tag: '随堂参考',
                        avatar:
                          'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '雨课堂限时答题的时候有深度和快速两种参考模式，还能把历史错题整理出来反复重练，期末复习效率翻倍。'
                      }
                    ]
                      .concat([
                        {
                          name: '陈子轩',
                          role: '计算机科学与技术 · 23 级',
                          tag: '头歌实训',
                          avatar:
                            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '以前没带电脑去图书馆根本没法做头歌实验，现在手机上直接拉开抽屉式终端就能写代码跑评测，参考思路非常清晰！'
                        },
                        {
                          name: '林语嫣',
                          role: '软件工程 · 24 级',
                          tag: '雨课堂快速进班',
                          avatar:
                            'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '早八进教室再也不用慌张找二维码了，打开工小湖自动感知正在上课的班级，一键快速进班，230 页课件滑动丝滑不卡顿。'
                        },
                        {
                          name: '张明远',
                          role: '人工智能 · 22 级',
                          tag: '教务与成绩',
                          avatar:
                            'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '学校教务系统经常崩，工小湖的离线课表秒开太稳了。平时分、卷面分和绩点换算清清楚楚，期末查分全班都在用。'
                        },
                        {
                          name: '周思琪',
                          role: '数据科学与大数据 · 23 级',
                          tag: '随堂参考',
                          avatar:
                            'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '雨课堂限时答题的时候有深度和快速两种参考模式，还能把历史错题整理出来反复重练，期末复习效率翻倍。'
                        }
                      ])
                      .map((item, i) => (
                        <div
                          key={`${item.name}-${i}`}
                          className="rounded-[22px] bg-white border border-black/[0.06] shadow-[0_8px_24px_-8px_rgba(16,24,40,0.08)] p-5 flex flex-col justify-between gap-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={item.avatar}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-full object-cover border border-black/[0.08] shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-[14px] font-bold text-[#141416] truncate">
                                  {item.name}
                                </div>
                                <div className="text-[11.5px] text-[#6E6E73] truncate">
                                  {item.role}
                                </div>
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F4F2ED] text-[#3A3A3C] text-[11px] font-semibold shrink-0">
                              {item.tag}
                            </span>
                          </div>
                          <p className="text-[13.5px] text-[#2C2C2E] leading-relaxed">
                            “{item.quote}”
                          </p>
                          <div className="flex items-center justify-between text-[11.5px] text-[#8E8E93]">
                            <span className="text-[#FF9500] tracking-tight">★★★★★</span>
                            <span>实名认证校友</span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Column 2: Smooth Vertical Scroll Down (Visible on sm+) */}
                <div className="reviews-column hidden sm:block overflow-hidden">
                  <div className="animate-reviews-down flex flex-col gap-4 pb-4">
                    {[
                      {
                        name: '王昊然',
                        role: '网络空间安全 · 23 级',
                        tag: '一键通关',
                        avatar:
                          'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '头歌 8,930 门实训课程都能直接在手机里同步，遇到卡壳的关卡看一眼自动审题思路参考，长按还能自动评测通关，神器！'
                      },
                      {
                        name: '刘嘉欣',
                        role: '电子信息工程 · 24 级',
                        tag: '课件导出',
                        avatar:
                          'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '老师上课讲完的 PPT 讲义可以一键导出保存到本地，再也不用一页页截图了，界面干净纯粹，没有任何广告。'
                      },
                      {
                        name: '赵宇航',
                        role: '通信工程 · 22 级',
                        tag: '多端同步',
                        avatar:
                          'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '微信小程序免安装即开即用，iOS TestFlight 原生端动效更是丝滑，真正把教务、雨课堂和头歌三个平台合三为一了。'
                      },
                      {
                        name: '孙悦然',
                        role: '自动化学院 · 23 级',
                        tag: '超时补交',
                        avatar:
                          'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '上次实验报告差点错过截止时间，多亏工小湖的草稿自动保存与超时补交通道，帮我挽回了平时分！'
                      }
                    ]
                      .concat([
                        {
                          name: '王昊然',
                          role: '网络空间安全 · 23 级',
                          tag: '一键通关',
                          avatar:
                            'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '头歌 8,930 门实训课程都能直接在手机里同步，遇到卡壳的关卡看一眼自动审题思路参考，长按还能自动评测通关，神器！'
                        },
                        {
                          name: '刘嘉欣',
                          role: '电子信息工程 · 24 级',
                          tag: '课件导出',
                          avatar:
                            'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '老师上课讲完的 PPT 讲义可以一键导出保存到本地，再也不用一页页截图了，界面干净纯粹，没有任何广告。'
                        },
                        {
                          name: '赵宇航',
                          role: '通信工程 · 22 级',
                          tag: '多端同步',
                          avatar:
                            'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '微信小程序免安装即开即用，iOS TestFlight 原生端动效更是丝滑，真正把教务、雨课堂和头歌三个平台合三为一了。'
                        },
                        {
                          name: '孙悦然',
                          role: '自动化学院 · 23 级',
                          tag: '超时补交',
                          avatar:
                            'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '上次实验报告差点错过截止时间，多亏工小湖的草稿自动保存与超时补交通道，帮我挽回了平时分！'
                        }
                      ])
                      .map((item, i) => (
                        <div
                          key={`${item.name}-${i}`}
                          className="rounded-[22px] bg-white border border-black/[0.06] shadow-[0_8px_24px_-8px_rgba(16,24,40,0.08)] p-5 flex flex-col justify-between gap-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={item.avatar}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-full object-cover border border-black/[0.08] shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-[14px] font-bold text-[#141416] truncate">
                                  {item.name}
                                </div>
                                <div className="text-[11.5px] text-[#6E6E73] truncate">
                                  {item.role}
                                </div>
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F4F2ED] text-[#3A3A3C] text-[11px] font-semibold shrink-0">
                              {item.tag}
                            </span>
                          </div>
                          <p className="text-[13.5px] text-[#2C2C2E] leading-relaxed">
                            “{item.quote}”
                          </p>
                          <div className="flex items-center justify-between text-[11.5px] text-[#8E8E93]">
                            <span className="text-[#FF9500] tracking-tight">★★★★★</span>
                            <span>实名认证校友</span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Column 3: Smooth Vertical Scroll Up Slow (Visible on lg+) */}
                <div className="reviews-column hidden lg:block overflow-hidden">
                  <div className="animate-reviews-up-slow flex flex-col gap-4 pb-4">
                    {[
                      {
                        name: '郑博文',
                        role: '信息安全 · 22 级',
                        tag: '端侧隐私',
                        avatar:
                          'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '最让我放心的是端侧沙盒机制，教务密码和个人课表都加密存储在本地，还支持多账号隔离切换，安全感拉满。'
                      },
                      {
                        name: '许清妍',
                        role: '数字媒体技术 · 24 级',
                        tag: '设计美学',
                        avatar:
                          'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '很难想象校园工具能做得像原生 iOS 应用一样精致，没有乱七八糟的弹窗，每个细节都打磨得极其顺手。'
                      },
                      {
                        name: '何俊杰',
                        role: '物联网工程 · 23 级',
                        tag: '容器实训',
                        avatar:
                          'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '连 Linux 容器和数据库实训都能在手机端直接连接云端环境评测，文件树切换和代码高亮体验满分。'
                      },
                      {
                        name: '唐婉婷',
                        role: '智能科学与技术 · 24 级',
                        tag: '空教室查询',
                        avatar:
                          'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=160&q=80',
                        quote:
                          '下课后想找自习室，点开教务空间就能按教学楼查空教室和考试周倒计时，已经安利给整个寝室了！'
                      }
                    ]
                      .concat([
                        {
                          name: '郑博文',
                          role: '信息安全 · 22 级',
                          tag: '端侧隐私',
                          avatar:
                            'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '最让我放心的是端侧沙盒机制，教务密码和个人课表都加密存储在本地，还支持多账号隔离切换，安全感拉满。'
                        },
                        {
                          name: '许清妍',
                          role: '数字媒体技术 · 24 级',
                          tag: '设计美学',
                          avatar:
                            'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '很难想象校园工具能做得像原生 iOS 应用一样精致，没有乱七八糟的弹窗，每个细节都打磨得极其顺手。'
                        },
                        {
                          name: '何俊杰',
                          role: '物联网工程 · 23 级',
                          tag: '容器实训',
                          avatar:
                            'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '连 Linux 容器和数据库实训都能在手机端直接连接云端环境评测，文件树切换和代码高亮体验满分。'
                        },
                        {
                          name: '唐婉婷',
                          role: '智能科学与技术 · 24 级',
                          tag: '空教室查询',
                          avatar:
                            'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=160&q=80',
                          quote:
                            '下课后想找自习室，点开教务空间就能按教学楼查空教室和考试周倒计时，已经安利给整个寝室了！'
                        }
                      ])
                      .map((item, i) => (
                        <div
                          key={`${item.name}-${i}`}
                          className="rounded-[22px] bg-white border border-black/[0.06] shadow-[0_8px_24px_-8px_rgba(16,24,40,0.08)] p-5 flex flex-col justify-between gap-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={item.avatar}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-full object-cover border border-black/[0.08] shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-[14px] font-bold text-[#141416] truncate">
                                  {item.name}
                                </div>
                                <div className="text-[11.5px] text-[#6E6E73] truncate">
                                  {item.role}
                                </div>
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F4F2ED] text-[#3A3A3C] text-[11px] font-semibold shrink-0">
                              {item.tag}
                            </span>
                          </div>
                          <p className="text-[13.5px] text-[#2C2C2E] leading-relaxed">
                            “{item.quote}”
                          </p>
                          <div className="flex items-center justify-between text-[11.5px] text-[#8E8E93]">
                            <span className="text-[#FF9500] tracking-tight">★★★★★</span>
                            <span>实名认证校友</span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 2. 头歌（EduCoder）移动端实训 (CSS selector 1 — with official EduCoder Logo) */}
          <div className="w-full px-2.5 sm:px-5 md:px-7 pt-4 sm:pt-6">
            <motion.section
              id="section-educoder"
              initial={{ opacity: 0, y: 26 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[1240px] mx-auto rounded-[24px] sm:rounded-[34px] bg-white border border-black/[0.06] py-7 sm:py-11 px-4 sm:px-8 md:px-10"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="w-11 h-11 sm:w-13 sm:h-13 rounded-2xl bg-white border border-black/[0.08] shadow-2xs p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={EDUCODER_LOGO_URL}
                      alt="头歌 EduCoder"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-craft-serif text-[21px] sm:text-[32px] font-medium tracking-tight text-[#111215] truncate">
                      头歌（EduCoder）移动端实训
                    </h2>
                    <p className="mt-0.5 text-[12.5px] sm:text-[14.5px] text-[#5E5E63] truncate">
                      抽屉式代码终端 · 8,930 门名校实训 · 自动参考与一键通关
                    </p>
                  </div>
                </div>
              </div>

              <div
                ref={educoderScrollRef}
                onTouchStart={handleCarouselTouchStart}
                onTouchMove={handleCarouselTouchMove}
                onTouchEnd={handleCarouselTouchEnd}
                onTouchCancel={handleCarouselTouchEnd}
                onMouseDown={handleCarouselMouseDown}
                onMouseMove={handleCarouselMouseMove}
                onMouseUp={handleCarouselMouseUpOrLeave}
                onMouseLeave={handleCarouselMouseUpOrLeave}
                style={{ WebkitOverflowScrolling: 'touch' }}
                className={`mt-5 -mx-4 px-4 sm:mx-0 sm:px-0 flex items-start gap-4 sm:gap-6 overflow-x-auto overscroll-x-contain pt-2 pb-2 pr-6 sm:pr-16 no-scrollbar select-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
              >
                {EDUCODER_GALLERY.map((shot, idx) => (
                  <motion.div
                    key={shot.id}
                    whileHover={{ y: -7, scale: 1.015 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                    onClick={() => {
                      if (dragDistance < 8) {
                        setLightboxState({
                          items: EDUCODER_GALLERY,
                          index: idx
                        });
                      }
                    }}
                    className="shrink-0 w-[196px] sm:w-[236px] md:w-[248px] flex flex-col cursor-pointer group"
                  >
                    <div className="rounded-[18px] sm:rounded-[22px] overflow-hidden bg-[#F5F5F7] border border-black/[0.08] shadow-2xs group-hover:shadow-lg transition-shadow">
                      <img
                        src={shot.src}
                        alt={shot.title}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[9/19.5] object-cover object-top pointer-events-none group-hover:scale-[1.02] transition-transform duration-500"
                      />
                    </div>
                    <div className="mt-2.5 px-0.5">
                      <div className="text-[14px] font-bold text-[#141416] group-hover:text-[#0066CC] transition-colors">
                        {shot.title}
                      </div>
                      <div className="text-[12px] text-[#6E6E73] leading-relaxed mt-0.5">
                        {shot.sub}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.section>
          </div>

          {/* 3. 雨课堂与学校校园教务 (CSS selector 2 — with official Yuketang & Campus Logos) */}
          <div className="w-full px-2.5 sm:px-5 md:px-7 pt-4 sm:pt-6">
            <motion.section
              id="section-yuketang"
              initial={{ opacity: 0, y: 26 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[1240px] mx-auto rounded-[24px] sm:rounded-[34px] bg-white border border-black/[0.06] py-7 sm:py-11 px-4 sm:px-8 md:px-10"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="flex items-center -space-x-2 shrink-0">
                    <div className="w-11 h-11 sm:w-13 sm:h-13 rounded-2xl bg-white border border-black/[0.08] shadow-2xs p-1.5 flex items-center justify-center relative z-10 overflow-hidden">
                      <img
                        src={YUKETANG_LOGO_URL}
                        alt="雨课堂"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="w-11 h-11 sm:w-13 sm:h-13 rounded-2xl bg-white border border-black/[0.08] shadow-2xs p-1.5 flex items-center justify-center overflow-hidden">
                      <img
                        src={LOGO_URL}
                        onError={(e) => {
                          if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                            e.currentTarget.src = LOGO_FALLBACK_URL;
                          }
                        }}
                        alt="校园教务"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-craft-serif text-[21px] sm:text-[32px] font-medium tracking-tight text-[#111215] truncate">
                      雨课堂与学校校园教务
                    </h2>
                    <p className="mt-0.5 text-[12.5px] sm:text-[14.5px] text-[#5E5E63] truncate">
                      快速进班 · 百页课件秒开 · 教务课表成绩与超时补交
                    </p>
                  </div>
                </div>
              </div>

              <div
                ref={yuketangScrollRef}
                onTouchStart={handleCarouselTouchStart}
                onTouchMove={handleCarouselTouchMove}
                onTouchEnd={handleCarouselTouchEnd}
                onTouchCancel={handleCarouselTouchEnd}
                onMouseDown={handleCarouselMouseDown}
                onMouseMove={handleCarouselMouseMove}
                onMouseUp={handleCarouselMouseUpOrLeave}
                onMouseLeave={handleCarouselMouseUpOrLeave}
                style={{ WebkitOverflowScrolling: 'touch' }}
                className={`mt-5 -mx-4 px-4 sm:mx-0 sm:px-0 flex items-start gap-4 sm:gap-6 overflow-x-auto overscroll-x-contain pt-2 pb-2 pr-6 sm:pr-16 no-scrollbar select-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
              >
                {YUKETANG_GALLERY.map((shot, idx) => (
                  <motion.div
                    key={shot.id}
                    whileHover={{ y: -7, scale: 1.015 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                    onClick={() => {
                      if (dragDistance < 8) {
                        setLightboxState({
                          items: YUKETANG_GALLERY,
                          index: idx
                        });
                      }
                    }}
                    className="shrink-0 w-[196px] sm:w-[236px] md:w-[248px] flex flex-col cursor-pointer group"
                  >
                    <div className="rounded-[18px] sm:rounded-[22px] overflow-hidden bg-[#F5F5F7] border border-black/[0.08] shadow-2xs group-hover:shadow-lg transition-shadow">
                      <img
                        src={shot.src}
                        alt={shot.title}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[9/19.5] object-cover object-top pointer-events-none group-hover:scale-[1.02] transition-transform duration-500"
                      />
                    </div>
                    <div className="mt-2.5 px-0.5">
                      <div className="text-[14px] font-bold text-[#141416] group-hover:text-[#0066CC] transition-colors">
                        {shot.title}
                      </div>
                      <div className="text-[12px] text-[#6E6E73] leading-relaxed mt-0.5">
                        {shot.sub}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.section>
          </div>

          {/* 4. 生态致谢与支持平台 */}
          <div className="w-full px-2.5 sm:px-5 md:px-7 pt-4 sm:pt-6">
            <section
              id="section-acknowledgement"
              className="w-full max-w-[1240px] mx-auto rounded-[24px] sm:rounded-[34px] bg-white border border-black/[0.06] py-7 sm:py-10 px-4 sm:px-8 md:px-10"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-craft-serif text-[22px] sm:text-[28px] font-medium tracking-tight text-[#111215]">
                  生态致谢
                </h2>
              </div>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {ECOSYSTEM_PLATFORMS.map((platform) => (
                  <a
                    key={platform.id}
                    href={platform.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group rounded-[20px] bg-[#F6F5F1] hover:bg-[#ECEAE3] p-4 sm:p-5 border border-black/[0.05] transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-white border border-black/[0.08] shadow-2xs flex items-center justify-center shrink-0 p-1 overflow-hidden">
                        {platform.icon ? (
                          <img
                            src={platform.icon}
                            alt={platform.name}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <img
                            src={LOGO_URL}
                            alt={platform.name}
                            className="w-full h-full object-contain"
                          />
                        )}
                      </div>
                      <div>
                        <div className="text-[15px] font-bold text-[#141416]">
                          {platform.name}
                        </div>
                        <div className="text-[12.5px] text-[#6E6E73] mt-0.5">
                          {platform.org}
                        </div>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-[#86868B] group-hover:text-[#141416] transition-colors shrink-0" />
                  </a>
                ))}
              </div>
            </section>
          </div>

          {/* 6. MINIMAL FOOTER (No duplicate CTA card) */}
          <footer className="w-full px-4 sm:px-7 py-8">
            <div className="max-w-[1240px] mx-auto pt-4 border-t border-black/[0.08] flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[12px] text-[#6E6E73]">
              <span>© 2026 Cталин · 湘ICP备2025137878号</span>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={openReleasesPage}
                  className="hover:text-[#141416] transition-colors cursor-pointer whitespace-nowrap"
                >
                  更新日志
                </button>
                <span className="text-[#C7C5BE]">·</span>
                <button
                  type="button"
                  onClick={() => openPolicyPage('terms')}
                  className="hover:text-[#141416] transition-colors cursor-pointer whitespace-nowrap"
                >
                  服务条款
                </button>
                <span className="text-[#C7C5BE]">·</span>
                <button
                  type="button"
                  onClick={() => openPolicyPage('privacy')}
                  className="hover:text-[#141416] transition-colors cursor-pointer whitespace-nowrap"
                >
                  隐私政策
                </button>
                <span className="text-[#C7C5BE]">·</span>
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-1 hover:text-[#141416] transition-colors whitespace-nowrap"
                >
                  <img
                    src="https://cdn.simpleicons.org/github/181717"
                    alt="GitHub"
                    className="w-3.5 h-3.5 object-contain opacity-75 group-hover:opacity-100 transition-opacity"
                  />
                  <span>GitHub</span>
                </a>
              </div>
            </div>
          </footer>
        </div>
      ) : (
        /* ==================== PAGE VIEW 1: APPLE WEB APP STORE LIGHT-MODE LAYOUT (QUIZLET REFERENCE) ==================== */
        <div className="min-h-screen w-full bg-white text-[#1C1C1E] selection:bg-[#007AFF] selection:text-white pb-16">
          {/* 1. MINIMAL ICON-ONLY BACK BUTTON (No white top bar, no "返回官网" text, no duplicate "获取" button) */}
          <header className="fixed top-3 left-3 sm:top-4 sm:left-5 z-40 pointer-events-none">
            <div className="flex items-center">
              <button
                type="button"
                onClick={handleTopBack}
                aria-label="返回"
                className="pointer-events-auto w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/15 hover:bg-black/25 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5 -ml-0.5" />
              </button>
            </div>
          </header>

          {/* 2. ROYAL-BLUE MESH GRADIENT HERO BANNER (Exact match to Quizlet Desktop & Mobile App Store header) */}
          <section className="w-full md:px-6 lg:px-8">
            <div className="relative w-full max-w-[1200px] mx-auto overflow-hidden md:rounded-b-[28px] bg-[linear-gradient(135deg,#5E76F8_0%,#3552E8_48%,#1B32B8_100%)] shadow-[0_12px_32px_rgba(27,50,184,0.16)]">
              {/* Soft Ambient Highlight Glow matching Quizlet Banner */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-16 left-[52%] w-[340px] h-[340px] rounded-full bg-white/25 blur-3xl"
              />

              <div className="relative z-10 px-5 sm:px-10 md:px-14 pt-11 pb-7 sm:py-10 md:py-11 flex items-center gap-4 sm:gap-8">
                {/* Large Squircle App Icon */}
                <div className="w-[96px] h-[96px] sm:w-[136px] sm:h-[136px] md:w-[152px] md:h-[152px] rounded-[22px] sm:rounded-[32px] md:rounded-[36px] bg-white shadow-[0_14px_34px_rgba(10,22,80,0.28)] p-2 sm:p-3.5 shrink-0 flex items-center justify-center">
                  <img
                    src={LOGO_URL}
                    onError={(e) => {
                      if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                        e.currentTarget.src = LOGO_FALLBACK_URL;
                      }
                    }}
                    alt="工小湖"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain rounded-[16px] sm:rounded-[22px]"
                  />
                </div>

                {/* Right White Typography & Translucent Pill Action (Clean, non-stacked on mobile) */}
                <div className="min-w-0 flex-1 text-white">
                  <h1 className="text-[22px] sm:text-[30px] md:text-[34px] font-bold tracking-tight text-white leading-tight">
                    工小湖
                  </h1>
                  <p className="mt-1 text-[13.5px] sm:text-[16px] font-medium text-white/95 leading-snug">
                    一个工小湖，让校园生活更简单
                  </p>
                  <p className="mt-0.5 text-[12px] sm:text-[13px] text-white/75">
                    免费 · 全平台支持
                  </p>

                  <div className="mt-3 flex items-center">
                    <button
                      type="button"
                      onClick={() => setGetSheetOpen(true)}
                      className="px-5 py-1.5 rounded-full bg-white/22 hover:bg-white/32 active:scale-95 backdrop-blur-md text-white text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                    >
                      获取
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <main className="max-w-[1200px] mx-auto px-4 sm:px-8">
            {/* 3. BORDERLESS METADATA STRIP (2 Columns on Mobile, 6 Columns on Desktop — Exact Quizlet match) */}
            <section className="py-5 sm:py-6 grid grid-cols-2 md:grid-cols-6 gap-y-4 text-center select-none">
              <a href="#ratings" className="px-2 hover:opacity-80 transition-opacity">
                <div className="text-[11px] font-semibold tracking-wide text-[#8E8E93] uppercase">
                  1,286 评分
                </div>
                <div className="text-[22px] sm:text-[24px] font-bold text-[#48484A] leading-tight mt-0.5">
                  4.9
                </div>
                <div className="text-[11px] text-[#48484A] tracking-tight mt-0.5">
                  ★★★★★
                </div>
              </a>

              <div className="px-2">
                <div className="text-[11px] font-semibold tracking-wide text-[#8E8E93] uppercase">
                  年龄评级
                </div>
                <div className="text-[22px] sm:text-[24px] font-bold text-[#48484A] leading-tight mt-0.5">
                  4+
                </div>
                <div className="text-[11px] text-[#8E8E93] mt-0.5">
                  全平台支持
                </div>
              </div>

              <div className="hidden md:block px-2">
                <div className="text-[11px] font-semibold tracking-wide text-[#8E8E93] uppercase">
                  排行榜
                </div>
                <div className="text-[22px] sm:text-[24px] font-bold text-[#48484A] leading-tight mt-0.5">
                  #1
                </div>
                <div className="text-[11px] text-[#8E8E93] mt-0.5">
                  教育与效率
                </div>
              </div>

              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden md:block px-2 hover:opacity-80 transition-opacity"
              >
                <div className="text-[11px] font-semibold tracking-wide text-[#8E8E93] uppercase">
                  开发者
                </div>
                <div className="mt-1 flex items-center justify-center text-[#48484A]">
                  <User className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="text-[11px] text-[#8E8E93] mt-1 truncate">
                  StalinDev54
                </div>
              </a>

              <div className="hidden md:block px-2">
                <div className="text-[11px] font-semibold tracking-wide text-[#8E8E93] uppercase">
                  语言
                </div>
                <div className="text-[22px] sm:text-[24px] font-bold text-[#48484A] leading-tight mt-0.5">
                  ZH
                </div>
                <div className="text-[11px] text-[#8E8E93] mt-0.5">
                  简体中文
                </div>
              </div>

              <div className="hidden md:block px-2">
                <div className="text-[11px] font-semibold tracking-wide text-[#8E8E93] uppercase">
                  大小
                </div>
                <div className="text-[22px] sm:text-[24px] font-bold text-[#48484A] leading-tight mt-0.5">
                  15.5
                </div>
                <div className="text-[11px] text-[#8E8E93] mt-0.5">
                  MB
                </div>
              </div>
            </section>

            {/* 4. TALL ROUNDED POSTER CARDS (2 visible on Mobile, 5 visible across Desktop matching Quizlet) */}
            <section className="pb-6 border-b border-[#E5E5EA]">
              <div
                ref={scrollRef}
                onTouchStart={handleCarouselTouchStart}
                onTouchMove={handleCarouselTouchMove}
                onTouchEnd={handleCarouselTouchEnd}
                onTouchCancel={handleCarouselTouchEnd}
                onMouseDown={handleCarouselMouseDown}
                onMouseMove={handleCarouselMouseMove}
                onMouseUp={handleCarouselMouseUpOrLeave}
                onMouseLeave={handleCarouselMouseUpOrLeave}
                style={{ WebkitOverflowScrolling: 'touch' }}
                className={`-mx-4 px-4 sm:mx-0 sm:px-0 flex lg:grid lg:grid-cols-5 items-stretch gap-3 sm:gap-4 overflow-x-auto lg:overflow-visible overscroll-x-contain pb-1 no-scrollbar select-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab lg:cursor-default'
                  }`}
              >
                {APP_STORE_POSTERS.map((poster, idx) => (
                  <div
                    key={poster.id}
                    onClick={() => {
                      if (dragDistance < 8) {
                        setLightboxState({
                          items: APP_STORE_POSTERS,
                          index: idx
                        });
                      }
                    }}
                    className={`shrink-0 w-[43vw] max-w-[196px] sm:w-[216px] lg:w-full lg:max-w-none rounded-[22px] sm:rounded-[26px] overflow-hidden pt-4 sm:pt-5 px-3 sm:px-4 pb-0 flex flex-col justify-between cursor-pointer group shadow-xs border border-black/[0.06] ${poster.bgClass}`}
                  >
                    <div className="text-center">
                      <h3
                        className={`font-craft-serif text-[15.5px] sm:text-[18.5px] font-medium leading-[1.25] tracking-tight ${poster.textClass}`}
                      >
                        <span>{poster.headlineTop}</span>
                        <br />
                        <span className={poster.accentClass}>
                          {poster.headlineAccent}
                        </span>
                        {poster.headlineBottom && (
                          <>
                            <br />
                            <span>{poster.headlineBottom}</span>
                          </>
                        )}
                      </h3>
                    </div>

                    <div className="mt-3 sm:mt-4 mx-auto w-[92%] rounded-t-[16px] sm:rounded-t-[22px] bg-[#141416] p-[3.5px] sm:p-[4.5px] pb-0 shadow-md border-t border-x border-white/20">
                      <div className="relative rounded-t-[13px] sm:rounded-t-[18px] overflow-hidden bg-black">
                        <img
                          src={poster.src}
                          alt={poster.title}
                          draggable={false}
                          referrerPolicy="no-referrer"
                          className="w-full aspect-[9/16.5] object-cover object-top group-hover:scale-[1.015] transition-transform duration-300 pointer-events-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Device Compatibility Strip & Editorial Description (Exact match to Quizlet below posters) */}
              <div className="mt-5 pt-3 border-t border-[#E5E5EA]">
                <button
                  type="button"
                  onClick={() => setGetSheetOpen(true)}
                  className="w-full flex items-center justify-between text-left text-[12.5px] sm:text-[13px] font-medium text-[#636366] hover:text-[#1C1C1E] transition-colors cursor-pointer"
                >
                  <span>微信小程序、iPhone、iPad、Android</span>
                  <ChevronRight className="w-4 h-4 text-[#8E8E93] shrink-0" />
                </button>

                <div className="mt-3 pt-4 border-t border-[#E5E5EA] space-y-2.5 text-[13.5px] sm:text-[14px] text-[#3A3A3C] leading-relaxed max-w-[780px]">
                  <p>
                    无论你正在准备期末考试、查看日常课表、参与雨课堂随堂互动，还是完成头歌实践教学关卡，工小湖都能将繁杂的校园系统整合为顺畅的一体化体验。
                  </p>
                  <p className="text-[#636366]">
                    支持离线课表秒开、成绩学分自动核算、雨课堂快速进班与随堂参考、以及头歌 8,930 门动手实训参考，免费开始使用。
                  </p>
                </div>
              </div>
            </section>

            {/* 5. 新内容 (WHAT'S NEW — Side-by-side paragraph + version right column matching Attachment 4) */}
            <section className="py-6 border-b border-[#E5E5EA]">
              <button
                type="button"
                onClick={openReleasesPage}
                className="inline-flex items-center gap-1 text-[19px] sm:text-[21px] font-bold tracking-tight text-[#1C1C1E] hover:text-[#007AFF] transition-colors cursor-pointer"
              >
                <span>新内容</span>
                <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
              </button>

              <div className="mt-3 flex items-start justify-between gap-4 sm:gap-8">
                <div className="flex-1 text-[13.5px] sm:text-[14.5px] text-[#3A3A3C] leading-relaxed">
                  <p>
                    感谢所有使用工小湖并分享反馈的同学！本次更新持续完善日常课堂与实训体验：新增雨课堂随堂自动参考（支持深度 / 快速双模式）、课堂课件一键导出与错题重练、头歌实训自动审题思路参考与长按一键自动通关，以及手机号验证码快捷登录等多项改进与修复。
                  </p>
                  <button
                    type="button"
                    onClick={openReleasesPage}
                    className="mt-1.5 text-[13.5px] font-semibold text-[#007AFF] hover:underline cursor-pointer"
                  >
                    更多
                  </button>
                </div>

                <div className="shrink-0 text-right text-[12.5px] sm:text-[13px] text-[#8E8E93] font-mono space-y-0.5">
                  <div>版本 {latestVersionNum}</div>
                  <div>{latestRelease.date || '最新'}</div>
                </div>
              </div>
            </section>

            {/* 6. 评分与评论 (RATINGS & REVIEWS) */}
            <section id="ratings" className="py-6 border-b border-[#E5E5EA] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[19px] sm:text-[21px] font-bold tracking-tight text-[#1C1C1E] inline-flex items-center gap-1">
                  <span>评分与评论</span>
                  <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
                </h2>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
                <div className="lg:col-span-4">
                  <div className="flex items-center justify-between gap-5">
                    <div className="text-center shrink-0">
                      <div className="text-[46px] sm:text-[52px] font-extrabold tracking-tight text-[#1C1C1E] leading-none font-mono tabular-nums">
                        4.9
                      </div>
                      <div className="text-[12px] font-semibold text-[#8E8E93] mt-1">
                        满分 5 分
                      </div>
                    </div>

                    <div className="flex-1 space-y-1">
                      {[
                        { stars: 5, pct: '92%' },
                        { stars: 4, pct: '6%' },
                        { stars: 3, pct: '2%' },
                        { stars: 2, pct: '0%' },
                        { stars: 1, pct: '0%' }
                      ].map((row) => (
                        <div key={row.stars} className="flex items-center gap-2">
                          <div className="w-13 text-right text-[9px] text-[#8E8E93] tracking-tighter leading-none shrink-0">
                            {'★'.repeat(row.stars)}
                          </div>
                          <div className="flex-1 h-1.5 rounded-full bg-[#E5E5EA] overflow-hidden">
                            <div
                              className="h-full bg-[#3A3A3C] rounded-full"
                              style={{ width: row.pct }}
                            />
                          </div>
                        </div>
                      ))}
                      <div className="text-right text-[12px] text-[#8E8E93] pt-1 font-mono tabular-nums">
                        1,286 个评分
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8 flex md:grid md:grid-cols-3 items-stretch gap-3 overflow-x-auto md:overflow-visible pb-1 md:pb-0 no-scrollbar snap-x snap-mandatory md:snap-none">
                  {REVIEWS.map((rev) => (
                    <div
                      key={rev.id}
                      className="snap-start shrink-0 w-[264px] sm:w-[290px] md:w-full bg-[#F5F5F7] rounded-[18px] p-4 flex flex-col justify-between space-y-2 border border-black/[0.04]"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-[14px] font-bold text-[#1C1C1E] line-clamp-1">
                            {rev.title}
                          </h3>
                          <span className="text-[12px] text-[#8E8E93] whitespace-nowrap shrink-0">
                            {rev.date}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[12px]">
                          <span className="text-[#FF9500] tracking-tighter">
                            {'★'.repeat(rev.rating)}
                          </span>
                          <span className="text-[#8E8E93] truncate max-w-[120px]">
                            {rev.author}
                          </span>
                        </div>

                        <p className="text-[13px] text-[#3A3A3C] leading-relaxed line-clamp-4 pt-0.5">
                          {rev.content}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 7. 应用隐私 (APP PRIVACY CARD — Exact structure of Attachment 4 bottom in clean Light Mode) */}
            <section className="py-6 border-b border-[#E5E5EA] space-y-4">
              <button
                type="button"
                onClick={() => openPolicyPage('privacy')}
                className="inline-flex items-center gap-1 text-[19px] sm:text-[21px] font-bold tracking-tight text-[#1C1C1E] hover:text-[#007AFF] transition-colors cursor-pointer"
              >
                <span>应用隐私</span>
                <ChevronRight className="w-5 h-5 text-[#8E8E93]" />
              </button>

              <p className="text-[13.5px] sm:text-[14px] text-[#3A3A3C] leading-relaxed">
                开发者 <strong className="font-semibold text-[#1C1C1E]">工小湖技术研发团队</strong> 表示，该应用的隐私实践遵循端侧本地沙盒解析与官方直连原则。欲了解更多信息，请参阅{' '}
                <button
                  type="button"
                  onClick={() => openPolicyPage('privacy')}
                  className="text-[#007AFF] hover:underline cursor-pointer font-medium"
                >
                  开发者的隐私政策
                </button>
                。
              </p>

              <div className="rounded-[22px] bg-[#F5F5F7] border border-black/[0.05] p-5 sm:p-7 max-w-[560px]">
                <div className="flex flex-col items-center text-center">
                  <div className="w-10 h-10 rounded-full bg-[#007AFF]/12 text-[#007AFF] flex items-center justify-center">
                    <User className="w-5 h-5" />
                  </div>
                  <h3 className="mt-2.5 text-[16px] font-bold text-[#1C1C1E]">
                    端侧安全与数据脱敏
                  </h3>
                  <p className="mt-1 text-[12.5px] text-[#636366]">
                    以下数据仅驻留本地设备沙盒或经端侧实时脱敏处理：
                  </p>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-y-3.5 gap-x-4 text-[13px] sm:text-[13.5px] text-[#1C1C1E] font-medium">
                  <div className="flex items-center gap-2.5">
                    <GraduationCap className="w-4 h-4 text-[#636366] shrink-0" />
                    <span className="truncate">教务凭证直连</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Calendar className="w-4 h-4 text-[#636366] shrink-0" />
                    <span className="truncate">课表本地加密</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <BookOpen className="w-4 h-4 text-[#636366] shrink-0" />
                    <span className="truncate">课件本地导出</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-[#636366] shrink-0" />
                    <span className="truncate">参考实时脱敏</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-[#636366] shrink-0" />
                    <span className="truncate">多号沙盒隔离</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-[#636366] shrink-0" />
                    <span className="truncate">支持一键抹除</span>
                  </div>
                </div>
              </div>
            </section>

            {/* 8. 极简页脚 */}
            <section className="py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-[#8E8E93]">
              <span>© 2026 Cталин · 湘ICP备2025137878号</span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openPolicyPage('terms')}
                  className="text-[#636366] hover:text-[#007AFF] transition-colors cursor-pointer"
                >
                  服务条款
                </button>
                <span className="text-[#D1D1D6]">·</span>
                <button
                  type="button"
                  onClick={() => openPolicyPage('privacy')}
                  className="text-[#636366] hover:text-[#007AFF] transition-colors cursor-pointer"
                >
                  隐私政策
                </button>
              </div>
            </section>
          </main>
        </div>
      )}

      {/* ==================== ULTRA-CLEAN iOS "获取" SHEET ==================== */}
      {getSheetOpen && (
        <div
          onClick={() => setGetSheetOpen(false)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-[26px] sm:rounded-[26px] max-w-[380px] w-full p-6 pb-8 sm:pb-6 space-y-5 shadow-2xl"
          >
            <div className="w-9 h-1 rounded-full bg-[#D1D1D6] mx-auto -mt-2 mb-1 sm:hidden" />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src={LOGO_URL}
                  onError={(e) => {
                    if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                      e.currentTarget.src = LOGO_FALLBACK_URL;
                    }
                  }}
                  alt="工小湖"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-xl border border-black/[0.08] object-contain p-0.5 shrink-0"
                />
                <span className="text-[16px] font-bold text-[#1C1C1E]">
                  获取工小湖
                </span>
              </div>
              <button
                onClick={() => setGetSheetOpen(false)}
                className="w-7 h-7 rounded-full bg-[#F2F2F7] flex items-center justify-center text-[#8E8E93] shrink-0 cursor-pointer"
                aria-label="关闭"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-1 flex flex-col items-center text-center space-y-2">
              <img
                src="/blog-assets/qrcode_clean.png"
                alt="微信小程序码"
                referrerPolicy="no-referrer"
                className="w-40 h-40 rounded-2xl border border-black/[0.06] p-2 bg-white"
              />
              <span className="text-[12px] text-[#8E8E93]">
                微信扫一扫，立即使用小程序
              </span>
            </div>

            <div className="border-t border-[#E5E5EA] divide-y divide-[#E5E5EA] text-[14px]">
              <div className="py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-[#1C1C1E] truncate">
                    iOS 客户端（TestFlight）
                  </div>
                  <div className="text-[12px] text-[#8E8E93] truncate">
                    限时 10,000 名用户体验
                  </div>
                </div>
                <a
                  href={IOS_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-1.5 rounded-full bg-[#F2F2F7] hover:bg-[#E5E5EA] text-[#007AFF] text-[13px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  获取
                </a>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-[#1C1C1E] truncate">
                    Android 客户端
                  </div>
                  <div className="text-[12px] text-[#8E8E93] truncate">
                    {latestVersion} · {latestApkAsset ? latestApkAsset.size : '15.5 MB'}
                  </div>
                </div>
                <a
                  href={ANDROID_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-1.5 rounded-full bg-[#F2F2F7] hover:bg-[#E5E5EA] text-[#007AFF] text-[13px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  获取
                </a>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-[#1C1C1E] truncate flex items-center gap-1.5">
                    <span>工小湖 Pro 会员</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#141416] text-[#F3C677] text-[10px] font-bold">
                      PRO
                    </span>
                  </div>
                  <div className="text-[12px] text-[#8E8E93] truncate">
                    随堂参考不限次 · 实训自动通关
                  </div>
                </div>
                <a
                  href={PRO_SHOP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-1.5 rounded-full bg-[#141416] hover:bg-[#27272B] text-[#F3C677] text-[13px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  获取
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== APPLE macOS / iOS FROSTED GLASS QUICK-LOOK LIGHTBOX ==================== */}
      <AnimatePresence>
        {activeLightbox && lightboxState && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={() => setLightboxState(null)}
            className="fixed inset-0 z-50 bg-[#08080C]/80 backdrop-blur-2xl flex flex-col items-center justify-between p-4 sm:p-7 select-none overflow-hidden"
          >
            {/* Ambient Gaussian Blur Splash behind Lightbox Stage */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
            >
              <div className="w-[360px] h-[360px] sm:w-[540px] sm:h-[540px] rounded-full bg-gradient-to-tr from-[#007AFF]/25 via-[#32ADE6]/20 to-[#5856D6]/25 blur-[110px]" />
            </div>

            {/* Top Floating Minimal Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full max-w-[1040px] flex items-center justify-between"
            >
              <div className="px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-xl border border-white/15 text-white/90 text-[12.5px] font-mono tabular-nums">
                {lightboxState.index + 1} / {lightboxState.items.length}
              </div>

              <button
                type="button"
                onClick={() => setLightboxState(null)}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/12 hover:bg-white/22 backdrop-blur-xl border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
                aria-label="关闭预览"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Center Frameless iPhone Screenshot Stage (Click Left/Right Half to Switch) */}
            <div
              onClick={(e) => {
                e.stopPropagation();
                const len = lightboxState.items.length;
                if (len <= 1) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const clickX = e.clientX - rect.left;
                if (clickX < rect.width / 2) {
                  setLightboxState((prev) =>
                    prev ? { ...prev, index: (prev.index - 1 + len) % len } : null
                  );
                } else {
                  setLightboxState((prev) =>
                    prev ? { ...prev, index: (prev.index + 1) % len } : null
                  );
                }
              }}
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartXRef.current === null) return;
                const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                const diff = endX - touchStartXRef.current;
                const len = lightboxState.items.length;
                if (Math.abs(diff) > 36 && len > 1) {
                  if (diff > 0) {
                    setLightboxState((prev) =>
                      prev ? { ...prev, index: (prev.index - 1 + len) % len } : null
                    );
                  } else {
                    setLightboxState((prev) =>
                      prev ? { ...prev, index: (prev.index + 1) % len } : null
                    );
                  }
                }
                touchStartXRef.current = null;
              }}
              className="relative z-10 my-auto flex items-center justify-center cursor-pointer"
              title="点击图片左半侧切换上一张，右半侧切换下一张"
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={activeLightbox.src}
                  src={activeLightbox.src}
                  alt={activeLightbox.title}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  initial={{ opacity: 0, scale: 0.94, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -8 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className="max-h-[70vh] sm:max-h-[75vh] w-auto rounded-[24px] sm:rounded-[32px] shadow-[0_32px_90px_-12px_rgba(0,0,0,0.75)] ring-1 ring-white/20 object-contain"
                />
              </AnimatePresence>
            </div>

            {/* Bottom Floating iOS Frosted Glass Caption & Dot Switcher Dock */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full max-w-lg rounded-[22px] bg-white/10 backdrop-blur-2xl border border-white/15 px-5 py-3.5 text-center shadow-2xl"
            >
              <div className="text-[14.5px] sm:text-[15.5px] font-semibold text-white truncate">
                {activeLightbox.title}
              </div>
              {activeLightbox.sub && (
                <div className="mt-0.5 text-[12px] sm:text-[13px] text-white/70 truncate">
                  {activeLightbox.sub}
                </div>
              )}

              {lightboxState.items.length > 1 && (
                <div className="mt-2.5 flex items-center justify-center gap-1.5">
                  {lightboxState.items.map((item, dotIdx) => {
                    const isCurrent = dotIdx === lightboxState.index;
                    return (
                      <button
                        key={item.src + dotIdx}
                        type="button"
                        onClick={() =>
                          setLightboxState((prev) =>
                            prev ? { ...prev, index: dotIdx } : null
                          )
                        }
                        aria-label={`切换到第 ${dotIdx + 1} 张`}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${isCurrent
                            ? 'w-6 bg-white'
                            : 'w-1.5 bg-white/35 hover:bg-white/60'
                          }`}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch() {
    try {
      localStorage.removeItem(RELEASES_CACHE_KEY);
    } catch {
      // ignore
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-white text-[#1C1C1E] flex flex-col items-center justify-center p-6 text-center space-y-4">
          <img
            src={LOGO_URL}
            onError={(e) => {
              if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                e.currentTarget.src = LOGO_FALLBACK_URL;
              }
            }}
            alt="工小湖"
            className="w-16 h-16 rounded-2xl border border-black/[0.08] p-1 bg-white"
          />
          <h1 className="text-lg font-bold">工小湖</h1>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              window.location.href = window.location.pathname;
            }}
            className="px-5 py-2 rounded-full bg-[#007AFF] text-white text-sm font-semibold cursor-pointer"
          >
            重新加载页面
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppContent />
    </AppErrorBoundary>
  );
}

