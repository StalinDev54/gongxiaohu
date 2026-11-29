import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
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

type PageView = 'landing' | 'store' | 'releases' | 'terms' | 'privacy';

const LOGO_URL = 'https://wework.qpic.cn/wwpic3az/121013_b5N-cfkWQ6CtmCI_1792308181/0';
const LOGO_FALLBACK_URL = '/blog-assets/logo_official.png';
const GITHUB_REPO = 'StalinDev54/gongxiaohu';
const GITHUB_URL = `https://github.com/${GITHUB_REPO}`;
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases`;
const ANDROID_DOWNLOAD_URL = 'https://pan.quark.cn/s/236c3ee4c001#/list/share';
const IOS_DOWNLOAD_URL = 'https://testflight.apple.com/join/NFbV8uzn';
const RELEASES_CACHE_KEY = 'gxh_github_releases_cache_v1';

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

const REVIEWS: ReviewItem[] = [
  {
    id: 'r1',
    title: '一个工小湖装下所有繁杂，上课太省心了',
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

const ECOSYSTEM_PLATFORMS = [
  {
    id: 'yuketang',
    name: '雨课堂 Yuketang',
    org: '清华大学 · 学堂在线智慧教学平台',
    desc: '快速进班、百页课件丝滑预览与导出、随堂测验独立分栏与超时补答协同。',
    url: 'https://www.yuketang.cn',
    domain: 'yuketang.cn',
    icon: '/blog-assets/icon_yuketang.ico'
  },
  {
    id: 'educoder',
    name: '头歌 EduCoder',
    org: '国防科技大学 · 实践教学与开源创新平台',
    desc: '8,930+ 动手实训项目、顶尖名校开放课、抽屉式移动代码终端与云端容器评测。',
    url: 'https://www.educoder.net',
    domain: 'educoder.net',
    icon: '/blog-assets/icon_educoder.png'
  }
];

function getInitialView(): PageView {
  try {
    const params = new URLSearchParams(window.location.search);
    const queryTab = (params.get('tab') || params.get('type') || '').toLowerCase();
    if (queryTab === 'terms') return 'terms';
    if (queryTab === 'privacy') return 'privacy';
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

  // Modals
  const [getSheetOpen, setGetSheetOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  // Clean up any leftover #privacy / #terms / #releases URL hash on mount so refresh always shows Landing page
  useEffect(() => {
    try {
      const hash = window.location.hash.replace('#', '').toLowerCase();
      if (
        hash === 'privacy' ||
        hash === 'terms' ||
        hash === 'releases' ||
        hash === 'changelog' ||
        hash === 'store'
      ) {
        window.history.replaceState(
          { pageView: 'landing' },
          '',
          window.location.pathname + window.location.search
        );
      }
    } catch {
      // ignore
    }

    const onPopState = (e: PopStateEvent) => {
      const stateView = e.state?.pageView as PageView | undefined;
      if (
        stateView === 'landing' ||
        stateView === 'store' ||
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
      window.history.pushState(
        { pageView: 'store' },
        '',
        window.location.pathname + window.location.search
      );
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLandingPage = () => {
    previousMainViewRef.current = 'landing';
    setPageView('landing');
    try {
      window.history.pushState(
        { pageView: 'landing' },
        '',
        window.location.pathname + window.location.search
      );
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
      window.history.pushState(
        { pageView: 'releases' },
        '',
        window.location.pathname + window.location.search
      );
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
      window.history.pushState(
        { pageView: tab },
        '',
        window.location.pathname + window.location.search
      );
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeSubPage = () => {
    const target = previousMainViewRef.current || 'landing';
    setPageView(target);
    try {
      window.history.pushState(
        { pageView: target },
        '',
        window.location.pathname
      );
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
      {/* ==================== STICKY COMPACT HEADER ON SCROLL (STORE PAGE ONLY) ==================== */}
      {pageView === 'store' && (
        <div
          className={`fixed top-0 inset-x-0 z-40 bg-white/90 backdrop-blur-md border-b border-[#E5E5EA] transition-all duration-200 ${
            showStickyBar
              ? 'translate-y-0 opacity-100'
              : '-translate-y-full opacity-0 pointer-events-none'
          }`}
        >
          <div className="w-full px-4 sm:px-6 md:px-8 h-13 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={LOGO_URL}
                onError={(e) => {
                  if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                    e.currentTarget.src = LOGO_FALLBACK_URL;
                  }
                }}
                alt="工小湖"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg border border-black/[0.08] object-contain p-0.5 bg-white shrink-0"
              />
              <span className="text-[15px] font-bold text-[#1C1C1E] truncate">
                工小湖
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-8 h-8 rounded-full bg-[#F2F2F7] hover:bg-[#E5E5EA] flex items-center justify-center text-[#1C1C1E] transition-colors shrink-0"
                title="GitHub 仓库"
              >
                <Github className="w-4 h-4" />
              </a>
              <button
                onClick={() => setGetSheetOpen(true)}
                className="px-5 py-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066CC] active:scale-95 text-white text-[13px] font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                获取
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 1. TOP APP STORE ARTWORK BANNER (STORE PAGE ONLY) ==================== */}
      {pageView === 'store' && (
        <div className="relative w-full h-[156px] sm:h-[184px] md:h-[204px] bg-gradient-to-b from-[#DCE0E6] via-[#E8EBF0] to-[#F5F6F8] overflow-hidden select-none">
          <BookOpen className="w-6 h-6 text-[#8E939E]/20 absolute top-6 left-[12%] -rotate-12" />
          <GraduationCap className="w-7 h-7 text-[#8E939E]/20 absolute top-8 right-[14%] rotate-12" />
          <Calendar className="w-6 h-6 text-[#8E939E]/20 absolute bottom-7 left-[22%] rotate-6" />
          <FileText className="w-6 h-6 text-[#8E939E]/20 absolute bottom-8 right-[18%] -rotate-6" />
          <Sparkles className="w-5 h-5 text-[#8E939E]/20 absolute top-1/3 left-[48%]" />

          <div className="w-full px-4 sm:px-6 md:px-8 pt-3.5 sm:pt-4 flex items-center justify-between relative z-10">
            <button
              type="button"
              onClick={handleTopBack}
              className="w-9 h-9 rounded-full bg-white/80 backdrop-blur-md border border-black/[0.05] flex items-center justify-center text-[#1C1C1E] hover:bg-white transition-colors cursor-pointer"
              title="返回"
              aria-label="返回上一页"
            >
              <ChevronLeft className="w-5 h-5 -ml-0.5" />
            </button>

            <div className="flex items-center gap-2">
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 rounded-full bg-white/80 backdrop-blur-md border border-black/[0.05] flex items-center justify-center text-[#1C1C1E] hover:bg-white transition-colors"
                title="GitHub"
              >
                <Github className="w-4 h-4" />
              </a>
              <button
                onClick={handleShare}
                className="w-9 h-9 rounded-full bg-white/80 backdrop-blur-md border border-black/[0.05] flex items-center justify-center text-[#1C1C1E] hover:bg-white transition-colors cursor-pointer"
                title="复制链接"
              >
                {copiedLink ? (
                  <Check className="w-4 h-4 text-[#007AFF]" />
                ) : (
                  <Share className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="absolute inset-0 flex items-center justify-center pointer-events-none pt-2">
            <div className="flex items-center gap-2.5 sm:gap-3 opacity-40">
              <img
                src={LOGO_URL}
                onError={(e) => {
                  if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                    e.currentTarget.src = LOGO_FALLBACK_URL;
                  }
                }}
                alt=""
                referrerPolicy="no-referrer"
                className="w-9 h-9 sm:w-11 sm:h-11 rounded-full object-contain grayscale contrast-125"
              />
              <span className="text-xl sm:text-2xl md:text-3xl font-light tracking-wide text-[#5C6068]">
                GongXiaoHu
              </span>
            </div>
          </div>
        </div>
      )}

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
                  className={`px-3.5 sm:px-4 py-1.5 rounded-[7px] text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    pageView === 'terms'
                      ? 'bg-white text-[#1C1C1E] shadow-xs'
                      : 'text-[#636366] hover:text-[#1C1C1E]'
                  }`}
                >
                  服务条款
                </button>
                <button
                  type="button"
                  onClick={() => openPolicyPage('privacy')}
                  className={`px-3.5 sm:px-4 py-1.5 rounded-[7px] text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    pageView === 'privacy'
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
                    className={`w-3.5 h-3.5 ${
                      isSyncingReleases ? 'animate-spin' : ''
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
                                  className={`space-y-1.5 sm:space-y-2 ${
                                    relSections.length === 1 ? 'md:col-span-2' : ''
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
      ) : pageView === 'landing' ? (
        /* ==================== PAGE VIEW 0: ULTRA-MINIMALIST APPLE / iOS OFFICIAL WEBSITE LANDING PAGE ==================== */
        <div className="min-h-screen w-full bg-white text-[#1D1D1F]">
          {/* Apple Global Nav Style Top Bar (Strict 3-Zone Contract) */}
          <header className="sticky top-0 z-40 h-12 bg-white/85 backdrop-blur-xl border-b border-black/[0.06]">
            <div className="max-w-[1040px] mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-3 sm:gap-8">
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="flex items-center gap-2 whitespace-nowrap shrink-0"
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
                  className="w-6 h-6 rounded-md border border-black/[0.08] object-contain p-0.5 bg-white shrink-0"
                />
                <span className="text-[16px] font-bold tracking-tight text-[#1D1D1F]">
                  工小湖
                </span>
              </a>

              <nav className="hidden md:flex items-center gap-7 text-[12.5px] font-medium text-[#1D1D1F]/75">
                <button
                  type="button"
                  onClick={() => scrollToSection('section-academic')}
                  className="hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  校园教务与全场景
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('section-educoder')}
                  className="hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  头歌实训
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('section-yuketang')}
                  className="hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  雨课堂
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('section-acknowledgement')}
                  className="hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  生态致谢
                </button>
                <button
                  type="button"
                  onClick={openReleasesPage}
                  className="hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  更新记录
                </button>
              </nav>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[12px] font-semibold border border-black/[0.06] transition-colors whitespace-nowrap shrink-0"
                  title="在 GitHub 上点亮星标"
                >
                  <Star className="w-3.5 h-3.5 text-[#FF9500] fill-[#FF9500]" />
                  <span>星标</span>
                </a>
                <button
                  type="button"
                  onClick={openStorePage}
                  className="px-3.5 py-1 rounded-full bg-[#0071E3] hover:bg-[#0077ED] active:scale-95 text-white text-[12px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  获取
                </button>
              </div>
            </div>
          </header>

          {/* 1. APPLE iOS FLUID GAUSSIAN BLUR COLOR SPLASH HERO */}
          <section
            onMouseMove={handleHeroPointerMove}
            onClick={() => setSplashBurst((c) => c + 1)}
            className="relative w-full overflow-hidden bg-[#FBFBFD] pt-12 pb-12 sm:pt-20 sm:pb-20 border-b border-black/[0.05]"
          >
            {/* ==================== DYNAMIC GAUSSIAN BLUR COLOR SPLASH CANVAS (高斯模糊流体泼溅动画层) ==================== */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden select-none"
            >
              {/* Primary iOS Sapphire Blue Splash */}
              <motion.div
                animate={{
                  x: ['-12%', '16%', '-6%', '-12%'],
                  y: ['-8%', '14%', '-12%', '-8%'],
                  scale: [1, 1.24, 0.92, 1],
                  rotate: [0, 45, -30, 0]
                }}
                transition={{
                  duration: 14,
                  repeat: Infinity,
                  ease: 'easeInOut'
                }}
                className="absolute -top-20 left-[12%] sm:left-[18%] w-[260px] h-[260px] sm:w-[440px] sm:h-[440px] rounded-full bg-gradient-to-tr from-[#007AFF]/45 via-[#32ADE6]/40 to-[#5AC8FA]/30 blur-[72px] sm:blur-[110px] mix-blend-multiply"
              />

              {/* Secondary iOS Indigo / Violet Splash */}
              <motion.div
                animate={{
                  x: ['14%', '-18%', '8%', '14%'],
                  y: ['6%', '-14%', '12%', '6%'],
                  scale: [1.1, 0.88, 1.22, 1.1],
                  rotate: [0, -60, 35, 0]
                }}
                transition={{
                  duration: 16,
                  repeat: Infinity,
                  ease: 'easeInOut'
                }}
                className="absolute -top-10 right-[10%] sm:right-[16%] w-[250px] h-[250px] sm:w-[420px] sm:h-[420px] rounded-full bg-gradient-to-bl from-[#5856D6]/40 via-[#AF52DE]/30 to-[#007AFF]/35 blur-[76px] sm:blur-[115px] mix-blend-multiply"
              />

              {/* Tertiary iOS Warm Coral / Cyan Splash */}
              <motion.div
                animate={{
                  x: ['-8%', '12%', '-14%', '-8%'],
                  y: ['12%', '-10%', '6%', '12%'],
                  scale: [0.95, 1.28, 1.04, 0.95]
                }}
                transition={{
                  duration: 13,
                  repeat: Infinity,
                  ease: 'easeInOut'
                }}
                className="absolute bottom-[-40px] left-1/2 -translate-x-1/2 w-[280px] h-[220px] sm:w-[520px] sm:h-[340px] rounded-full bg-gradient-to-r from-[#32ADE6]/35 via-[#FF9500]/25 to-[#FF2D55]/25 blur-[80px] sm:blur-[120px] mix-blend-multiply"
              />

              {/* Interactive Pointer-Tracking Gaussian Splash Orb */}
              <motion.div
                animate={{
                  left: `${splashPos.x}%`,
                  top: `${splashPos.y}%`,
                  scale: splashBurst % 2 === 0 ? 1 : 1.32
                }}
                transition={{
                  type: 'spring',
                  stiffness: 90,
                  damping: 22
                }}
                className="hidden sm:block absolute -translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] rounded-full bg-gradient-to-br from-[#007AFF]/35 via-[#32ADE6]/30 to-[#5856D6]/30 blur-[95px]"
              />

              {/* Ultra-Fine iOS Frosted Glass Diffuser Plane */}
              <div className="absolute inset-0 bg-white/35 backdrop-blur-[2px]" />
            </div>

            <div className="relative max-w-[1040px] mx-auto px-4 sm:px-6 text-center">
              <div className="max-w-2xl mx-auto flex flex-col items-center">
                {/* Floating iOS Frosted Squircle App Icon with Liquid Splash Halo */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.72, y: 18 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  whileHover={{ scale: 1.07, y: -4 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 340, damping: 22 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    openStorePage();
                  }}
                  className="relative cursor-pointer group"
                >
                  {/* Animated Gaussian Splash Halo directly behind Icon */}
                  <motion.div
                    animate={{
                      scale: [1, 1.18, 1],
                      rotate: [0, 180, 360]
                    }}
                    transition={{
                      duration: 10,
                      repeat: Infinity,
                      ease: 'linear'
                    }}
                    className="absolute -inset-3 rounded-[28px] bg-gradient-to-tr from-[#007AFF]/50 via-[#32ADE6]/45 to-[#5856D6]/45 blur-xl opacity-80 group-hover:opacity-100 transition-opacity"
                  />
                  <div className="relative w-18 h-18 sm:w-22 sm:h-22 rounded-[22px] sm:rounded-[26px] bg-white/85 backdrop-blur-2xl border border-white/90 shadow-[0_20px_50px_-10px_rgba(0,113,227,0.32)] p-2 flex items-center justify-center">
                    <img
                      src={LOGO_URL}
                      onError={(e) => {
                        if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                          e.currentTarget.src = LOGO_FALLBACK_URL;
                        }
                      }}
                      alt="工小湖"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain rounded-[16px] sm:rounded-[18px]"
                    />
                  </div>
                </motion.div>

                {/* Pure iOS Editorial Headline */}
                <motion.h1
                  initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.06 }}
                  className="mt-6 text-[30px] sm:text-[48px] md:text-[56px] font-bold tracking-tight text-[#1D1D1F] leading-[1.1]"
                >
                  一个工小湖，装下所有繁杂。
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.12 }}
                  className="mt-3.5 text-[14.5px] sm:text-[17px] text-[#515154] leading-relaxed max-w-xl mx-auto font-normal"
                >
                  贯通高校校园教务、雨课堂与头歌（EduCoder）。课表绩点、考程日历、快速进班与 8,930 门名校实训一屏统揽，促进教育公平。
                </motion.p>

                {/* Frosted Glass Action Bar */}
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1], delay: 0.18 }}
                  onClick={(e) => e.stopPropagation()}
                  className="mt-6 flex flex-wrap items-center justify-center gap-3 sm:gap-4"
                >
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03, y: -1 }}
                    whileTap={{ scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                    onClick={openStorePage}
                    className="px-7 py-2.5 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14.5px] sm:text-[15.5px] font-semibold shadow-[0_14px_30px_-8px_rgba(0,113,227,0.55)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    获取
                  </motion.button>
                  <motion.a
                    href={GITHUB_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    whileHover={{ scale: 1.03, y: -1 }}
                    whileTap={{ scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                    className="px-5 py-2.5 rounded-full bg-white/70 hover:bg-white/90 backdrop-blur-xl text-[#1D1D1F] text-[14px] sm:text-[15px] font-semibold border border-white/90 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.08)] inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
                  >
                    <Star className="w-4 h-4 text-[#FF9500] fill-[#FF9500]" />
                    <span>星标</span>
                  </motion.a>
                  <button
                    type="button"
                    onClick={openReleasesPage}
                    className="text-[#0066CC] hover:underline text-[13.5px] sm:text-[14.5px] font-medium inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer px-1.5"
                  >
                    <span>{latestVersion} 更新日志</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </motion.div>
              </div>

              {/* Translucent iOS Frosted Glass Panorama Dock (Zero Boxy AI Card Clutter) */}
              <motion.div
                id="section-academic"
                initial={{ opacity: 0, y: 20, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1], delay: 0.24 }}
                onClick={(e) => e.stopPropagation()}
                className="mt-10 sm:mt-14 max-w-[880px] mx-auto rounded-[24px] sm:rounded-[28px] bg-white/60 backdrop-blur-2xl border border-white/85 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.07)] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-black/[0.06] overflow-hidden text-left"
              >
                <button
                  type="button"
                  onClick={() => scrollToSection('section-yuketang')}
                  className="px-5 py-4 sm:py-5 hover:bg-white/50 transition-colors text-left cursor-pointer group"
                >
                  <div className="text-[15px] sm:text-[16px] font-bold text-[#1D1D1F] group-hover:text-[#0071E3] transition-colors">
                    全校智慧教务
                  </div>
                  <p className="mt-1 text-[12.5px] sm:text-[13px] text-[#6E6E73] leading-relaxed">
                    课表离线排版、成绩 GPA 核算、考程日历同步与专注自习。
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('section-yuketang')}
                  className="px-5 py-4 sm:py-5 hover:bg-white/50 transition-colors text-left cursor-pointer group"
                >
                  <div className="text-[15px] sm:text-[16px] font-bold text-[#1D1D1F] group-hover:text-[#0071E3] transition-colors">
                    雨课堂快速进班
                  </div>
                  <p className="mt-1 text-[12.5px] sm:text-[13px] text-[#6E6E73] leading-relaxed">
                    开课自动感知快速进班，230 页讲义秒开导出与超时补交。
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('section-educoder')}
                  className="px-5 py-4 sm:py-5 hover:bg-white/50 transition-colors text-left cursor-pointer group"
                >
                  <div className="text-[15px] sm:text-[16px] font-bold text-[#1D1D1F] group-hover:text-[#0071E3] transition-colors">
                    头歌实训 · 教育公平
                  </div>
                  <p className="mt-1 text-[12.5px] sm:text-[13px] text-[#6E6E73] leading-relaxed">
                    抽屉代码终端随时刷 8,930 门北大、清华、国防科大开源实训。
                  </p>
                </button>
              </motion.div>
            </div>
          </section>

          {/* 2. 头歌（EduCoder）移动端实训 — Gaussian Ambient Splash + Swipeable Gallery */}
          <section
            id="section-educoder"
            className="relative w-full overflow-hidden bg-white py-10 sm:py-16 border-b border-black/[0.05]"
          >
            {/* Ambient Gaussian Color Splash behind EduCoder Gallery */}
            <motion.div
              aria-hidden="true"
              animate={{
                x: ['-10%', '12%', '-10%'],
                scale: [1, 1.18, 1]
              }}
              transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute top-12 right-[8%] w-[260px] h-[260px] sm:w-[380px] sm:h-[380px] rounded-full bg-gradient-to-tr from-[#007AFF]/15 via-[#32ADE6]/15 to-[#5856D6]/15 blur-[90px]"
            />

            <div className="relative max-w-[1040px] mx-auto px-4 sm:px-6">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ type: 'spring', stiffness: 280, damping: 26 }}
                className="flex items-end justify-between gap-3"
              >
                <div className="min-w-0">
                  <h2 className="text-[21px] sm:text-[28px] font-bold tracking-tight text-[#1D1D1F]">
                    头歌（EduCoder）移动端实训
                  </h2>
                  <p className="mt-1 text-[13px] sm:text-[14.5px] text-[#86868B] truncate">
                    抽屉式代码终端 · 8,930 门名校实训 · 促进教育公平
                  </p>
                </div>
              </motion.div>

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
                className={`mt-5 -mx-4 px-4 sm:mx-0 sm:px-0 flex items-start gap-3.5 sm:gap-6 overflow-x-auto overscroll-x-contain pt-2 pb-3 pr-8 sm:pr-24 no-scrollbar select-none ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              >
                {EDUCODER_GALLERY.map((shot, idx) => (
                  <motion.div
                    key={shot.id}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-20px' }}
                    whileHover={{ y: -7, scale: 1.02 }}
                    transition={{
                      type: 'spring',
                      stiffness: 320,
                      damping: 24,
                      delay: idx * 0.05
                    }}
                    onClick={() => {
                      if (dragDistance < 8) {
                        setLightboxState({
                          items: EDUCODER_GALLERY,
                          index: idx
                        });
                      }
                    }}
                    className="shrink-0 w-[186px] sm:w-[236px] md:w-[252px] flex flex-col cursor-pointer group"
                  >
                    <div className="relative rounded-[18px] sm:rounded-[22px] overflow-hidden bg-[#F5F5F7] border border-black/[0.08] shadow-2xs group-hover:shadow-[0_18px_36px_-12px_rgba(0,0,0,0.16)] transition-shadow">
                      <img
                        src={shot.src}
                        alt={shot.title}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[9/19.5] object-cover object-top pointer-events-none"
                      />
                    </div>
                    <div className="mt-2.5 px-0.5">
                      <div className="text-[13px] sm:text-[14px] font-semibold text-[#1D1D1F] group-hover:text-[#0071E3] transition-colors truncate">
                        {shot.title}
                      </div>
                      <div className="text-[11.5px] sm:text-[12.5px] text-[#86868B] line-clamp-1 mt-0.5">
                        {shot.sub}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* 3. 雨课堂与智慧教务 — Gaussian Ambient Splash + Swipeable Gallery */}
          <section
            id="section-yuketang"
            className="relative w-full overflow-hidden bg-[#F5F5F7] py-10 sm:py-16 border-b border-black/[0.05]"
          >
            {/* Ambient Gaussian Color Splash behind Yuketang Gallery */}
            <motion.div
              aria-hidden="true"
              animate={{
                x: ['10%', '-12%', '10%'],
                scale: [1.05, 1.22, 1.05]
              }}
              transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute top-16 left-[10%] w-[260px] h-[260px] sm:w-[380px] sm:h-[380px] rounded-full bg-gradient-to-tr from-[#5856D6]/15 via-[#007AFF]/15 to-[#32ADE6]/15 blur-[95px]"
            />

            <div className="relative max-w-[1040px] mx-auto px-4 sm:px-6">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ type: 'spring', stiffness: 280, damping: 26 }}
                className="flex items-end justify-between gap-3"
              >
                <div className="min-w-0">
                  <h2 className="text-[21px] sm:text-[28px] font-bold tracking-tight text-[#1D1D1F]">
                    雨课堂与学校校园教务
                  </h2>
                  <p className="mt-1 text-[13px] sm:text-[14.5px] text-[#86868B] truncate">
                    快速进班 · 百页课件秒开 · 教务课表成绩与超时补交
                  </p>
                </div>
              </motion.div>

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
                className={`mt-5 -mx-4 px-4 sm:mx-0 sm:px-0 flex items-start gap-3.5 sm:gap-6 overflow-x-auto overscroll-x-contain pt-2 pb-3 pr-8 sm:pr-24 no-scrollbar select-none ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              >
                {YUKETANG_GALLERY.map((shot, idx) => (
                  <motion.div
                    key={shot.id}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-20px' }}
                    whileHover={{ y: -7, scale: 1.02 }}
                    transition={{
                      type: 'spring',
                      stiffness: 320,
                      damping: 24,
                      delay: idx * 0.05
                    }}
                    onClick={() => {
                      if (dragDistance < 8) {
                        setLightboxState({
                          items: YUKETANG_GALLERY,
                          index: idx
                        });
                      }
                    }}
                    className="shrink-0 w-[186px] sm:w-[236px] md:w-[252px] flex flex-col cursor-pointer group"
                  >
                    <div className="rounded-[18px] sm:rounded-[22px] overflow-hidden bg-white border border-black/[0.08] shadow-2xs group-hover:shadow-[0_18px_36px_-12px_rgba(0,0,0,0.16)] transition-shadow">
                      <img
                        src={shot.src}
                        alt={shot.title}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[9/19.5] object-cover object-top pointer-events-none"
                      />
                    </div>
                    <div className="mt-2.5 px-0.5">
                      <div className="text-[13px] sm:text-[14px] font-semibold text-[#1D1D1F] group-hover:text-[#0071E3] transition-colors truncate">
                        {shot.title}
                      </div>
                      <div className="text-[11.5px] sm:text-[12.5px] text-[#86868B] line-clamp-1 mt-0.5">
                        {shot.sub}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* 4. 生态致谢与支持平台 (Frosted Glass over Ambient Gaussian Splash) */}
          <section
            id="section-acknowledgement"
            className="relative w-full overflow-hidden bg-white py-10 sm:py-16 border-b border-black/[0.05]"
          >
            {/* Ambient Gaussian Splash behind Acknowledgement Cards */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto w-[480px] h-[220px] max-w-full rounded-full bg-gradient-to-r from-[#007AFF]/12 via-[#32ADE6]/12 to-[#FF9500]/10 blur-[90px]"
            />

            <div className="relative max-w-[1040px] mx-auto px-4 sm:px-6">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ type: 'spring', stiffness: 280, damping: 26 }}
                className="flex flex-col sm:flex-row sm:items-end justify-between gap-2"
              >
                <div>
                  <h2 className="text-[20px] sm:text-[26px] font-bold tracking-tight text-[#1D1D1F]">
                    生态致谢与支持平台
                  </h2>
                  <p className="mt-1 text-[13px] sm:text-[14.5px] text-[#86868B]">
                    致敬高校智慧教学与开源实训平台团队，携手构建无门槛的校园数字化学习体验
                  </p>
                </div>
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0066CC] hover:underline shrink-0"
                >
                  <Star className="w-3.5 h-3.5 text-[#FF9500] fill-[#FF9500]" />
                  <span>在 GitHub 点亮星标支持</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </a>
              </motion.div>

              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {ECOSYSTEM_PLATFORMS.map((platform, idx) => (
                  <motion.a
                    key={platform.id}
                    href={platform.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    initial={{ opacity: 0, y: 20, scale: 0.97 }}
                    whileInView={{ opacity: 1, y: 0, scale: 1 }}
                    viewport={{ once: true, margin: '-30px' }}
                    whileHover={{ y: -5, scale: 1.01 }}
                    whileTap={{ scale: 0.985 }}
                    transition={{
                      type: 'spring',
                      stiffness: 320,
                      damping: 24,
                      delay: idx * 0.08
                    }}
                    className="group rounded-[22px] bg-[#F5F5F7]/80 hover:bg-[#EFEFF4]/95 backdrop-blur-xl p-4 sm:p-5 border border-black/[0.05] hover:shadow-[0_16px_32px_-12px_rgba(0,0,0,0.09)] transition-all flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-white border border-black/[0.08] shadow-2xs flex items-center justify-center shrink-0 p-1.5 overflow-hidden group-hover:scale-105 transition-transform">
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
                          <div className="min-w-0">
                            <div className="text-[15px] font-bold text-[#1D1D1F] truncate flex items-center gap-1">
                              <span>{platform.name}</span>
                            </div>
                            <div className="text-[11.5px] text-[#86868B] truncate">
                              {platform.org}
                            </div>
                          </div>
                        </div>
                        <ExternalLink className="w-4 h-4 text-[#86868B] group-hover:text-[#0071E3] transition-colors shrink-0" />
                      </div>

                      <p className="mt-3 text-[12.5px] sm:text-[13px] text-[#6E6E73] leading-relaxed">
                        {platform.desc}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-black/[0.05] flex items-center justify-between text-[12px] font-medium text-[#0066CC]">
                      <span>访问官方网站 · {platform.domain}</span>
                      <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </motion.a>
                ))}
              </div>
            </div>
          </section>

          {/* 5. MINIMALIST iOS BOTTOM CONVERSION & FOOTER */}
          <section className="w-full bg-white py-10 sm:py-14">
            <div className="max-w-[1040px] mx-auto px-4 sm:px-6">
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, margin: '-30px' }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                className="relative overflow-hidden rounded-[24px] bg-[#F5F5F7] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-black/[0.04]"
              >
                {/* Subtle Gaussian Splash inside conversion dock */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-gradient-to-br from-[#007AFF]/18 via-[#32ADE6]/15 to-transparent blur-3xl"
                />

                <div className="relative flex items-center gap-3.5 min-w-0">
                  <img
                    src={LOGO_URL}
                    onError={(e) => {
                      if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                        e.currentTarget.src = LOGO_FALLBACK_URL;
                      }
                    }}
                    alt="工小湖"
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-2xl border border-black/[0.08] p-1 bg-white shrink-0 object-contain"
                  />
                  <div className="min-w-0">
                    <h3 className="text-[16px] sm:text-[18px] font-bold text-[#1D1D1F] truncate">
                      获取工小湖 {latestVersion} · 装下所有繁杂
                    </h3>
                    <p className="text-[12.5px] sm:text-[13.5px] text-[#86868B] truncate mt-0.5">
                      微信小程序 · iOS TestFlight（限时 10,000 名） · Android
                    </p>
                  </div>
                </div>

                <div className="relative flex items-center gap-2.5 shrink-0">
                  <motion.a
                    href={GITHUB_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                    className="px-4 py-2 rounded-full bg-white hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13.5px] font-semibold border border-black/[0.08] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Star className="w-3.5 h-3.5 text-[#FF9500] fill-[#FF9500]" />
                    <span>星标</span>
                  </motion.a>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={openStorePage}
                    className="flex-1 sm:flex-initial px-6 py-2 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    获取
                  </motion.button>
                </div>
              </motion.div>

              <footer className="mt-8 pt-5 border-t border-[#E5E5EA] flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-[#86868B]">
                <span>© 2026 Cталин · 湘ICP备2025137878号</span>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={openStorePage}
                    className="hover:text-[#1D1D1F] transition-colors cursor-pointer"
                  >
                    下载页
                  </button>
                  <span className="text-[#D2D2D7]">·</span>
                  <button
                    type="button"
                    onClick={openReleasesPage}
                    className="hover:text-[#1D1D1F] transition-colors cursor-pointer"
                  >
                    更新记录
                  </button>
                  <span className="text-[#D2D2D7]">·</span>
                  <a
                    href="https://www.yuketang.cn"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#1D1D1F] transition-colors"
                  >
                    雨课堂官网
                  </a>
                  <span className="text-[#D2D2D7]">·</span>
                  <a
                    href="https://www.educoder.net"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#1D1D1F] transition-colors"
                  >
                    头歌官网
                  </a>
                  <span className="text-[#D2D2D7]">·</span>
                  <button
                    type="button"
                    onClick={() => openPolicyPage('terms')}
                    className="hover:text-[#1D1D1F] transition-colors cursor-pointer"
                  >
                    服务条款
                  </button>
                  <span className="text-[#D2D2D7]">·</span>
                  <button
                    type="button"
                    onClick={() => openPolicyPage('privacy')}
                    className="hover:text-[#1D1D1F] transition-colors cursor-pointer"
                  >
                    隐私政策
                  </button>
                  <span className="text-[#D2D2D7]">·</span>
                  <a
                    href="https://blog.jiclub.site"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#1D1D1F] transition-colors"
                  >
                    博客
                  </a>
                  <span className="text-[#D2D2D7]">·</span>
                  <a
                    href={GITHUB_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#1D1D1F] transition-colors"
                  >
                    GitHub
                  </a>
                </div>
              </footer>
            </div>
          </section>
        </div>
      ) : (
        /* ==================== PAGE VIEW 1: APP STORE DETAIL DOWNLOAD PAGE (store) ==================== */
        <main className="w-full px-4 sm:px-6 md:px-8 pb-14">
          {/* 2. APP HEADER */}
          <section className="pt-4 sm:pt-6 pb-5 sm:pb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-stretch gap-4 sm:gap-5">
              <div className="w-[92px] h-[92px] sm:w-[108px] sm:h-[108px] md:w-[116px] md:h-[116px] rounded-[22px] sm:rounded-[26px] bg-white border border-black/[0.08] shadow-2xs overflow-hidden shrink-0 p-1.5 flex items-center justify-center">
                <img
                  src={LOGO_URL}
                  onError={(e) => {
                    if (e.currentTarget.src !== LOGO_FALLBACK_URL) {
                      e.currentTarget.src = LOGO_FALLBACK_URL;
                    }
                  }}
                  alt="工小湖"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain rounded-[16px] sm:rounded-[18px]"
                />
              </div>

              <div className="flex-1 flex flex-col justify-between py-0.5 min-w-0">
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[#1C1C1E] leading-tight">
                      工小湖
                    </h1>
                    <span className="text-[11px] font-semibold text-[#8E8E93] border border-[#E5E5EA] rounded px-1.5 py-0.5 leading-none">
                      4+
                    </span>
                  </div>
                  <p className="text-[13px] sm:text-[15px] text-[#8E8E93] mt-0.5 truncate">
                    一个工小湖，装下所有繁杂 · 智慧教务、雨课堂与头歌实训
                  </p>
                </div>

                <div className="flex items-center pt-2">
                  <button
                    onClick={() => setGetSheetOpen(true)}
                    className="px-7 py-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066CC] active:scale-95 text-white text-[15px] font-bold tracking-tight transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    获取
                  </button>
                </div>
              </div>
            </div>

            {/* Desktop/Tablet Right-Side Quick Access Cards */}
            <div className="hidden md:flex items-center gap-3 shrink-0">
              <button
                onClick={() => setGetSheetOpen(true)}
                className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-[#F2F2F7] hover:bg-[#E5E5EA]/80 transition-colors text-left cursor-pointer"
              >
                <img
                  src="/blog-assets/qrcode_clean.png"
                  alt="小程序码"
                  className="w-10 h-10 rounded-lg bg-white p-0.5 border border-black/[0.06] shrink-0"
                />
                <div>
                  <div className="text-[13px] font-bold text-[#1C1C1E] flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5 text-[#007AFF]" />
                    <span>微信小程序</span>
                  </div>
                  <div className="text-[11px] text-[#8E8E93] mt-0.5">
                    扫码立即使用
                  </div>
                </div>
              </button>

              <a
                href={ANDROID_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-[#F2F2F7] hover:bg-[#E5E5EA]/80 transition-colors text-left cursor-pointer"
              >
                <div className="w-10 h-10 rounded-lg bg-white border border-black/[0.06] flex items-center justify-center text-[#007AFF] shrink-0">
                  <Download className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[13px] font-bold text-[#1C1C1E]">
                    Android 客户端
                  </div>
                  <div className="text-[11px] text-[#8E8E93] mt-0.5">
                    {latestVersion} · 立即下载
                  </div>
                </div>
              </a>

              <a
                href={IOS_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-[#F2F2F7] hover:bg-[#E5E5EA]/80 transition-colors text-left cursor-pointer"
              >
                <div className="w-10 h-10 rounded-lg bg-white border border-black/[0.06] flex items-center justify-center text-[#007AFF] shrink-0">
                  <Download className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[13px] font-bold text-[#1C1C1E]">
                    iOS TestFlight
                  </div>
                  <div className="text-[11px] text-[#8E8E93] mt-0.5">
                    限时 10,000 名用户体验
                  </div>
                </div>
              </a>
            </div>
          </section>

          {/* 3. HORIZONTAL METADATA STRIP */}
          <section className="py-3.5 border-y border-[#E5E5EA] grid grid-cols-4 text-center select-none">
            <a href="#ratings" className="px-1 hover:opacity-80 transition-opacity">
              <div className="text-[10px] sm:text-[12px] text-[#8E8E93] truncate">
                1,286 个评分
              </div>
              <div className="text-[18px] sm:text-[21px] font-bold text-[#8E8E93] font-mono tabular-nums leading-tight mt-0.5">
                4.9
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#8E8E93] tracking-tighter mt-0.5">
                ★★★★★
              </div>
            </a>

            <div className="px-1 border-l border-[#E5E5EA]">
              <div className="text-[10px] sm:text-[12px] text-[#8E8E93]">年龄分级</div>
              <div className="text-[18px] sm:text-[21px] font-bold text-[#8E8E93] font-mono tabular-nums leading-tight mt-0.5">
                4+
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#8E8E93] mt-0.5">教育</div>
            </div>

            <div className="px-1 border-l border-[#E5E5EA]">
              <div className="text-[10px] sm:text-[12px] text-[#8E8E93]">排行榜</div>
              <div className="text-[18px] sm:text-[21px] font-bold text-[#8E8E93] font-mono tabular-nums leading-tight mt-0.5">
                #1
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#8E8E93] mt-0.5">效率</div>
            </div>

            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-1 border-l border-[#E5E5EA] hover:opacity-80 transition-opacity"
            >
              <div className="text-[10px] sm:text-[12px] text-[#8E8E93]">开发者</div>
              <div className="flex justify-center my-1">
                <div className="w-5 h-5 rounded-md border border-[#8E8E93] flex items-center justify-center text-[#8E8E93]">
                  <User className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#8E8E93] truncate">
                StalinDev54
              </div>
            </a>
          </section>

          {/* 4. WHAT'S NEW (新功能 - 动态同步最新 GitHub Release) */}
          <section className="py-5 border-b border-[#E5E5EA] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-baseline gap-3">
                <h2 className="text-[20px] font-bold tracking-tight text-[#1C1C1E]">
                  新功能
                </h2>
                <span className="text-[13px] text-[#8E8E93] font-mono">
                  版本 {latestVersionNum}
                </span>
              </div>
              <button
                type="button"
                onClick={openReleasesPage}
                className="text-[14px] text-[#007AFF] font-medium hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                <span>版本历史记录</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 md:gap-4 text-[14px] text-[#1C1C1E] leading-relaxed">
              {whatsNewCards.map((card, cIdx) => (
                <div
                  key={cIdx}
                  className="md:bg-[#F2F2F7]/70 md:p-3.5 md:rounded-2xl"
                >
                  <span className="font-semibold block text-[#1C1C1E] mb-0.5">
                    {card.title}
                  </span>
                  <span className="text-[#3A3A3C] text-[13px] line-clamp-3">
                    {card.desc}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* 5. PREVIEW (预览 - 精选 6 张雨课堂与头歌实机截图) */}
          <section className="py-6 border-b border-[#E5E5EA] space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[20px] font-bold tracking-tight text-[#1C1C1E]">
                预览
              </h2>
            </div>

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
              className={`flex md:grid md:grid-cols-6 items-start gap-3 sm:gap-3.5 overflow-x-auto overscroll-x-contain md:overflow-visible pb-2 md:pb-0 no-scrollbar select-none ${
                isDragging
                  ? 'cursor-grabbing'
                  : 'cursor-grab md:cursor-pointer'
              }`}
            >
              {SCREENSHOTS.map((shot, idx) => (
                <div
                  key={shot.id}
                  onClick={() => {
                    if (dragDistance < 8) {
                      setLightboxState({
                        items: SCREENSHOTS,
                        index: idx
                      });
                    }
                  }}
                  className="shrink-0 w-[196px] sm:w-[210px] md:w-full flex flex-col cursor-pointer group"
                >
                  <div className="rounded-[18px] lg:rounded-[22px] overflow-hidden border border-black/[0.08] bg-[#F2F2F7] shadow-2xs group-hover:opacity-95 transition-opacity">
                    <img
                      src={shot.src}
                      alt={shot.title}
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-[9/19.5] object-cover object-top pointer-events-none"
                    />
                  </div>
                  <span className="mt-1.5 text-[12px] font-medium text-[#8E8E93] truncate px-0.5">
                    {shot.title}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* 6. RATINGS & REVIEWS */}
          <section id="ratings" className="py-6 border-b border-[#E5E5EA] space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[20px] font-bold tracking-tight text-[#1C1C1E]">
                评分及评论
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
              <div className="lg:col-span-4">
                <div className="flex items-center justify-between gap-5">
                  <div className="text-center shrink-0">
                    <div className="text-[48px] sm:text-[54px] font-extrabold tracking-tight text-[#1C1C1E] leading-none font-mono tabular-nums">
                      4.9
                    </div>
                    <div className="text-[12px] font-semibold text-[#8E8E93] mt-1.5">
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
                            className="h-full bg-[#8E8E93] rounded-full"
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

              <div className="lg:col-span-8 flex md:grid md:grid-cols-3 items-stretch gap-3.5 overflow-x-auto md:overflow-visible pb-2 md:pb-0 no-scrollbar snap-x snap-mandatory md:snap-none">
                {REVIEWS.map((rev) => (
                  <div
                    key={rev.id}
                    className="snap-start shrink-0 w-[276px] sm:w-[300px] md:w-full bg-[#F2F2F7] rounded-[20px] p-4 flex flex-col justify-between space-y-2"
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
                          {'☆'.repeat(5 - rev.rating)}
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

          {/* 7. INFORMATION TABLE (简约 iOS App Store 信息栏) */}
          <section className="py-6 space-y-2">
            <h2 className="text-[20px] font-bold tracking-tight text-[#1C1C1E]">
              信息
            </h2>

            <div className="divide-y divide-[#E5E5EA] text-[14px]">
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[#8E8E93]">销售商</span>
                <span className="text-[#1C1C1E]">Cталин</span>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[#8E8E93]">类别</span>
                <span className="text-[#1C1C1E]">教育</span>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[#8E8E93]">兼容性</span>
                <span className="text-[#1C1C1E]">微信小程序 · iOS · Android</span>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[#8E8E93]">iOS 公测</span>
                <a
                  href={IOS_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#007AFF] hover:opacity-80 transition-opacity"
                >
                  TestFlight（限时 10,000 名体验）
                </a>
              </div>
            </div>

            <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-[#8E8E93]">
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
            </div>
          </section>
        </main>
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
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          isCurrent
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

