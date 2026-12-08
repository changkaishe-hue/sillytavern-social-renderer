/**
 * 现代全平台社交与数字媒介渲染器（通用酒馆助手脚本）
 * ---------------------------------------------------------------
 * 设计定位：
 *   不局限于特定角色卡，通用于所有现代题材（都市、校园、职场、文娱、悬疑、日常、网文等）SillyTavern 卡片。
 *   参考「正文美化」的非破坏性 DOM 渲染与原文缓存还原架构，但不改动普通正文对白、不强制加正文背景，
 *   专门捕获正文中特定标签块（如 <QQ聊天>、<微信>、<百度贴吧>、<朋友圈>、<微博>、<热搜>、<X>、
 *   <小红书>、<知乎>、<抖音>、<B站>、<豆瓣>、<豆瓣电影>、<豆瓣读书>、<淘宝>、
 *   <论坛>、<短信>、<闲鱼>、<外卖>、<新闻>/<警情通报>），
 *   将其原位渲染为高还原度的现代应用界面卡片。
 *
 * 核心特性：
 *   1. 兼容 DOMPurify 剥离 ASCII 标签（如 <QQ聊天>/<X>）与中文标签（如 <百度贴吧>/<微信>）双路径无损匹配；
 *   2. 自动识别玩家后缀「（我）」/「(我)」：聊天软件中居右专属色气泡、自动隐藏「（我）」与自身昵称 ID；
 *   3. 统一「+」前缀回复语法：贴吧/微博/小红书/抖音/B站/知乎自动聚合为楼中楼/子评论，QQ/微信自动渲染引用回复，朋友圈渲染「A 回复 B」；
 *   4. 内置语义氛围伪图片 [图片：描述]（自动九宫格/小红书轮播/点击灯箱）、伪视频 [视频：描述|时长]、语音条（带转文字）、红包/转账（可点击交互）、表情包、定位、文件、B站可开关弹幕；
 *   5. 根节点自带 data-gh-keep="1"，与「广海-正文气泡与背景」等正文美化脚本完美共存、互不污染；
 *   6. 支持深浅色自动跟随酒馆主题或手动切换，关闭时从缓存 100% 还原酒馆原始 DOM。
 * ---------------------------------------------------------------
 */
(function () {
  'use strict';

  const VERSION = '3.1.2';
  const STYLE_ID = 'ms-social-ui-style';
  const MOUNT_KEY = '__MODERN_SOCIAL_UI__';
  const LS_KEY = 'ms_social_ui_v1';

  /* ============================================================
     0. 宿主窗口解析与热重载清理
     ============================================================ */
  function resolveHost() {
    try {
      const p = window.parent;
      if (p && p !== window && p.document && p.document.querySelector('#chat')) return p;
    } catch (e) {}
    try {
      if (document.querySelector('#chat')) return window;
    } catch (e) {}
    try {
      if (window.parent && window.parent.document) return window.parent;
    } catch (e) {}
    return window;
  }

  const W = resolveHost();
  const D = W.document;

  function setT(fn, ms) {
    try { return W.setTimeout(fn, ms); } catch (e) { return setTimeout(fn, ms); }
  }
  function clrT(id) {
    if (!id) return;
    try { W.clearTimeout(id); } catch (e) {}
    try { clearTimeout(id); } catch (e) {}
  }

  try {
    if (W[MOUNT_KEY] && typeof W[MOUNT_KEY].destroy === 'function') {
      W[MOUNT_KEY].destroy();
    }
  } catch (e) {}

  /* ============================================================
     1. 平台标签路由映射表
     ============================================================ */
  const APP_ALIASES = {
    'qq聊天': 'qq',
    'qq': 'qq',
    'qq群': 'qq',
    'qq私聊': 'qq',
    '微信': 'wechat',
    '微信聊天': 'wechat',
    '微信群': 'wechat',
    '微信私聊': 'wechat',
    'wechat': 'wechat',
    'line': 'line',
    'line聊天': 'line',
    'line群': 'line',
    '连我': 'line',
    '短信': 'sms',
    '手机短信': 'sms',
    'imessage': 'sms',
    'sms': 'sms',
    '朋友圈': 'moments',
    '微信朋友圈': 'moments',
    'moments': 'moments',
    '百度贴吧': 'tieba',
    '贴吧': 'tieba',
    'tieba': 'tieba',
    '论坛': 'forum',
    'nga': 'forum',
    '校园墙': 'forum',
    '表白墙': 'forum',
    '匿名版': 'forum',
    'bbs': 'forum',
    '知乎': 'zhihu',
    'zhihu': 'zhihu',
    '豆瓣': 'douban',
    '豆瓣小组': 'douban',
    'douban': 'douban',
    '豆瓣电影': 'douban_media',
    '豆瓣读书': 'douban_media',
    '豆瓣图书': 'douban_media',
    '豆瓣评分': 'douban_media',
    '淘宝': 'taobao',
    '天猫': 'taobao',
    'taobao': 'taobao',
    '微博': 'weibo',
    '新浪微博': 'weibo',
    'weibo': 'weibo',
    '热搜': 'hotsearch',
    '热搜榜': 'hotsearch',
    '微博热搜': 'hotsearch',
    'x': 'x',
    '推特': 'x',
    'twitter': 'x',
    '小红书': 'xhs',
    'red': 'xhs',
    'xiaohongshu': 'xhs',
    '抖音': 'douyin',
    '短视频': 'douyin',
    'tiktok': 'douyin',
    'douyin': 'douyin',
    'b站': 'bilibili',
    '哔哩哔哩': 'bilibili',
    'bilibili': 'bilibili',
    'youtube': 'youtube',
    'yt': 'youtube',
    '油管': 'youtube',
    'pornhub': 'pornhub',
    'ph': 'pornhub',
    'p站视频': 'pornhub',
    'pixiv': 'pixiv',
    'p站': 'pixiv',
    'p站插画': 'pixiv',
    'fanbox': 'fanbox',
    'pixiv fanbox': 'fanbox',
    'fantia': 'fantia',
    'ファンティア': 'fantia',
    'onlyfans': 'onlyfans',
    'of': 'onlyfans',
    '闲鱼': 'xianyu',
    '二手': 'xianyu',
    '商品卡': 'xianyu',
    '外卖': 'order',
    '订单': 'order',
    '支付': 'order',
    '账单': 'order',
    '新闻': 'news',
    '快讯': 'news',
    '警情通报': 'police',
    '通告': 'police',
    '公告': 'news',
    '网易云': 'music',
    '网易云音乐': 'music',
    '音乐': 'music',
    '歌曲': 'music',
    '直播': 'live',
    '直播间': 'live',
    '弹幕直播': 'live',
    '邮件': 'email',
    '邮箱': 'email',
    'email': 'email'
  };

  const TAG_NAMES = Object.keys(APP_ALIASES).sort(function (a, b) {
    return b.length - a.length;
  });

  function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  const TAG_PATTERN = TAG_NAMES.map(escapeRe).join('|');
  const RAW_BLOCK_RE = new RegExp('<(' + TAG_PATTERN + ')(?:\\s+[^>\\n]*)?>[ \\t]*\\r?\\n?([\\s\\S]*?)\\r?\\n?[ \\t]*<\\/\\1>', 'gi');
  const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|~~[^~]+~~|\*[^*\n]+\*|#[^#\s]{1,24}#?|@[A-Za-z0-9_\u4e00-\u9fa5\-]{1,20}|\[[^\]\s]{1,6}\])/g;
  const SELF_RE = /[（(【\[]\s*(?:我|自己|玩家|本人|self|me)\s*[）)】\]]/i;
  const BADGE_RE = /[【\[（(](群主|管理员|龙王|楼主|层主|作者|博主|UP主|up主|黄V|蓝V|官方|置顶|精选|热评|认证频道|业余|赞助者|VIP|vip|房管|[^】\]）)]{1,6})[】\]）)]$/;
  const TRAILING_LIKE_RE = /^(.*?)\s*[｜|]\s*(?:赞|点赞|有用|喜欢)\s*([\d.]+[万亿KkMm]?)\s*$/;
  const TIME_TOKEN_RE = /\b(\d{1,2}:\d{2}(?::\d{2})?)\b/g;

  const EMOJI_MAP = {
    'doge': '🐶', '旺柴': '🐶', '滑稽': '😏', '笑哭': '😂', '捂脸': '🤦',
    '破防': '😭', '流泪': '😢', '大哭': '😭', '流汗': '😅', '流汗黄豆': '😅',
    '吃瓜': '🍉', '点赞': '👍', '赞': '👍', '强': '👍', '爱心': '❤️',
    '心': '❤️', '比心': '🫶', '裂开': '🫠', '微笑': '🙂', '呵呵': '🙂',
    '生气': '😠', '怒': '😡', '疑问': '❓', '思考': '🤔', '摊手': '🤷',
    '抱拳': '🙏', '合十': '🙏', '玫瑰': '🌹', '菜刀': '🔪', '月亮': '🌙',
    '太阳': '☀️', '庆祝': '🎉', '烟花': '🎆', '汗': '😓', '惊讶': '😲'
  };

  const AVA_PALETTE = [
    ['#5B8FF9', '#3D6FE2'],
    ['#61DDAA', '#36B37E'],
    ['#F6BD16', '#D4940A'],
    ['#E86452', '#C54332'],
    ['#6DC8EC', '#3A9DC4'],
    ['#945FB9', '#723D97'],
    ['#FF9845', '#D97222'],
    ['#1E9493', '#126E6D'],
    ['#FF99C3', '#D96A98'],
    ['#7E8FA8', '#56677F']
  ];

  /* ============================================================
     2. 配置读写与主题检测
     ============================================================ */
  function api(name) {
    const list = [];
    try { list.push(W); } catch (e) {}
    try { if (window !== W) list.push(window); } catch (e) {}
    try { if (W.TavernHelper) list.push(W.TavernHelper); } catch (e) {}
    try { if (window.TavernHelper) list.push(window.TavernHelper); } catch (e) {}
    for (let i = 0; i < list.length; i++) {
      try {
        if (list[i] && typeof list[i][name] === 'function') return list[i][name].bind(list[i]);
      } catch (e) {}
    }
    return null;
  }

  function normalizeCfg(v) {
    v = (v && typeof v === 'object') ? v : {};
    const theme = (v.theme === 'light' || v.theme === 'dark' || v.theme === 'auto') ? v.theme : 'auto';
    return {
      on: v.on !== false,
      theme: theme,
      matchUser: v.matchUser === true,
      ts: Number(v.ts) || 0
    };
  }

  function readCfg() {
    let lsV = null;
    let winV = null;
    try { winV = W.__MS_SOCIAL_CFG__; } catch (e) {}
    try { lsV = JSON.parse(W.localStorage.getItem(LS_KEY) || 'null'); } catch (e) {}
    return normalizeCfg(winV || lsV);
  }

  function writeCfg(patch) {
    const cur = readCfg();
    const next = normalizeCfg(Object.assign({}, cur, patch, { ts: Date.now() }));
    try { W.__MS_SOCIAL_CFG__ = next; } catch (e) {}
    try { W.localStorage.setItem(LS_KEY, JSON.stringify(next)); } catch (e) {}
    return next;
  }

  function detectHostDark() {
    try {
      const target = D.getElementById('chat') || D.body || D.documentElement;
      let node = target;
      while (node && node !== D) {
        const bg = W.getComputedStyle(node).backgroundColor || '';
        const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
        if (m) {
          const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
          if (a > 0.18) {
            const lum = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
            return lum < 0.52;
          }
        }
        node = node.parentElement;
      }
    } catch (e) {}
    return true;
  }

  function effectiveDark(cfg) {
    if (cfg.theme === 'dark') return true;
    if (cfg.theme === 'light') return false;
    return detectHostDark();
  }

  /* ============================================================
     3. 样式表（完全隔离在 .ms-card 与 #ms-media-lightbox 内）
     ============================================================ */
  const CSS = `
/* 现代全平台社交与数字媒介渲染器 v3 */
.ms-card {
  --ms-font: "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Noto Sans SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --ms-bg: #FFFFFF;
  --ms-bg-sub: #F4F6F9;
  --ms-bg-elev: #FFFFFF;
  --ms-ink: #14171F;
  --ms-ink-2: #545B68;
  --ms-ink-3: #8C93A1;
  --ms-line: rgba(15, 23, 42, 0.085);
  --ms-line-soft: rgba(15, 23, 42, 0.05);
  --ms-shadow: 0 14px 36px -16px rgba(15, 23, 42, 0.16), 0 2px 8px -2px rgba(15, 23, 42, 0.06), 0 0 0 1px rgba(15, 23, 42, 0.03);
  --ms-quote-bg: rgba(15, 23, 42, 0.045);

  position: relative;
  display: block;
  box-sizing: border-box;
  width: 100%;
  max-width: 500px;
  margin: 14px auto;
  border-radius: 16px;
  border: 1px solid var(--ms-line);
  background: var(--ms-bg);
  color: var(--ms-ink);
  color-scheme: light;
  font-family: var(--ms-font);
  font-size: 14px;
  line-height: 1.62;
  text-align: left;
  text-indent: 0;
  overflow: hidden;
  box-shadow: var(--ms-shadow);
  -webkit-font-smoothing: antialiased;
  isolation: isolate;
  contain: layout style paint;
}

.ms-card *, .ms-card *::before, .ms-card *::after {
  box-sizing: border-box;
}

.ms-card.ms-dark {
  --ms-bg: #17191F;
  --ms-bg-sub: #101217;
  --ms-bg-elev: #20232C;
  --ms-ink: #EEF0F5;
  --ms-ink-2: #A2A9B8;
  --ms-ink-3: #707786;
  --ms-line: rgba(255, 255, 255, 0.085);
  --ms-line-soft: rgba(255, 255, 255, 0.05);
  --ms-shadow: 0 18px 42px -16px rgba(0, 0, 0, 0.72), 0 2px 10px -2px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.04);
  --ms-quote-bg: rgba(255, 255, 255, 0.06);
  color-scheme: dark;
}

.ms-ico-svg {
  display: inline-block;
  width: 15px;
  height: 15px;
  vertical-align: -2.5px;
  flex: 0 0 auto;
}
.ms-stat-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-variant-numeric: tabular-nums;
}
.ms-card button {
  font-family: inherit;
  cursor: pointer;
}
.ms-card :is(button, [tabindex="0"], .ms-pimg, .ms-pvid, .ms-hb-card):focus-visible {
  outline: 2px solid #3B82F6;
  outline-offset: 2px;
}

/* 宽幅阅读型卡片（贴吧/知乎/论坛/微博/X） */
.ms-card.ms-wide {
  max-width: 580px;
}

/* 通用基础排版重置（防止酒馆主题与正文脚本的 p/span 污染） */
.ms-card div, .ms-card span, .ms-card strong, .ms-card em, .ms-card del {
  text-indent: 0;
}
.ms-card strong { font-weight: 700; color: inherit; }
.ms-card em { font-style: italic; opacity: 0.9; }
.ms-card del { text-decoration: line-through; opacity: 0.68; }

.ms-mention {
  color: #1D9BF0;
  font-weight: 500;
}
.ms-hashtag {
  color: #1D9BF0;
  font-weight: 500;
}
.ms-app-xhs .ms-hashtag { color: #3A649E; }
.ms-card.ms-dark.ms-app-xhs .ms-hashtag { color: #6B9CE8; }
.ms-app-weibo .ms-hashtag, .ms-app-weibo .ms-mention { color: #EB7350; }

/* 头像通用 */
.ms-ava {
  position: relative;
  flex: 0 0 36px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 700;
  color: #FFFFFF;
  user-select: none;
  letter-spacing: 0;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.18);
}
.ms-ava img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  margin: 0 !important;
}
.ms-ava-sq {
  border-radius: 6px;
}

/* 徽章通用 */
.ms-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
  vertical-align: middle;
}
.ms-badge-self {
  background: rgba(59, 130, 246, 0.14);
  color: #3B82F6;
}
.ms-card.ms-dark .ms-badge-self {
  background: rgba(96, 165, 250, 0.18);
  color: #7DB8FF;
}
.ms-badge-owner { background: linear-gradient(135deg, #FFB800, #F59E0B); color: #FFFFFF; }
.ms-badge-admin { background: #10B981; color: #FFFFFF; }
.ms-badge-dragon { background: linear-gradient(135deg, #A855F7, #EC4899); color: #FFFFFF; }
.ms-badge-lz { background: #3385FF; color: #FFFFFF; }
.ms-badge-author { background: #FF2442; color: #FFFFFF; border-radius: 999px; padding: 1px 7px; }
.ms-badge-up { background: #FB7299; color: #FFFFFF; }
.ms-badge-v-gold { background: #FFB000; color: #FFFFFF; border-radius: 999px; }
.ms-badge-v-blue { background: #2593FF; color: #FFFFFF; border-radius: 999px; }
.ms-badge-lv {
  background: rgba(245, 158, 11, 0.14);
  color: #D97706;
  font-size: 10px;
  padding: 0 5px;
}
.ms-card.ms-dark .ms-badge-lv {
  background: rgba(251, 191, 36, 0.15);
  color: #FBBF24;
}

/* ============================================================
   组件 A：聊天软件（QQ / 微信 / 短信）
   ============================================================ */
.ms-chat-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 14px;
  border-bottom: 1px solid var(--ms-line-soft);
  background: var(--ms-bg);
  gap: 8px;
}
.ms-chat-hdr-l, .ms-chat-hdr-r {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ms-ink-2);
  font-size: 15px;
  min-width: 36px;
}
.ms-chat-hdr-r { justify-content: flex-end; }
.ms-chat-hdr-c {
  flex: 1;
  min-width: 0;
  text-align: center;
}
.ms-chat-title {
  font-size: 15px;
  font-weight: 650;
  color: var(--ms-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ms-chat-sub {
  font-size: 11px;
  color: var(--ms-ink-3);
  line-height: 1.2;
  margin-top: 1px;
}
.ms-dot-online {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22C55E;
  margin-right: 4px;
  vertical-align: middle;
}

.ms-chat-body {
  padding: 14px 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--ms-bg-sub);
}

/* 微信特调色 */
.ms-app-wechat { --ms-bg-sub: #EDEDED; }
.ms-app-wechat .ms-chat-hdr { background: #EDEDED; border-bottom-color: rgba(0,0,0,0.06); }
.ms-card.ms-dark.ms-app-wechat { --ms-bg-sub: #111111; }
.ms-card.ms-dark.ms-app-wechat .ms-chat-hdr { background: #191919; border-bottom-color: rgba(255,255,255,0.06); }

/* QQ特调色 */
.ms-app-qq { --ms-bg-sub: #F2F4F9; }
.ms-app-qq .ms-chat-hdr {
  background: linear-gradient(180deg, #FFFFFF 0%, #F8FAFF 100%);
}
.ms-card.ms-dark.ms-app-qq { --ms-bg-sub: #0F1117; }
.ms-card.ms-dark.ms-app-qq .ms-chat-hdr {
  background: #171922;
}

.ms-chat-sys {
  align-self: center;
  max-width: 86%;
  padding: 2px 10px;
  border-radius: 6px;
  font-size: 11.5px;
  color: var(--ms-ink-3);
  background: rgba(128, 134, 145, 0.12);
  text-align: center;
  line-height: 1.5;
}

.ms-msg-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
}
.ms-msg-row.is-self {
  flex-direction: row-reverse;
}
.ms-msg-col {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  max-width: calc(100% - 88px);
  min-width: 0;
}
.ms-msg-row.is-self .ms-msg-col {
  align-items: flex-end;
}
.ms-msg-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 0 0 3px 2px;
  font-size: 11.5px;
  color: var(--ms-ink-3);
  line-height: 1.2;
}
.ms-msg-bub {
  position: relative;
  padding: 8.5px 12px;
  border-radius: 4px 14px 14px 14px;
  background: var(--ms-bg-elev);
  color: var(--ms-ink);
  font-size: 14px;
  line-height: 1.58;
  word-break: break-word;
  overflow-wrap: anywhere;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}
.ms-msg-row.is-self .ms-msg-bub {
  border-radius: 14px 4px 14px 14px;
}

/* QQ 己方蓝底白字 */
.ms-app-qq .ms-msg-row.is-self .ms-msg-bub {
  background: linear-gradient(135deg, #0099FF 0%, #007ACC 100%);
  color: #FFFFFF;
}
.ms-app-qq .ms-msg-row.is-self .ms-mention,
.ms-app-qq .ms-msg-row.is-self .ms-hashtag {
  color: #D8F0FF;
  text-decoration: underline;
}

/* 微信 气泡圆角与己方绿底黑字 */
.ms-app-wechat .ms-msg-bub {
  border-radius: 6px;
}
.ms-app-wechat .ms-msg-row.is-self .ms-msg-bub {
  border-radius: 6px;
  background: #95EC69;
  color: #111111;
}
.ms-card.ms-dark.ms-app-wechat .ms-msg-row.is-self .ms-msg-bub {
  background: #2AAE67;
  color: #F4FFF8;
}

/* 聊天引用块 */
.ms-chat-quote {
  margin-top: 4px;
  padding: 4px 9px;
  border-radius: 5px;
  background: rgba(128, 134, 145, 0.14);
  color: var(--ms-ink-2);
  font-size: 12px;
  line-height: 1.45;
  max-width: 100%;
}
.ms-qq-inquote {
  margin-bottom: 6px;
  padding: 4px 8px;
  border-left: 2.5px solid currentColor;
  border-radius: 3px;
  background: rgba(0, 0, 0, 0.06);
  font-size: 12px;
  opacity: 0.88;
}
.ms-app-qq .ms-msg-row.is-self .ms-qq-inquote {
  background: rgba(255, 255, 255, 0.16);
}

.ms-chat-ftr {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--ms-bg);
  border-top: 1px solid var(--ms-line-soft);
}
.ms-chat-input-fake {
  flex: 1;
  height: 30px;
  border-radius: 15px;
  background: var(--ms-bg-sub);
  padding: 0 12px;
  display: flex;
  align-items: center;
  font-size: 12.5px;
  color: var(--ms-ink-3);
}
.ms-app-wechat .ms-chat-input-fake {
  border-radius: 6px;
  background: var(--ms-bg-elev);
}
.ms-chat-ico {
  font-size: 15px;
  color: var(--ms-ink-3);
  user-select: none;
}

/* iMessage / 短信 */
.ms-sms-hdr {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 14px 10px;
  background: var(--ms-bg-sub);
  border-bottom: 1px solid var(--ms-line-soft);
}
.ms-sms-ava {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: linear-gradient(180deg, #A1A8B8, #7B8294);
  color: #FFF;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 16px;
  margin-bottom: 4px;
}
.ms-app-sms .ms-chat-body {
  background: var(--ms-bg);
  gap: 8px;
}
.ms-app-sms .ms-msg-col {
  max-width: 82%;
}
.ms-app-sms .ms-msg-bub {
  border-radius: 18px 18px 18px 5px;
  background: #E9E9EB;
  color: #111111;
  padding: 8px 13px;
}
.ms-card.ms-dark.ms-app-sms .ms-msg-bub {
  background: #26262A;
  color: #F2F2F7;
}
.ms-app-sms .ms-msg-row.is-self .ms-msg-bub {
  border-radius: 18px 18px 5px 18px;
  background: #007AFF;
  color: #FFFFFF;
}

/* ============================================================
   组件 B：伪多媒体与富交互卡片（图片/视频/语音/红包/转账/定位/文件/表情包）
   ============================================================ */
.ms-media-grid {
  display: grid;
  gap: 5px;
  margin-top: 8px;
  width: 100%;
}
.ms-media-grid.cols-1 { grid-template-columns: 1fr; max-width: 310px; }
.ms-media-grid.cols-2 { grid-template-columns: repeat(2, 1fr); max-width: 300px; }
.ms-media-grid.cols-3 { grid-template-columns: repeat(3, 1fr); }

.ms-pimg {
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  min-height: 132px;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  color: #FFFFFF;
  cursor: zoom-in;
  user-select: none;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: inset 0 0 42px rgba(0, 0, 0, 0.24);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}
.ms-pimg::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(8, 10, 16, 0.14) 0%, transparent 36%, rgba(8, 10, 16, 0.72) 100%);
  pointer-events: none;
  z-index: 0;
}
.ms-pimg > * { position: relative; z-index: 1; }
.ms-pimg:hover { transform: translateY(-1px); box-shadow: inset 0 0 36px rgba(0, 0, 0, 0.18), 0 8px 20px -10px rgba(0, 0, 0, 0.45); }
.ms-media-grid.cols-2 .ms-pimg,
.ms-media-grid.cols-3 .ms-pimg {
  aspect-ratio: 1 / 1;
  min-height: 92px;
  padding: 8px;
  border-radius: 7px;
}
.ms-pimg-warm { background: radial-gradient(circle at 82% 18%, rgba(255, 214, 153, 0.42), transparent 50%), linear-gradient(140deg, #9A4437 0%, #653349 54%, #261C2C 100%); }
.ms-pimg-night { background: radial-gradient(circle at 74% 20%, rgba(96, 165, 250, 0.34), transparent 48%), linear-gradient(145deg, #0D1B2A 0%, #1B2D42 52%, #111827 100%); }
.ms-pimg-portrait { background: radial-gradient(circle at 26% 18%, rgba(253, 186, 116, 0.32), transparent 50%), linear-gradient(140deg, #5C3D6E 0%, #9E4761 58%, #342038 100%); }
.ms-pimg-nature { background: radial-gradient(circle at 80% 18%, rgba(253, 230, 138, 0.34), transparent 48%), linear-gradient(140deg, #165B6B 0%, #1E5F55 58%, #122E34 100%); }
.ms-pimg-screen { background: radial-gradient(circle at 84% 16%, rgba(56, 189, 248, 0.2), transparent 46%), linear-gradient(145deg, #273449 0%, #141C2B 100%); }
.ms-pimg-default { background: radial-gradient(circle at 78% 16%, rgba(196, 181, 253, 0.28), transparent 48%), linear-gradient(145deg, #334C82 0%, #1B2845 100%); }

.ms-pimg-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.03em;
  opacity: 0.94;
}
.ms-pimg-pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(8, 10, 16, 0.44);
  border: 1px solid rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(6px);
}
.ms-pimg-cap {
  margin-top: 20px;
  padding: 2px 2px 0;
  font-size: 12px;
  line-height: 1.5;
  color: rgba(248, 250, 252, 0.96);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.65);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ms-media-grid.cols-3 .ms-pimg-cap {
  font-size: 11px;
  padding: 4px 6px;
  -webkit-line-clamp: 2;
}

/* 伪视频 */
.ms-pvid {
  position: relative;
  margin-top: 8px;
  border-radius: 11px;
  overflow: hidden;
  min-height: 162px;
  padding: 12px 14px;
  background: radial-gradient(circle at 72% 24%, rgba(99, 102, 241, 0.32), transparent 52%), linear-gradient(160deg, #13151F 0%, #1E2233 55%, #0D0E14 100%);
  color: #FFFFFF;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  cursor: pointer;
  border: 1px solid rgba(255,255,255,0.12);
}
.ms-pvid-play {
  align-self: center;
  margin: 12px 0 8px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.22);
  border: 1.5px solid rgba(255, 255, 255, 0.55);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  transition: transform 0.16s ease, background 0.16s ease;
}
.ms-pvid:hover .ms-pvid-play {
  transform: scale(1.07);
  background: rgba(255, 255, 255, 0.32);
}
.ms-pvid-desc {
  font-size: 12.5px;
  line-height: 1.5;
  color: rgba(248, 250, 252, 0.92);
  text-align: center;
  padding: 0 8px;
}
.ms-pvid-bar {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.78);
  font-variant-numeric: tabular-nums;
}
.ms-pvid-track {
  flex: 1;
  height: 3px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.24);
  overflow: hidden;
}
.ms-pvid-fill {
  width: 36%;
  height: 100%;
  background: #38BDF8;
  transition: width 0.5s ease;
}
.ms-pvid.is-playing .ms-pvid-fill {
  width: 82%;
}

/* 红包与转账 */
.ms-hb-card {
  width: 220px;
  max-width: 100%;
  border-radius: 8px;
  overflow: hidden;
  background: linear-gradient(135deg, #FA9D3B 0%, #F28526 100%);
  color: #FFFFFF;
  cursor: pointer;
  user-select: none;
  box-shadow: 0 3px 10px rgba(242, 133, 38, 0.25);
}
.ms-hb-card.is-opened {
  opacity: 0.78;
}
.ms-hb-main {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 13px;
}
.ms-hb-ico {
  width: 34px;
  height: 38px;
  border-radius: 5px;
  background: #E4513B;
  border: 1px solid rgba(255, 224, 150, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  flex: 0 0 auto;
}
.ms-hb-title {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
}
.ms-hb-sub {
  font-size: 11.5px;
  opacity: 0.9;
  margin-top: 2px;
}
.ms-hb-foot {
  padding: 3px 13px;
  background: rgba(0, 0, 0, 0.08);
  font-size: 10.5px;
  opacity: 0.88;
}

/* 语音条 */
.ms-voice-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ms-msg-row.is-self .ms-voice-wrap {
  align-items: flex-end;
}
.ms-voice-bar {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 86px;
  cursor: pointer;
  user-select: none;
  font-variant-numeric: tabular-nums;
}
.ms-voice-trans {
  padding: 5px 9px;
  border-radius: 6px;
  background: var(--ms-bg-elev);
  color: var(--ms-ink-2);
  font-size: 12.5px;
  line-height: 1.45;
  border: 1px solid var(--ms-line-soft);
}

/* 表情包贴纸 */
.ms-sticker {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 96px;
  max-width: 150px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1.5px dashed var(--ms-line);
  background: var(--ms-bg-elev);
  text-align: center;
  gap: 4px;
}
.ms-sticker-emo { font-size: 26px; line-height: 1.1; }
.ms-sticker-txt { font-size: 11.5px; color: var(--ms-ink-2); line-height: 1.3; }

/* 定位 / 文件 / 链接小卡 */
.ms-util-card {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 230px;
  max-width: 100%;
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--ms-bg-elev);
  border: 1px solid var(--ms-line);
  color: var(--ms-ink);
}
.ms-util-ico {
  width: 34px;
  height: 34px;
  border-radius: 7px;
  background: rgba(59, 130, 246, 0.12);
  color: #3B82F6;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
  flex: 0 0 auto;
}
.ms-util-meta { min-width: 0; flex: 1; }
.ms-util-t { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ms-util-s { font-size: 11px; color: var(--ms-ink-3); margin-top: 1px; }

/* ============================================================
   组件 C：百度贴吧 & 论坛盖楼
   ============================================================ */
.ms-tieba-top {
  padding: 12px 15px 11px;
  border-bottom: 1px solid var(--ms-line);
  background: var(--ms-bg);
}
.ms-tieba-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.ms-tieba-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px 3px 4px;
  border-radius: 999px;
  background: rgba(51, 133, 255, 0.1);
  color: #3385FF;
  font-size: 12.5px;
  font-weight: 600;
}
.ms-card.ms-dark .ms-tieba-chip {
  background: rgba(51, 133, 255, 0.18);
  color: #69A7FF;
}
.ms-tieba-logo {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #3385FF;
  color: #FFFFFF;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.ms-btn-follow {
  padding: 3px 11px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  background: #3385FF;
  color: #FFFFFF;
}
.ms-tieba-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--ms-ink);
  line-height: 1.45;
}

.ms-floor {
  padding: 13px 15px;
  border-bottom: 1px solid var(--ms-line-soft);
}
.ms-floor:last-child { border-bottom: 0; }
.ms-floor-hdr {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 8px;
}
.ms-floor-info { flex: 1; min-width: 0; }
.ms-floor-name {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ms-ink);
}
.ms-floor-sub {
  font-size: 11px;
  color: var(--ms-ink-3);
  margin-top: 1px;
}
.ms-floor-body {
  padding-left: 45px;
  font-size: 14.5px;
  line-height: 1.68;
  color: var(--ms-ink);
  word-break: break-word;
}
.ms-lzl {
  margin: 9px 0 2px 45px;
  padding: 8px 11px;
  border-radius: 8px;
  background: var(--ms-bg-sub);
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  line-height: 1.55;
}
.ms-lzl-item { word-break: break-word; }
.ms-lzl-user {
  color: #3385FF;
  font-weight: 600;
}
.ms-card.ms-dark .ms-lzl-user { color: #69A7FF; }

/* NGA / 匿名论坛风 */
.ms-app-forum {
  --ms-bg: #FFFDF8;
  --ms-bg-sub: #F6EFE2;
  --ms-line: rgba(139, 90, 43, 0.16);
  --ms-line-soft: rgba(139, 90, 43, 0.1);
}
.ms-card.ms-dark.ms-app-forum {
  --ms-bg: #1B1916;
  --ms-bg-sub: #25211C;
  --ms-line: rgba(212, 163, 115, 0.18);
  --ms-line-soft: rgba(212, 163, 115, 0.1);
}
.ms-forum-hdr {
  padding: 11px 15px;
  background: var(--ms-bg-sub);
  border-bottom: 1px solid var(--ms-line);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ms-forum-board {
  padding: 2px 8px;
  border-radius: 5px;
  background: #8B5A2B;
  color: #FFFFFF;
  font-size: 11.5px;
  font-weight: 600;
}
.ms-forum-quote {
  margin-bottom: 8px;
  padding: 7px 10px;
  border-left: 3px solid #C89B6E;
  background: var(--ms-bg-sub);
  border-radius: 4px;
  font-size: 12.5px;
  color: var(--ms-ink-2);
}
.ms-spoiler {
  margin-top: 6px;
  border: 1px dashed var(--ms-line);
  border-radius: 6px;
  overflow: hidden;
}
.ms-spoiler-btn {
  padding: 5px 10px;
  background: var(--ms-bg-sub);
  font-size: 12px;
  font-weight: 600;
  color: var(--ms-ink-2);
  cursor: pointer;
  user-select: none;
}
.ms-spoiler-body {
  display: none;
  padding: 8px 10px;
  font-size: 13px;
}
.ms-spoiler.is-open .ms-spoiler-body { display: block; }

/* ============================================================
   组件 D：朋友圈 / 微博 / X / 知乎 / 小红书
   ============================================================ */
.ms-moments-hdr {
  padding: 10px 15px;
  border-bottom: 1px solid var(--ms-line-soft);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 650;
  font-size: 14px;
  color: var(--ms-ink-2);
}
.ms-moment-item {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 14px 15px;
  border-bottom: 1px solid var(--ms-line-soft);
}
.ms-moment-item:last-child { border-bottom: 0; }
.ms-moment-main { flex: 1; min-width: 0; }
.ms-moment-name {
  font-size: 14.5px;
  font-weight: 700;
  color: #576B95;
  margin-bottom: 4px;
}
.ms-card.ms-dark .ms-moment-name { color: #859CC9; }
.ms-moment-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--ms-ink-3);
}
.ms-moment-act {
  padding: 1px 8px;
  border-radius: 4px;
  background: var(--ms-bg-sub);
  color: #576B95;
  font-weight: 700;
  letter-spacing: 1px;
}
.ms-moment-box {
  margin-top: 8px;
  padding: 7px 10px;
  border-radius: 5px;
  background: var(--ms-bg-sub);
  font-size: 13px;
  line-height: 1.55;
}
.ms-moment-likes {
  color: #576B95;
  font-weight: 600;
  font-size: 12.5px;
  padding-bottom: 5px;
  margin-bottom: 5px;
  border-bottom: 1px solid var(--ms-line-soft);
}
.ms-card.ms-dark .ms-moment-likes { color: #859CC9; }

/* 微博 / X / 知乎 通用帖子区 */
.ms-feed-post {
  padding: 14px 16px 12px;
}
.ms-feed-hdr {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.ms-feed-author { flex: 1; min-width: 0; }
.ms-feed-name {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 14.5px;
  font-weight: 700;
}
.ms-app-weibo .ms-feed-name { color: #F26D5F; }
.ms-feed-sub {
  font-size: 11.5px;
  color: var(--ms-ink-3);
}
.ms-feed-text {
  font-size: 14.5px;
  line-height: 1.68;
  word-break: break-word;
}
.ms-feed-text > div + div { margin-top: 8px; }
.ms-stats-bar {
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding: 9px 12px;
  border-top: 1px solid var(--ms-line-soft);
  border-bottom: 1px solid var(--ms-line-soft);
  font-size: 12.5px;
  color: var(--ms-ink-2);
}
.ms-cmt-list {
  padding: 10px 16px 12px;
  background: var(--ms-bg-sub);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ms-cmt-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
}
.ms-cmt-main { flex: 1; min-width: 0; font-size: 13.5px; }
.ms-cmt-user {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 650;
  color: var(--ms-ink-2);
  margin-bottom: 2px;
}
.ms-cmt-subs {
  margin-top: 6px;
  padding: 6px 9px;
  border-radius: 6px;
  background: var(--ms-quote-bg);
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12.5px;
}

/* 热搜榜 */
.ms-hs-hdr {
  padding: 12px 15px;
  background: linear-gradient(135deg, #FF8200 0%, #FF4D4F 100%);
  color: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.ms-hs-title { font-size: 15px; font-weight: 800; letter-spacing: 0.03em; }
.ms-hs-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9.5px 15px;
  border-bottom: 1px solid var(--ms-line-soft);
  font-size: 13.5px;
}
.ms-hs-row:last-child { border-bottom: 0; }
.ms-hs-rank {
  width: 22px;
  font-weight: 800;
  font-style: italic;
  color: var(--ms-ink-3);
  text-align: center;
  flex: 0 0 auto;
}
.ms-hs-rank.top-1 { color: #E6162D; font-size: 15px; }
.ms-hs-rank.top-2 { color: #FF5500; font-size: 14.5px; }
.ms-hs-rank.top-3 { color: #FF9406; font-size: 14px; }
.ms-hs-word { flex: 1; min-width: 0; font-weight: 500; }
.ms-hs-heat { font-size: 11.5px; color: var(--ms-ink-3); font-variant-numeric: tabular-nums; }
.ms-hs-tag {
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 700;
  color: #FFF;
}
.ms-hs-bao { background: #BD0000; }
.ms-hs-fei { background: #FF5500; }
.ms-hs-re { background: #FF9406; }
.ms-hs-xin { background: #FF3852; }
.ms-hs-jian { background: #0099FF; }

/* 知乎专属 */
.ms-zh-q {
  padding: 13px 16px 10px;
  border-bottom: 1px solid var(--ms-line-soft);
}
.ms-zh-qtitle { font-size: 16.5px; font-weight: 750; line-height: 1.45; }
.ms-zh-upbtn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border-radius: 6px;
  background: rgba(23, 114, 246, 0.12);
  color: #1772F6;
  font-weight: 650;
  font-size: 12.5px;
}
.ms-card.ms-dark .ms-zh-upbtn {
  background: rgba(56, 139, 253, 0.2);
  color: #58A6FF;
}

/* 小红书专属 */
.ms-xhs-cover {
  position: relative;
  min-height: 190px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  color: #FFFFFF;
}
.ms-xhs-quote-cover {
  background: radial-gradient(circle at 85% 15%, rgba(255, 36, 66, 0.26), transparent 48%), linear-gradient(145deg, #1F1D2B 0%, #2B2438 100%);
  justify-content: center;
  align-items: center;
  text-align: center;
  padding: 26px 22px;
}
.ms-xhs-quote-big {
  font-size: 18px;
  font-weight: 800;
  line-height: 1.5;
  letter-spacing: 0.02em;
}
.ms-xhs-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: rgba(0,0,0,0.42);
  color: #FFF;
  border: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
}
.ms-xhs-prev { left: 10px; }
.ms-xhs-next { right: 10px; }
.ms-xhs-btn {
  padding: 3px 12px;
  border-radius: 999px;
  border: 1px solid #FF2442;
  color: #FF2442;
  font-size: 12px;
  font-weight: 600;
}

/* ============================================================
   组件 E：抖音 & B站（伪视频舞台 + 弹幕）
   ============================================================ */
.ms-dy-stage {
  position: relative;
  min-height: 240px;
  padding: 14px 54px 14px 14px;
  background: radial-gradient(circle at 68% 25%, rgba(254, 44, 85, 0.28), transparent 46%), radial-gradient(circle at 22% 70%, rgba(37, 244, 238, 0.2), transparent 50%), linear-gradient(180deg, #12131A 0%, #090A0F 100%);
  color: #FFFFFF;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}
.ms-dy-rail {
  position: absolute;
  right: 10px;
  bottom: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 11px;
  font-size: 11px;
  text-align: center;
}
.ms-dy-ico {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(255,255,255,0.14);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
}

.ms-bili-player {
  position: relative;
  min-height: 196px;
  padding: 10px 14px 10px;
  background: radial-gradient(circle at 75% 30%, rgba(251, 114, 153, 0.25), transparent 50%), linear-gradient(160deg, #10131C 0%, #1C2230 60%, #0B0D13 100%);
  color: #FFFFFF;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}
.ms-danmaku-layer {
  display: flex;
  flex-direction: column;
  gap: 4px;
  pointer-events: none;
  opacity: 0.92;
  transition: opacity 0.2s ease;
}
.ms-danmaku-layer.is-off { opacity: 0; }
.ms-dm-row {
  display: flex;
  gap: 16px;
  flex-wrap: nowrap;
  overflow: hidden;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.95);
}
.ms-dm-toggle {
  padding: 1px 7px;
  border-radius: 4px;
  background: #FB7299;
  color: #FFF;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  user-select: none;
}
.ms-dm-toggle.is-off {
  background: rgba(255,255,255,0.2);
}

/* ============================================================
   组件 F：闲鱼 / 外卖订单 / 新闻与蓝底警情通报
   ============================================================ */
.ms-xy-hdr {
  padding: 10px 14px;
  background: #FFE60F;
  color: #111111;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 800;
  font-size: 14px;
}
.ms-xy-price {
  color: #FF4422;
  font-size: 21px;
  font-weight: 800;
  margin: 4px 0 6px;
}

.ms-order-hdr {
  padding: 12px 15px;
  background: linear-gradient(135deg, #FFD000 0%, #FFBD00 100%);
  color: #1A1A1A;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 750;
}
.ms-order-row {
  display: flex;
  justify-content: space-between;
  padding: 6px 0;
  border-bottom: 1px dashed var(--ms-line-soft);
  font-size: 13.5px;
}

/* 蓝底白字《警情通报》 */
.ms-app-police {
  background: linear-gradient(180deg, #1B4F9C 0%, #153E7E 100%) !important;
  color: #FFFFFF !important;
  border-color: rgba(255, 255, 255, 0.24) !important;
}
.ms-police-inner {
  margin: 12px;
  padding: 18px 18px 16px;
  border: 1.5px solid rgba(255, 255, 255, 0.45);
  border-radius: 8px;
}
.ms-police-title {
  text-align: center;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0.22em;
  padding-bottom: 12px;
  margin-bottom: 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.35);
}
.ms-police-body {
  font-size: 14px;
  line-height: 1.85;
  color: rgba(255, 255, 255, 0.96);
}
.ms-police-body > div + div { margin-top: 8px; }
.ms-police-sign {
  margin-top: 16px;
  text-align: right;
  font-size: 13px;
  line-height: 1.5;
  opacity: 0.92;
}


/* 网易云音乐黑胶卡片 */
.ms-music-top {
  padding: 16px;
  background: radial-gradient(circle at 20% 25%, rgba(220, 38, 38, 0.34), transparent 52%), linear-gradient(145deg, #1A1618 0%, #111216 100%);
  color: #FFFFFF;
  display: flex;
  align-items: center;
  gap: 14px;
}
.ms-vinyl {
  width: 62px;
  height: 62px;
  border-radius: 50%;
  background: radial-gradient(circle, #18181B 0 18%, #DC2626 19% 36%, #111113 37% 68%, #27272A 69% 71%, #09090B 72% 100%);
  box-shadow: 0 6px 18px rgba(0,0,0,0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 62px;
  cursor: pointer;
  color: #FFF;
  font-size: 13px;
}
.ms-vinyl.is-spinning {
  animation: ms-spin 6s linear infinite;
}
@keyframes ms-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.ms-music-meta { flex: 1; min-width: 0; }
.ms-music-song { font-size: 15.5px; font-weight: 750; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ms-music-artist { font-size: 12px; opacity: 0.72; margin-top: 2px; }
.ms-music-lyric {
  margin-top: 7px;
  padding-top: 7px;
  border-top: 1px solid rgba(255,255,255,0.12);
  font-size: 12.5px;
  color: rgba(255,255,255,0.88);
  font-style: italic;
}

/* 直播间卡片 */
.ms-live-stage {
  position: relative;
  min-height: 180px;
  padding: 12px 14px;
  background: radial-gradient(circle at 78% 22%, rgba(236, 72, 153, 0.3), transparent 48%), linear-gradient(165deg, #11131D 0%, #191D2E 58%, #0C0D14 100%);
  color: #FFFFFF;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.ms-live-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  background: linear-gradient(135deg, #FF2E63, #FF6B6B);
  color: #FFF;
  font-size: 11px;
  font-weight: 700;
}
.ms-live-chat {
  padding: 10px 14px 12px;
  background: #12131A;
  color: #E5E7EB;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
}
.ms-live-gift {
  padding: 5px 10px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(245, 158, 11, 0.26), rgba(236, 72, 153, 0.18));
  border: 1px solid rgba(251, 191, 36, 0.38);
  color: #FDE68A;
  font-weight: 650;
  font-size: 12px;
}
.ms-live-msg-user { color: #7DD3FC; font-weight: 600; }

/* 电子邮件卡片 */
.ms-email-hdr {
  padding: 13px 16px 11px;
  border-bottom: 1px solid var(--ms-line);
  background: var(--ms-bg-sub);
}
.ms-email-subj { font-size: 16px; font-weight: 750; margin-bottom: 6px; }
.ms-email-meta { font-size: 12px; color: var(--ms-ink-2); line-height: 1.55; }

/* 灯箱（原生 <dialog> + 旧环境回退） */
#ms-media-lightbox {
  position: fixed;
  inset: 0;
  z-index: 20080;
  margin: 0;
  padding: 20px;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  border: 0;
  background: rgba(8, 10, 16, 0.8);
  backdrop-filter: blur(10px);
  color: #FFFFFF;
}
#ms-media-lightbox:not([open]):not(.is-open) { display: none; }
#ms-media-lightbox[open],
#ms-media-lightbox.is-open {
  display: flex;
  align-items: center;
  justify-content: center;
}
#ms-media-lightbox:modal {
  overscroll-behavior: contain;
}
#ms-media-lightbox::backdrop {
  background: rgba(8, 10, 16, 0.78);
  backdrop-filter: blur(10px);
  overflow: hidden;
  overscroll-behavior: contain;
}
#ms-media-lightbox .ms-lb-card {
  width: min(92vw, 460px);
  min-height: 290px;
  border-radius: 18px;
  overflow: hidden;
  box-shadow: 0 32px 80px rgba(0, 0, 0, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.18);
  cursor: default;
}
#ms-media-lightbox .ms-lb-close {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: rgba(8, 10, 16, 0.56);
  color: #FFFFFF;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
#ms-media-lightbox .ms-lb-close:hover { background: rgba(255, 255, 255, 0.2); }
#ms-media-lightbox .ms-lb-close:focus-visible { outline: 2px solid #FFFFFF; outline-offset: 2px; }

/* ============================================================
   组件 H：豆瓣小组 / 豆瓣评分
   ============================================================ */
.ms-app-douban,
.ms-app-douban-media { --ms-db: #2E7D4F; --ms-db-soft: rgba(46, 125, 79, 0.10); }
.ms-card.ms-dark.ms-app-douban,
.ms-card.ms-dark.ms-app-douban-media { --ms-db: #63C08C; --ms-db-soft: rgba(99, 192, 140, 0.14); }
.ms-db-top {
  padding: 14px 16px 12px;
  background: linear-gradient(180deg, var(--ms-db-soft), transparent);
  border-bottom: 1px solid var(--ms-line-soft);
}
.ms-db-grp { display: flex; align-items: center; gap: 9px; }
.ms-db-logo {
  flex: 0 0 30px;
  width: 30px; height: 30px;
  border-radius: 8px;
  background: var(--ms-db);
  color: #FFFFFF;
  display: flex; align-items: center; justify-content: center;
  font-size: 15px; font-weight: 800; letter-spacing: 0;
}
.ms-db-gname { font-size: 13.5px; font-weight: 700; color: var(--ms-db); line-height: 1.3; }
.ms-db-gsub { font-size: 10.5px; color: var(--ms-ink-3); margin-top: 1px; }
.ms-db-follow {
  margin-left: auto;
  padding: 4px 11px;
  border-radius: 999px;
  background: var(--ms-db);
  color: #FFFFFF;
  font-size: 11px;
  font-weight: 650;
  white-space: nowrap;
}
.ms-db-title { margin-top: 10px; font-size: 17px; font-weight: 750; line-height: 1.45; }
.ms-db-tmeta { margin-top: 5px; font-size: 11px; color: var(--ms-ink-3); }
.ms-app-douban .ms-floor { padding: 13px 16px 12px; border-top: 1px solid var(--ms-line-soft); }
.ms-app-douban .ms-floor:first-of-type { border-top: 0; }
.ms-app-douban .ms-floor-name > span:first-child { color: var(--ms-db); font-weight: 700; }
.ms-db-floor-no { margin-left: auto; font-size: 10.5px; color: var(--ms-ink-3); font-weight: 400; }
.ms-db-actions { display: flex; gap: 16px; margin-top: 8px; font-size: 11px; color: var(--ms-ink-3); }
.ms-db-lzl {
  margin: 8px 0 0 42px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--ms-db-soft);
  font-size: 12.5px;
  line-height: 1.7;
}
.ms-db-lzl .ms-lzl-item + .ms-lzl-item { margin-top: 3px; }

/* 豆瓣评分卡 */
.ms-db-hero { display: flex; gap: 14px; padding: 16px 16px 10px; }
.ms-db-poster {
  position: relative;
  flex: 0 0 92px;
  width: 92px; height: 130px;
  border-radius: 9px;
  overflow: hidden;
  padding: 9px;
  display: flex;
  align-items: flex-end;
  color: #FFFFFF;
  font-size: 10.5px;
  line-height: 1.4;
  background: linear-gradient(150deg, #3E6B53, #1F3A2C);
  box-shadow: 0 12px 26px -16px rgba(0, 0, 0, 0.65);
}
.ms-db-poster b {
  position: absolute;
  top: 7px; right: 9px;
  font-size: 23px;
  font-weight: 800;
  opacity: 0.88;
  letter-spacing: 0;
}
.ms-db-poster span { position: relative; z-index: 1; text-shadow: 0 1px 6px rgba(0,0,0,0.35); }
.ms-db-info { flex: 1; min-width: 0; }
.ms-db-kicker { font-size: 10.5px; font-weight: 700; letter-spacing: 0.1em; color: var(--ms-db); }
.ms-db-name { margin-top: 3px; font-size: 19px; font-weight: 800; line-height: 1.35; }
.ms-db-sub { margin-top: 4px; font-size: 11.5px; color: var(--ms-ink-2); line-height: 1.65; }
.ms-db-score-row { display: flex; align-items: flex-end; gap: 9px; margin-top: 9px; flex-wrap: wrap; }
.ms-db-score {
  font-size: 32px;
  font-weight: 800;
  line-height: 0.95;
  color: var(--ms-db);
  font-variant-numeric: tabular-nums;
}
.ms-db-stars { color: #E8A33D; font-size: 13px; letter-spacing: 1px; line-height: 1.2; }
.ms-db-score-sub { font-size: 10.5px; color: var(--ms-ink-3); }
.ms-db-dist { padding: 2px 16px 10px; }
.ms-db-dist-row { display: flex; align-items: center; gap: 8px; margin-top: 4px; font-size: 10.5px; color: var(--ms-ink-3); }
.ms-db-dist-row > span:first-child { width: 26px; }
.ms-db-dist-bar { flex: 1; height: 4px; border-radius: 2px; background: var(--ms-line); overflow: hidden; }
.ms-db-dist-bar i { display: block; height: 100%; border-radius: 2px; background: var(--ms-db); }
.ms-db-dist-row > span:last-child { width: 30px; text-align: right; }
.ms-db-intro {
  padding: 11px 16px 13px;
  border-top: 1px solid var(--ms-line-soft);
  font-size: 13px;
  line-height: 1.8;
  color: var(--ms-ink-2);
}
.ms-db-sec {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 16px 5px;
  border-top: 1px solid var(--ms-line);
  font-size: 13px;
  font-weight: 700;
}
.ms-db-sec em { font-style: normal; font-size: 10.5px; color: var(--ms-ink-3); font-weight: 400; }
.ms-db-review { display: flex; gap: 10px; padding: 10px 16px 11px; border-top: 1px solid var(--ms-line-soft); }
.ms-db-rv-main { flex: 1; min-width: 0; }
.ms-db-rv-hdr { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 650; }
.ms-db-rv-stars { color: #E8A33D; font-size: 11px; letter-spacing: 0.5px; }
.ms-db-rv-txt { margin-top: 3px; font-size: 13px; line-height: 1.75; color: var(--ms-ink-2); }
.ms-db-rv-ftr { display: flex; gap: 13px; margin-top: 5px; font-size: 10.5px; color: var(--ms-ink-3); }

/* ============================================================
   组件 I：淘宝商品与评价
   ============================================================ */
.ms-app-taobao { --ms-tb: #FF5000; --ms-tb-soft: rgba(255, 80, 0, 0.08); }
.ms-card.ms-dark.ms-app-taobao { --ms-tb: #FF7A45; --ms-tb-soft: rgba(255, 122, 69, 0.12); }
.ms-tb-gallery { padding: 10px 14px 0; }
.ms-tb-main { position: relative; height: 186px; border-radius: 11px; overflow: hidden; background: var(--ms-bg-sub); }
.ms-tb-main .ms-pimg { position: absolute; inset: 0; margin: 0; border-radius: 0; }
.ms-tb-thumbs { display: flex; gap: 6px; margin-top: 7px; overflow-x: auto; padding-bottom: 2px; }
.ms-tb-thumb {
  flex: 0 0 44px;
  width: 44px; height: 44px;
  border-radius: 6px;
  overflow: hidden;
  border: 1.5px solid transparent;
  opacity: 0.7;
  cursor: pointer;
  background: var(--ms-bg-sub);
}
.ms-tb-thumb.is-on { border-color: var(--ms-tb); opacity: 1; }
.ms-tb-thumb .ms-pimg { height: 100%; margin: 0; border-radius: 0; }
.ms-tb-pricebox { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; padding: 12px 15px 5px; }
.ms-tb-price { color: var(--ms-tb); font-size: 27px; font-weight: 800; line-height: 1; letter-spacing: -0.01em; }
.ms-tb-price small { font-size: 15px; font-weight: 700; margin-right: 1px; }
.ms-tb-orig { font-size: 11.5px; color: var(--ms-ink-3); text-decoration: line-through; }
.ms-tb-sales { margin-left: auto; font-size: 11px; color: var(--ms-ink-3); }
.ms-tb-title { padding: 1px 15px 10px; font-size: 15px; font-weight: 700; line-height: 1.55; }
.ms-tb-shop {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0 15px 11px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--ms-bg-sub);
}
.ms-tb-shop .ms-ava { border-radius: 8px; }
.ms-tb-shop-name { font-size: 12.5px; font-weight: 650; line-height: 1.35; }
.ms-tb-shop-sub { font-size: 10px; color: var(--ms-ink-3); margin-top: 1px; }
.ms-tb-go {
  margin-left: auto;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--ms-tb);
  color: #FFFFFF;
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
}
.ms-tb-specs { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 15px 12px; }
.ms-tb-spec {
  padding: 4px 9px;
  border-radius: 6px;
  border: 1px solid var(--ms-line-soft);
  background: var(--ms-bg-sub);
  font-size: 11px;
  color: var(--ms-ink-2);
}
.ms-tb-desc { padding: 0 15px 12px; font-size: 13px; line-height: 1.8; color: var(--ms-ink-2); }
.ms-tb-sec {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 15px 6px;
  border-top: 1px solid var(--ms-line);
  font-size: 13px;
  font-weight: 700;
}
.ms-tb-sec em { margin-left: auto; font-style: normal; font-size: 10.5px; font-weight: 400; color: var(--ms-ink-3); }
.ms-tb-review { padding: 10px 15px 11px; border-top: 1px solid var(--ms-line-soft); }
.ms-tb-rv-hdr { display: flex; align-items: center; gap: 8px; }
.ms-tb-rv-name { display: flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 650; }
.ms-tb-rv-stars { color: var(--ms-tb); font-size: 11px; letter-spacing: 0.5px; }
.ms-tb-rv-txt { margin-top: 5px; font-size: 13px; line-height: 1.75; }
.ms-tb-rv-sub {
  margin-top: 6px;
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--ms-bg-sub);
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--ms-ink-2);
}
.ms-tb-rv-sub b { color: var(--ms-tb); font-weight: 650; }
.ms-tb-qa { padding: 10px 15px 14px; border-top: 1px solid var(--ms-line-soft); }
.ms-tb-q { font-size: 13px; font-weight: 650; line-height: 1.6; margin-bottom: 5px; }
.ms-tb-q b { color: var(--ms-tb); margin-right: 3px; }
.ms-tb-a {
  position: relative;
  padding-left: 16px;
  margin-top: 3px;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--ms-ink-2);
}
.ms-tb-a::before {
  content: "答";
  position: absolute;
  left: 0;
  color: var(--ms-tb);
  font-size: 11px;
  font-weight: 700;
}




/* 补齐评论工具栏、B站数据栏与评论头样式 */
.ms-cmt-tools {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 6px;
  font-size: 11.5px;
  color: var(--ms-ink-3);
}
.ms-cmt-like {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}
.ms-bili-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 14px;
  padding: 0 16px 10px;
  font-size: 11.5px;
  color: var(--ms-ink-3);
  font-variant-numeric: tabular-nums;
}
.ms-bili-part {
  padding: 1px 8px;
  border-radius: 999px;
  background: rgba(251, 114, 153, 0.12);
  color: #FB7299;
  font-weight: 600;
}
.ms-cmt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px 8px;
  background: var(--ms-bg-sub);
  border-bottom: 1px solid var(--ms-line-soft);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ms-ink);
}
.ms-cmt-tabs {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--ms-ink-3);
}
.ms-cmt-tabs .is-on {
  color: var(--ms-ink);
  font-weight: 700;
}
.ms-timecode {
  color: #2563EB;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.ms-card.ms-dark .ms-timecode { color: #60A5FA; }

/* ============================================================
   组件 J：LINE 聊天（经典浅蓝背景 + 嫩绿己方气泡 + 已读/未读 √/×）
   ============================================================ */
.ms-app-line {
  --ms-bg-sub: #8CABD8;
}
.ms-app-line .ms-chat-hdr {
  background: rgba(140, 171, 216, 0.96);
  border-bottom-color: rgba(15, 23, 42, 0.08);
}
.ms-app-line .ms-chat-hdr,
.ms-app-line .ms-chat-hdr-l,
.ms-app-line .ms-chat-hdr-r,
.ms-app-line .ms-chat-title {
  color: #10203A;
}
.ms-app-line .ms-chat-sub { color: rgba(16, 32, 58, 0.72); }
.ms-app-line .ms-chat-sys {
  background: rgba(16, 32, 58, 0.24);
  color: #F8FAFC;
  border-radius: 999px;
}
.ms-app-line .ms-msg-meta { color: rgba(16, 32, 58, 0.78); }
.ms-app-line .ms-msg-bub {
  border-radius: 16px;
  background: #FFFFFF;
  color: #111827;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.09);
}
.ms-app-line .ms-msg-row.is-self .ms-msg-bub {
  background: #8DE563;
  color: #0F1F0B;
}
.ms-line-bub-wrap {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  max-width: 100%;
}
.ms-msg-row.is-self .ms-line-bub-wrap {
  flex-direction: row-reverse;
}
.ms-line-status {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  font-size: 10px;
  line-height: 1.25;
  white-space: nowrap;
  flex: 0 0 auto;
  padding-bottom: 2px;
  font-variant-numeric: tabular-nums;
}
.ms-msg-row.is-self .ms-line-status { align-items: flex-end; }
.ms-line-read {
  font-weight: 700;
  color: #0F2847;
}
.ms-line-unread {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-weight: 600;
  color: rgba(16, 32, 58, 0.56);
}
.ms-line-unread::before {
  content: "";
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: rgba(16, 32, 58, 0.35);
}
.ms-line-time {
  color: rgba(16, 32, 58, 0.62);
}
.ms-card.ms-dark.ms-app-line {
  --ms-bg-sub: #121722;
}
.ms-card.ms-dark.ms-app-line .ms-chat-hdr {
  background: #171D2A;
  border-bottom-color: rgba(255, 255, 255, 0.07);
}
.ms-card.ms-dark.ms-app-line .ms-chat-hdr,
.ms-card.ms-dark.ms-app-line .ms-chat-hdr-l,
.ms-card.ms-dark.ms-app-line .ms-chat-hdr-r,
.ms-card.ms-dark.ms-app-line .ms-chat-title {
  color: #EEF2FA;
}
.ms-card.ms-dark.ms-app-line .ms-chat-sub,
.ms-card.ms-dark.ms-app-line .ms-msg-meta {
  color: #93A0B8;
}
.ms-card.ms-dark.ms-app-line .ms-chat-sys {
  background: rgba(255, 255, 255, 0.1);
  color: #C7D0E0;
}
.ms-card.ms-dark.ms-app-line .ms-msg-bub {
  background: #232A38;
  color: #F1F5F9;
}
.ms-card.ms-dark.ms-app-line .ms-msg-row.is-self .ms-msg-bub {
  background: #1F9D55;
  color: #F5FFF8;
}
.ms-card.ms-dark.ms-app-line .ms-line-read { color: #6EE7B7; }
.ms-card.ms-dark.ms-app-line .ms-line-unread { color: #7B879D; }
.ms-card.ms-dark.ms-app-line .ms-line-unread::before { background: #64748B; }
.ms-card.ms-dark.ms-app-line .ms-line-time { color: #7B879D; }

/* ============================================================
   组件 K：YouTube 长视频卡片
   ============================================================ */
.ms-app-youtube { --ms-yt: #FF0000; }
.ms-card.ms-dark.ms-app-youtube { --ms-yt: #FF4E45; }
.ms-yt-stage {
  position: relative;
  min-height: 210px;
  padding: 12px 14px 10px;
  background: radial-gradient(circle at 78% 22%, rgba(255, 0, 0, 0.22), transparent 50%), linear-gradient(160deg, #111216 0%, #1B1D24 58%, #090A0D 100%);
  color: #FFFFFF;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  cursor: pointer;
}
.ms-yt-logo {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.ms-yt-playtag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 15px;
  border-radius: 4px;
  background: #FF0000;
  color: #FFFFFF;
  font-size: 9px;
}
.ms-yt-fill { background: #FF0000 !important; }
.ms-chapters {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.ms-chap-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.88);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.ms-chap-btn.is-on {
  background: rgba(255, 0, 0, 0.26);
  border-color: rgba(255, 80, 80, 0.65);
  color: #FFFFFF;
}
.ms-yt-sub-btn {
  padding: 5px 13px;
  border-radius: 999px;
  background: var(--ms-ink);
  color: var(--ms-bg);
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
}
.ms-yt-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 16px 12px;
}
.ms-yt-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--ms-bg-sub);
  border: 1px solid var(--ms-line-soft);
  color: var(--ms-ink);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* ============================================================
   组件 L：Pornhub 强制暗夜黑橙视频卡片（color-scheme: only dark）
   ============================================================ */
.ms-app-pornhub {
  --ms-bg: #0D0D0D;
  --ms-bg-sub: #161616;
  --ms-bg-elev: #1E1E1E;
  --ms-ink: #F2F2F2;
  --ms-ink-2: #B8B8B8;
  --ms-ink-3: #858585;
  --ms-line: rgba(255, 255, 255, 0.10);
  --ms-line-soft: rgba(255, 255, 255, 0.06);
  --ms-quote-bg: rgba(255, 255, 255, 0.06);
  color-scheme: only dark;
  background: #0D0D0D;
  color: #F2F2F2;
}
.ms-ph-stage {
  position: relative;
  min-height: 215px;
  padding: 12px 14px 10px;
  background: radial-gradient(circle at 75% 24%, rgba(255, 144, 0, 0.22), transparent 52%), linear-gradient(165deg, #0A0A0A 0%, #171410 56%, #050505 100%);
  color: #FFFFFF;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  cursor: pointer;
}
.ms-ph-brand {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: -0.02em;
}
.ms-ph-brand b {
  padding: 1px 5px;
  border-radius: 4px;
  background: #FF9000;
  color: #000000;
  font-weight: 900;
}
.ms-ph-heat {
  width: 100%;
  height: 24px;
  display: block;
  margin-bottom: -4px;
  opacity: 0.78;
}
.ms-ph-fill { background: #FF9000 !important; }
.ms-app-pornhub .ms-chap-btn.is-on {
  background: rgba(255, 144, 0, 0.28);
  border-color: #FF9000;
}
.ms-ph-meter-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 6px;
  font-size: 12px;
  color: var(--ms-ink-2);
  font-variant-numeric: tabular-nums;
}
.ms-ph-meter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #4ADE80;
  font-weight: 700;
}
.ms-ph-meter-track {
  width: 58px;
  height: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
}
.ms-ph-meter-fill {
  display: block;
  height: 100%;
  background: #22C55E;
}
.ms-tag-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 9px;
}
.ms-tag-chip {
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid var(--ms-line);
  color: var(--ms-ink-2);
  font-size: 11px;
  font-weight: 500;
}

/* ============================================================
   组件 M：Pixiv 插画画廊卡片
   ============================================================ */
.ms-app-pixiv { --ms-px: #0096FA; --ms-px-soft: rgba(0, 150, 250, 0.10); }
.ms-card.ms-dark.ms-app-pixiv { --ms-px: #38BDF8; --ms-px-soft: rgba(56, 189, 248, 0.14); }
.ms-px-stage {
  position: relative;
  min-height: 230px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  color: #FFFFFF;
  cursor: zoom-in;
}
.ms-px-stage::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(8, 10, 16, 0.18) 0%, transparent 40%, rgba(8, 10, 16, 0.72) 100%);
  pointer-events: none;
}
.ms-px-stage > * { position: relative; z-index: 1; }
.ms-px-r18 {
  padding: 2px 8px;
  border-radius: 999px;
  background: #FF3B5C;
  color: #FFFFFF;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.04em;
}
.ms-px-tag {
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--ms-px-soft);
  color: var(--ms-px);
  font-size: 11.5px;
  font-weight: 600;
}
.ms-px-follow {
  padding: 4px 13px;
  border-radius: 999px;
  background: var(--ms-px);
  color: #FFFFFF;
  font-size: 11.5px;
  font-weight: 700;
}

/* ============================================================
   组件 N：创作者赞助订阅（Fanbox / Fantia / OnlyFans）
   ============================================================ */
.ms-app-fanbox {
  --ms-sub-accent: #D99B00;
  --ms-sub-bg: rgba(245, 184, 0, 0.12);
  --ms-sub-ink: #7A5400;
}
.ms-card.ms-dark.ms-app-fanbox {
  --ms-sub-accent: #FACC15;
  --ms-sub-bg: rgba(250, 204, 21, 0.14);
  --ms-sub-ink: #FDE047;
}
.ms-app-fantia {
  --ms-sub-accent: #1EA96E;
  --ms-sub-bg: rgba(30, 169, 110, 0.11);
  --ms-sub-ink: #0F7047;
}
.ms-card.ms-dark.ms-app-fantia {
  --ms-sub-accent: #34D399;
  --ms-sub-bg: rgba(52, 211, 153, 0.14);
  --ms-sub-ink: #6EE7B7;
}
.ms-app-onlyfans {
  --ms-sub-accent: #00AFF0;
  --ms-sub-bg: rgba(0, 175, 240, 0.11);
  --ms-sub-ink: #0077A8;
}
.ms-card.ms-dark.ms-app-onlyfans {
  --ms-sub-accent: #38BDF8;
  --ms-sub-bg: rgba(56, 189, 248, 0.15);
  --ms-sub-ink: #7DD3FC;
}
.ms-sub-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 16px;
  background: linear-gradient(90deg, var(--ms-sub-bg), transparent);
  border-bottom: 1px solid var(--ms-line-soft);
}
.ms-sub-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: var(--ms-sub-ink);
}
.ms-sub-tier {
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--ms-sub-accent);
  color: #FFFFFF;
  font-size: 11px;
  font-weight: 700;
}
.ms-app-fanbox .ms-sub-tier { color: #1C1400; }
.ms-sub-plans {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0 2px;
}
.ms-sub-plan {
  padding: 3px 9px;
  border-radius: 7px;
  border: 1px solid var(--ms-line);
  background: var(--ms-bg-sub);
  color: var(--ms-ink-2);
  font-size: 11.5px;
  font-weight: 600;
}
.ms-unlock-bar {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 9px;
  padding: 7px 11px;
  border-radius: 9px;
  background: var(--ms-sub-bg);
  color: var(--ms-sub-ink);
  font-size: 12px;
  font-weight: 650;
}
.ms-paywall {
  position: relative;
  margin-top: 10px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--ms-line);
  background: radial-gradient(circle at 20% 20%, rgba(148, 163, 184, 0.24), transparent 55%), linear-gradient(145deg, #1E2433 0%, #141824 100%);
  color: #F8FAFC;
  padding: 18px 16px;
  text-align: center;
}
.ms-paywall-preview {
  font-size: 12.5px;
  line-height: 1.55;
  color: rgba(248, 250, 252, 0.88);
  margin: 8px 0 12px;
  filter: blur(4px);
  user-select: none;
  transition: filter 0.22s ease;
}
.ms-paywall.is-unlocked .ms-paywall-preview {
  filter: none;
  user-select: text;
}
.ms-paywall-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
}
.ms-paywall-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 16px;
  border: 0;
  border-radius: 999px;
  background: var(--ms-sub-accent);
  color: #FFFFFF;
  font-size: 12px;
  font-weight: 700;
  transition: filter 0.16s ease, transform 0.16s ease;
}
.ms-app-fanbox .ms-paywall-btn { color: #1C1400; }
.ms-paywall-btn:hover { filter: brightness(1.06); }

/* 商品缩略图与评价头像尺寸 */
.ms-tb-thumb .ms-pimg { height: 100%; margin: 0; border-radius: 0; pointer-events: none; }
.ms-tb-thumb .ms-pimg-top, .ms-tb-thumb .ms-pimg-cap { display: none; }
.ms-tb-review .ms-ava { width: 30px; height: 30px; flex-basis: 30px; font-size: 12px; }
.ms-db-review .ms-ava { width: 32px; height: 32px; flex-basis: 32px; font-size: 12px; }

@media (max-width: 600px) {
  .ms-card, .ms-card.ms-wide {
    margin: 10px 0;
    border-radius: 14px;
    max-width: 100%;
  }
  .ms-floor-body, .ms-lzl, .ms-db-lzl {
    padding-left: 0;
    margin-left: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ms-card *,
  #ms-media-lightbox * {
    animation: none !important;
    transition-duration: 1ms !important;
  }
}
`;

  function ensureStyle() {
    try {
      let st = D.getElementById(STYLE_ID);
      if (!st) {
        st = D.createElement('style');
        st.id = STYLE_ID;
        (D.head || D.documentElement).appendChild(st);
      }
      if (st.textContent !== CSS) st.textContent = CSS;
    } catch (e) {
      console.warn('[现代媒介渲染] 样式注入失败', e);
    }
  }

  /* ============================================================
     4. 酒馆上下文与头像辅助工具
     ============================================================ */
  function stCtx() {
    try {
      const st = W.SillyTavern || window.SillyTavern;
      return st && st.getContext ? st.getContext() : null;
    } catch (e) {
      return null;
    }
  }

  function userName() {
    try {
      const node = D.getElementById('your_name');
      if (node && node.textContent && node.textContent.trim()) return node.textContent.trim();
    } catch (e) {}
    try {
      const c = stCtx();
      const n = c && (c.name1 || c.user_name || c.userName);
      if (n && String(n).trim() && String(n).trim() !== '{{user}}') return String(n).trim();
    } catch (e) {}
    return '';
  }

  function rawMes(id) {
    try {
      const c = stCtx();
      if (c && Array.isArray(c.chat) && c.chat[id]) return String(c.chat[id].mes || '');
    } catch (e) {}
    return '';
  }

  function hashStr(str) {
    let h = 5381;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return h >>> 0;
  }

  function sigOf(str) {
    return str.length + ':' + hashStr(str).toString(36);
  }

  function el(tag, cls, txt) {
    const node = D.createElement(tag);
    if (cls) node.className = cls;
    if (txt !== undefined && txt !== null) node.textContent = String(txt);
    return node;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SVG_ICONS = {
    heart: 'M12 20.5s-7.5-4.7-9.2-8.7C1.4 8.5 3.6 5 7 5c2 0 3.5 1.1 5 2.8C13.5 6.1 15 5 17 5c3.4 0 5.6 3.5 4.2 6.8-1.7 4-9.2 8.7-9.2 8.7z',
    comment: 'M21 11.5a8.4 8.4 0 0 1-1.9 5.3A8.5 8.5 0 0 1 12.5 20a8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 8.5-8.5h.5a8.5 8.5 0 0 1 8 8v.5z',
    share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13',
    repost: 'M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3',
    bookmark: 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z',
    thumbUp: 'M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88z',
    coin: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5v10m-3-7h6m-5 4h4',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    play: 'M6 4l14 8-14 8V4z',
    lock: 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z',
    unlock: 'M7 11V7a5 5 0 0 1 9.9-1M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z',
    tip: 'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
    chart: 'M18 20V10M12 20V4M6 20v-6',
    close: 'M18 6L6 18M6 6l12 12'
  };

  function svgIcon(name, size) {
    const d = SVG_ICONS[name];
    if (!d || typeof D.createElementNS !== 'function') return el('span', '', '');
    const svg = D.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.85');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ms-ico-svg');
    if (size) {
      svg.style.width = size + 'px';
      svg.style.height = size + 'px';
    }
    const p = D.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
    return svg;
  }

  function statItem(iconName, text, cls) {
    const wrap = el('span', cls ? ('ms-stat-item ' + cls) : 'ms-stat-item');
    wrap.appendChild(svgIcon(iconName));
    wrap.appendChild(el('span', '', text));
    return wrap;
  }

  function isSafeImageUrl(url) {
    const s = String(url || '').trim();
    if (!s || s.length > 150000) return false;
    if (/^https?:\/\//i.test(s)) return true;
    if (/^\/(?:characters|user|thumbnail|img|assets)\//i.test(s) || /^\/thumbnail\?/i.test(s)) return true;
    if (/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return true;
    return false;
  }

  /* ---------- 4.1 网络身份：真名 / 网名 / 头像（聊天变量） ---------- */
  const VAR_IDS = 'ms_net_ids';
  const VAR_AVATARS = 'ms_net_avatars';
  const AVA_CACHE_NAME = 'ms-social-avatar-v1';
  const AVA_LIMIT = 60;

  /* 平台标签 → 身份记录里的平台别名。同一真名登记多个网名时，
     渲染某个平台的卡片会优先挑「平台命中」的那个小号。 */
  const PLATFORM_KEYS = {
    qq: ['qq', 'qq聊天', 'qq群', 'qq私聊'],
    wechat: ['微信', 'wechat', '微信聊天', '微信群', '微信私聊', '朋友圈', '微信朋友圈'],
    line: ['line', '连我', 'line聊天', 'line群'],
    sms: ['短信', 'sms', 'imessage'],
    moments: ['朋友圈', '微信朋友圈', 'moments', '微信', 'wechat'],
    tieba: ['贴吧', '百度贴吧', 'tieba'],
    forum: ['论坛', 'nga', '校园墙', '表白墙', '匿名版', 'bbs'],
    weibo: ['微博', 'weibo'],
    hotsearch: ['热搜', '微博热搜', 'hotsearch'],
    zhihu: ['知乎', 'zhihu'],
    x: ['x', 'twitter', '推特'],
    xhs: ['小红书', 'xhs', 'rednote'],
    douyin: ['抖音', 'douyin', 'tiktok'],
    bilibili: ['b站', 'bilibili', '哔哩哔哩'],
    youtube: ['youtube', '油管'],
    pornhub: ['pornhub', 'ph'],
    pixiv: ['pixiv', 'p站'],
    fanbox: ['fanbox'],
    fantia: ['fantia'],
    onlyfans: ['onlyfans', 'of'],
    douban: ['豆瓣', 'douban', '豆友'],
    douban_media: ['豆瓣', 'douban', '豆友'],
    taobao: ['淘宝', 'taobao'],
    xianyu: ['闲鱼', 'xianyu'],
    order: ['订单', '外卖', '美团', '饿了么', 'order'],
    police: ['通报', '警情', 'police'],
    news: ['新闻', '公众号', 'news'],
    music: ['音乐', '网易云', 'qq音乐', 'spotify', 'music'],
    live: ['直播', 'live'],
    email: ['邮箱', '邮件', 'email']
  };

  /* 当前正在渲染的卡片平台；只在 renderAppBlock 的同步渲染期间有效 */
  let activePlatform = '';

  function normPlatform(v) {
    return String(v || '').trim().toLowerCase().replace(/[\s·・\-_]+/g, '');
  }

  function platformMatches(token, alias) {
    if (!token || !alias) return false;
    if (token === alias) return true;
    if (/^[a-z0-9]{1,3}$/.test(alias)) return false;
    return token.indexOf(alias) >= 0 || alias.indexOf(token) >= 0;
  }

  function recordOnPlatform(rec, platform) {
    const app = String(platform || '').trim();
    if (!rec || !app) return false;
    const aliases = (PLATFORM_KEYS[app] || [app]).map(normPlatform).filter(Boolean);
    if (!aliases.length) return false;
    const tokens = (rec.platforms || []).map(normPlatform).filter(Boolean);
    for (let i = 0; i < tokens.length; i++) {
      for (let j = 0; j < aliases.length; j++) {
        if (platformMatches(tokens[i], aliases[j])) return true;
      }
    }
    return false;
  }

  function chatVarTable() {
    const out = {};
    try {
      const c = stCtx();
      const v = c && c.chatMetadata && c.chatMetadata.variables;
      if (v && typeof v === 'object') {
        Object.keys(v).forEach(function (k) { out[k] = v[k]; });
      }
    } catch (e) {}
    try {
      const g = api('getVariables');
      const v = g ? g({ type: 'chat' }) : null;
      if (v && typeof v === 'object') {
        Object.keys(v).forEach(function (k) {
          if (out[k] === undefined) out[k] = v[k];
        });
      }
    } catch (e) {}
    return out;
  }

  function parseIdentityText(text) {
    const rows = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      const s = line.trim();
      if (!s || s.charAt(0) === '#') return;
      const parts = s.split(/[｜|]/).map(function (x) { return x.trim(); });
      if (parts.length < 2 || !parts[0] || !parts[1]) return;
      const net = parts[1].replace(/^@/, '').trim();
      if (!net) return;
      rows.push({
        real: parts[0],
        net: net,
        platforms: (parts[2] || '').split(/[,，、/\s]+/).filter(Boolean)
      });
    });
    const byReal = {};
    const byNet = {};
    rows.forEach(function (rec) {
      if (byNet[rec.net]) return;
      byNet[rec.net] = rec;
      let group = byReal[rec.real];
      if (!group) group = byReal[rec.real] = { real: rec.real, records: [], nets: [] };
      group.records.push(rec);
      group.nets.push(rec.net);
    });
    return { rows: rows, byReal: byReal, byNet: byNet };
  }

  let idState = { sig: '', rows: [], byReal: {}, byNet: {}, avatars: {} };

  function readIdentity() {
    const table = chatVarTable();
    const ids = String(table[VAR_IDS] || '');
    const rawAvatars = String(table[VAR_AVATARS] || '');
    const sig = sigOf(ids + '\u0001' + rawAvatars);
    if (sig === idState.sig) return idState;
    const parsed = parseIdentityText(ids);
    let avatars = {};
    try {
      const obj = JSON.parse(rawAvatars || '{}');
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) avatars = obj;
    } catch (e) {}
    idState = { sig: sig, rows: parsed.rows, byReal: parsed.byReal, byNet: parsed.byNet, avatars: avatars };
    return idState;
  }

  /* 同一真名下的多个网名：优先「平台命中」，否则取登记顺序第一个作为主网名 */
  function pickAlias(group, platform) {
    if (!group || !group.records || !group.records.length) return null;
    const plat = platform === undefined ? activePlatform : platform;
    if (plat) {
      for (let i = 0; i < group.records.length; i++) {
        if (recordOnPlatform(group.records[i], plat)) return group.records[i];
      }
    }
    return group.records[0];
  }

  function identityInfo(name, platform) {
    const st = readIdentity();
    const key = String(name || '').trim().replace(/^@/, '');
    if (!key) return null;
    if (st.byNet[key]) return st.byNet[key];
    return pickAlias(st.byReal[key], platform);
  }

  function avatarValue(st, key) {
    const v = st && st.avatars ? st.avatars[key] : '';
    return v ? String(v) : '';
  }

  function identityAvatar(name, platform) {
    const st = readIdentity();
    const key = String(name || '').trim().replace(/^@/, '');
    if (!key) return '';
    const plat = platform === undefined ? activePlatform : platform;
    const ok = function (u) { return isSafeImageUrl(u) ? u : ''; };

    /* 1. 键是网名：先用它自己的头像，再退到同真名的键 */
    const rec = st.byNet[key];
    if (rec) {
      const own = avatarValue(st, rec.net) || avatarValue(st, rec.real);
      return ok(own);
    }

    /* 2. 键是真名：按当前平台挑小号 → 旧版真名键（不借用其他小号的头像） */
    const group = st.byReal[key];
    if (group) {
      const picked = pickAlias(group, plat);
      let candidate = picked ? avatarValue(st, picked.net) : '';
      if (!candidate) candidate = avatarValue(st, key);
      return ok(candidate);
    }

    /* 3. 既不在对照表也不在分组里：允许直接以网名键设过头像 */
    return ok(avatarValue(st, key));
  }

  /* 渲染期将已登记真名直接解析为网名，避免昂贵且易漏/误伤正文的整树 TreeWalker */
  function displayName(name, platform) {
    const raw = String(name || '').trim();
    if (!raw) return raw;
    const hasAt = raw.charAt(0) === '@';
    const clean = hasAt ? raw.slice(1) : raw;
    const st = readIdentity();
    /* 已经是网名的原样保留：多开的小号不会被错误合并 */
    if (st.byNet[clean]) return raw;
    const rec = pickAlias(st.byReal[clean], platform);
    if (rec && rec.net && rec.net !== clean) {
      return hasAt ? ('@' + rec.net) : rec.net;
    }
    return raw;
  }

  /* 头像缓存：内存去重 + 预解码 + Cache API 持久化 */
  const avaSeen = new Map();
  const avaWarmed = new Set();
  const blobUrls = new Map();

  function warmAvatar(url) {
    const s = String(url || '');
    if (!s || !isSafeImageUrl(s)) return;
    if (!avaSeen.has(s)) {
      avaSeen.set(s, Date.now());
      try {
        const im = new W.Image();
        im.referrerPolicy = 'no-referrer';
        im.src = s;
      } catch (e) {}
      if (avaSeen.size > 120) {
        const first = avaSeen.keys().next();
        if (!first.done) avaSeen.delete(first.value);
      }
    }
    if (!/^https?:/i.test(s) || avaWarmed.has(s) || !W.caches) return;
    avaWarmed.add(s);
    Promise.resolve().then(function () {
      return W.caches.open(AVA_CACHE_NAME);
    }).then(function (cache) {
      return cache.match(s).then(function (hit) {
        if (hit) return null;
        return W.fetch(s, { mode: 'cors', credentials: 'omit' }).then(function (res) {
          if (res && res.ok) return cache.put(s, res.clone());
        });
      }).then(function () {
        return cache.keys();
      }).then(function (keys) {
        if (keys.length <= AVA_LIMIT) return;
        const drop = keys.slice(0, keys.length - AVA_LIMIT);
        return Promise.all(drop.map(function (k) { return cache.delete(k); }));
      });
    }).catch(function () {});
  }

  function cachedAvatarUrl(url) {
    const s = String(url || '');
    if (!/^https?:/i.test(s) || !W.caches) return Promise.resolve('');
    if (blobUrls.has(s)) return Promise.resolve(blobUrls.get(s));
    return W.caches.open(AVA_CACHE_NAME).then(function (cache) {
      return cache.match(s);
    }).then(function (hit) {
      return hit ? hit.blob() : null;
    }).then(function (blob) {
      if (!blob) return '';
      const obj = W.URL.createObjectURL(blob);
      blobUrls.set(s, obj);
      if (blobUrls.size > AVA_LIMIT) {
        const first = blobUrls.keys().next();
        if (!first.done) {
          try { W.URL.revokeObjectURL(blobUrls.get(first.value)); } catch (e) {}
          blobUrls.delete(first.value);
        }
      }
      return obj;
    }).catch(function () { return ''; });
  }

  function customAvatarUrl(name, isSelf) {
    const idUrl = identityAvatar(name);
    if (idUrl) {
      warmAvatar(idUrl);
      return idUrl;
    }
    try {
      const map = W.__MS_AVATARS__ || {};
      if (map && map[name] && isSafeImageUrl(map[name])) {
        warmAvatar(map[name]);
        return String(map[name]);
      }
    } catch (e) {}
    try {
      const rec = identityInfo(name);
      const real = rec ? rec.real : name;
      const c = stCtx();
      if (!isSelf && c && c.name2 && String(c.name2).trim() === real) {
        const charImg = D.querySelector('#chat .mes:not(.is_user) .avatar img');
        if (charImg && charImg.src) return charImg.src;
      }
      if (isSelf) {
        const userImg = D.querySelector('#chat .mes.is_user .avatar img') || D.querySelector('#user_avatar_block .avatar.selected img');
        if (userImg && userImg.src && userImg.src.indexOf('user-default') < 0) return userImg.src;
      }
    } catch (e) {}
    return '';
  }

  function buildAvatar(name, opts) {
    const o = opts || {};
    const clean = String(name || '匿名').replace(/^@/, '').trim() || '匿';
    const box = el('div', 'ms-ava' + (o.square ? ' ms-ava-sq' : ''));
    const pair = AVA_PALETTE[hashStr(clean) % AVA_PALETTE.length];
    box.style.background = 'linear-gradient(135deg, ' + pair[0] + ' 0%, ' + pair[1] + ' 100%)';

    const info = identityInfo(clean);
    if (info) {
      const group = readIdentity().byReal[info.real];
      const nets = group && group.nets && group.nets.length ? group.nets : [info.net];
      box.title = info.real === clean
        ? info.real + '（网名：' + nets.join(' / ') + '）'
        : info.net + '（真名：' + info.real + '）';
      box.setAttribute('data-ms-real', info.real);
      box.setAttribute('data-ms-net', info.net);
      if (nets.length > 1) box.setAttribute('data-ms-nets', nets.join('｜'));
    }

    const url = customAvatarUrl(clean, o.self);
    const disp = (info && info.net) ? info.net : clean;
    const ch = o.self && clean === '我' ? '我' : Array.from(disp)[0];
    if (url) {
      const img = D.createElement('img');
      img.alt = (info && info.net) ? info.net : clean;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.onerror = function () {
        try { img.remove(); } catch (e) {}
        box.textContent = ch;
      };
      img.src = url;
      if (/^https?:/i.test(url)) {
        cachedAvatarUrl(url).then(function (blobUrl) {
          if (blobUrl && img.isConnected) img.src = blobUrl;
        });
      }
      box.appendChild(img);
    } else {
      box.textContent = ch;
    }
    return box;
  }

  /* ============================================================
     5. 伪图片灯箱（原生 <dialog> + 旧环境回退）
     ============================================================ */
  let lbEl = null;

  function closeMediaLightbox() {
    if (!lbEl) return;
    try {
      if (typeof lbEl.close === 'function' && lbEl.open) lbEl.close();
    } catch (e) {}
    lbEl.classList.remove('is-open');
  }

  function openMediaLightbox(themeCls, label, desc) {
    if (!lbEl || !lbEl.isConnected) {
      lbEl = D.createElement('dialog');
      lbEl.id = 'ms-media-lightbox';
      lbEl.setAttribute('aria-label', '图片详情预览');
      lbEl.addEventListener('click', function (ev) {
        if (ev.target === lbEl) closeMediaLightbox();
      });
      (D.body || D.documentElement).appendChild(lbEl);
    }
    lbEl.textContent = '';
    const card = el('div', 'ms-lb-card ms-pimg ' + themeCls);
    const top = el('div', 'ms-pimg-top');
    top.appendChild(el('span', 'ms-pimg-pill', label || '图片详情'));
    const closeBtn = el('button', 'ms-lb-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '关闭图片预览');
    closeBtn.appendChild(svgIcon('close', 13));
    closeBtn.appendChild(el('span', '', '关闭'));
    closeBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      closeMediaLightbox();
    });
    top.appendChild(closeBtn);
    const cap = el('div', 'ms-pimg-cap');
    cap.style.webkitLineClamp = 'unset';
    cap.style.fontSize = '13.5px';
    cap.textContent = desc || '画面预览';
    card.appendChild(top);
    card.appendChild(cap);
    lbEl.appendChild(card);

    if (typeof lbEl.showModal === 'function') {
      try {
        if (!lbEl.open) lbEl.showModal();
      } catch (e) {
        lbEl.classList.add('is-open');
      }
    } else {
      lbEl.classList.add('is-open');
    }
    try { closeBtn.focus(); } catch (e) {}
  }

  /* ============================================================
     6. 语义伪媒体与富文本解析引擎
     ============================================================ */
  const MEDIA_TOKEN_RE = /\[(图片|照片|配图|视频|语音|表情包|贴纸|红包|转账|位置|定位|文件|链接|分享|系统|提示|撤回|时间|弹幕|折叠|章节|锁定|解锁)\s*[：:]\s*([^\]]+)\]/g;
  const RESERVED_BRACKET_RE = /^\[(图片|照片|配图|视频|语音|表情包|贴纸|红包|转账|位置|定位|文件|链接|分享|系统|提示|撤回|时间|弹幕|折叠|章节|锁定|解锁)\s*[：:]/;

  function isReservedBracketToken(line) {
    return RESERVED_BRACKET_RE.test(line);
  }

  function classifyImageMood(desc) {
    const s = String(desc || '');
    if (/美食|火锅|烧烤|奶茶|咖啡|蛋糕|晚霞|夕阳|饭|面|宵夜|炸鸡|烤肉|暖/.test(s)) {
      return { cls: 'ms-pimg-warm', icon: '🍜 暖调实拍' };
    }
    if (/夜|雨|霓虹|街|车|月|星|灯|暗|酒吧|天台|凌晨/.test(s)) {
      return { cls: 'ms-pimg-night', icon: '🌙 夜景镜头' };
    }
    if (/自拍|穿搭|OOTD|少女|女生|男生|猫|狗|宠|镜子|脸|写真|比耶|合照/i.test(s)) {
      return { cls: 'ms-pimg-portrait', icon: '📷 人像特写' };
    }
    if (/海|天|树|花|操场|校园|云|山|风景|公园|阳光|草地/.test(s)) {
      return { cls: 'ms-pimg-nature', icon: '🌿 实景拍摄' };
    }
    if (/截图|代码|作业|论文|表格|报错|电脑|屏幕|文档|通知/.test(s)) {
      return { cls: 'ms-pimg-screen', icon: '🖥 屏幕截图' };
    }
    return { cls: 'ms-pimg-default', icon: '🖼 画面预览' };
  }

  function createPseudoImage(desc, badgeText) {
    const mood = classifyImageMood(desc);
    const box = el('div', 'ms-pimg ' + mood.cls);
    const top = el('div', 'ms-pimg-top');
    top.appendChild(el('span', 'ms-pimg-pill', mood.icon));
    top.appendChild(el('span', 'ms-pimg-pill', badgeText || 'HD'));
    const cap = el('div', 'ms-pimg-cap', desc);
    box.appendChild(top);
    box.appendChild(cap);
    box.addEventListener('click', function (ev) {
      ev.stopPropagation();
      openMediaLightbox(mood.cls, mood.icon, desc);
    });
    return box;
  }

  function createPseudoVideo(rawVal) {
    const parts = String(rawVal || '').split('|').map(function (s) { return s.trim(); });
    const desc = parts[0] || '视频画面';
    const dur = parts[1] || '00:45';
    const box = el('div', 'ms-pvid');
    const top = el('div', 'ms-pimg-top');
    top.appendChild(el('span', 'ms-pimg-pill', '🎬 视频画面'));
    top.appendChild(el('span', 'ms-pimg-pill', dur));
    const play = el('div', 'ms-pvid-play', '▶');
    const txt = el('div', 'ms-pvid-desc', desc);
    const bar = el('div', 'ms-pvid-bar');
    bar.appendChild(el('span', '', '00:12'));
    const track = el('div', 'ms-pvid-track');
    track.appendChild(el('div', 'ms-pvid-fill'));
    bar.appendChild(track);
    bar.appendChild(el('span', '', dur));
    box.appendChild(top);
    box.appendChild(play);
    box.appendChild(txt);
    box.appendChild(bar);
    box.addEventListener('click', function () {
      const on = box.classList.toggle('is-playing');
      play.textContent = on ? '⏸' : '▶';
    });
    return box;
  }

  function createMediaWidget(kind, val, app) {
    const parts = String(val || '').split('|').map(function (s) { return s.trim(); });
    const main = parts[0] || '';
    const sub = parts[1] || '';

    if (kind === '图片' || kind === '照片' || kind === '配图') {
      return createPseudoImage(main, sub || (app === 'xhs' ? 'LIVE' : 'HD'));
    }
    if (kind === '视频') {
      return createPseudoVideo(val);
    }
    if (kind === '红包' || kind === '转账') {
      const isTf = kind === '转账';
      const card = el('div', 'ms-hb-card');
      const row = el('div', 'ms-hb-main');
      row.appendChild(el('div', 'ms-hb-ico', isTf ? '⇄' : '🧧'));
      const info = el('div');
      info.appendChild(el('div', 'ms-hb-title', main || (isTf ? '￥520.00' : '恭喜发财，大吉大利')));
      const statusEl = el('div', 'ms-hb-sub', sub || (isTf ? '点击确认收款' : '点击拆开红包'));
      info.appendChild(statusEl);
      row.appendChild(info);
      card.appendChild(row);
      card.appendChild(el('div', 'ms-hb-foot', (app === 'qq' ? 'QQ' : '微信') + kind));
      card.addEventListener('click', function () {
        const opened = card.classList.toggle('is-opened');
        statusEl.textContent = opened ? (isTf ? '已收款' : '已领取') : (sub || (isTf ? '点击确认收款' : '点击拆开红包'));
      });
      return card;
    }
    if (kind === '语音') {
      const wrap = el('div', 'ms-voice-wrap');
      const sec = parseInt(main, 10) || 6;
      const bar = el('div', 'ms-voice-bar');
      bar.style.width = Math.min(180, 68 + sec * 6) + 'px';
      const wave = el('span', '', '((·');
      const dur = el('span', '', (/\d/.test(main) ? main.replace(/["”秒s]*$/, '"') : sec + '"'));
      bar.appendChild(wave);
      bar.appendChild(dur);
      wrap.appendChild(bar);
      if (sub) {
        const tr = el('div', 'ms-voice-trans', '转文字：' + sub);
        wrap.appendChild(tr);
        bar.addEventListener('click', function () {
          tr.style.display = tr.style.display === 'none' ? '' : 'none';
        });
      }
      return wrap;
    }
    if (kind === '表情包' || kind === '贴纸') {
      const st = el('div', 'ms-sticker');
      let emo = '😺';
      if (/狗|旺|doge/i.test(main)) emo = '🐶';
      else if (/哭|泪|惨|悲/.test(main)) emo = '😭';
      else if (/笑|乐|哈/.test(main)) emo = '🤣';
      else if (/怒|气|打|刀/.test(main)) emo = '💢';
      else if (/汗|无语|呆|问号|\?/.test(main)) emo = '😅';
      else if (/爱|心|亲|贴/.test(main)) emo = '🥰';
      else if (/熊/.test(main)) emo = '🐼';
      st.appendChild(el('div', 'ms-sticker-emo', emo));
      st.appendChild(el('div', 'ms-sticker-txt', '[' + main + ']'));
      return st;
    }
    if (kind === '位置' || kind === '定位') {
      const c = el('div', 'ms-util-card');
      c.appendChild(el('div', 'ms-util-ico', '📍'));
      const m = el('div', 'ms-util-meta');
      m.appendChild(el('div', 'ms-util-t', main));
      m.appendChild(el('div', 'ms-util-s', sub || '位置分享 · 点击查看地图'));
      c.appendChild(m);
      return c;
    }
    if (kind === '文件') {
      const c = el('div', 'ms-util-card');
      c.appendChild(el('div', 'ms-util-ico', '📄'));
      const m = el('div', 'ms-util-meta');
      m.appendChild(el('div', 'ms-util-t', main));
      m.appendChild(el('div', 'ms-util-s', sub || '文件传输'));
      c.appendChild(m);
      return c;
    }
    if (kind === '链接' || kind === '分享') {
      const c = el('div', 'ms-util-card');
      c.appendChild(el('div', 'ms-util-ico', '🔗'));
      const m = el('div', 'ms-util-meta');
      m.appendChild(el('div', 'ms-util-t', main));
      m.appendChild(el('div', 'ms-util-s', sub || '网页链接分享'));
      c.appendChild(m);
      return c;
    }
    if (kind === '折叠') {
      const sp = el('div', 'ms-spoiler');
      const btn = el('button', 'ms-spoiler-btn', '▸ 点击展开折叠：' + (sub ? main : '隐藏内容'));
      btn.type = 'button';
      btn.style.width = '100%';
      btn.style.border = '0';
      btn.style.textAlign = 'left';
      btn.setAttribute('aria-expanded', 'false');
      const bd = el('div', 'ms-spoiler-body');
      appendRichInline(bd, sub || main);
      sp.appendChild(btn);
      sp.appendChild(bd);
      btn.addEventListener('click', function () {
        const open = sp.classList.toggle('is-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = (open ? '▾ 收起折叠：' : '▸ 点击展开折叠：') + (sub ? main : '隐藏内容');
      });
      return sp;
    }
    if (kind === '解锁') {
      const bar = el('div', 'ms-unlock-bar');
      bar.appendChild(svgIcon('unlock', 14));
      bar.appendChild(el('span', '', main || '已解锁专属内容'));
      return bar;
    }
    if (kind === '锁定') {
      const box = el('div', 'ms-paywall');
      const title = el('div', 'ms-paywall-title');
      const icoWrap = el('span', '');
      icoWrap.appendChild(svgIcon('lock', 15));
      title.appendChild(icoWrap);
      title.appendChild(el('span', '', main || '订阅解锁限定内容'));
      box.appendChild(title);
      const preview = el('div', 'ms-paywall-preview', sub || '赞助者专属高清图文与附件');
      box.appendChild(preview);
      const btn = el('button', 'ms-paywall-btn', '点击预览解锁');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        const unlocked = box.classList.toggle('is-unlocked');
        btn.setAttribute('aria-pressed', unlocked ? 'true' : 'false');
        btn.textContent = unlocked ? '已解锁预览（点击重新遮罩）' : '点击预览解锁';
        icoWrap.textContent = '';
        icoWrap.appendChild(svgIcon(unlocked ? 'unlock' : 'lock', 15));
      });
      box.appendChild(btn);
      return box;
    }
    return null;
  }

  function appendRichInline(root, text, opts) {
    const s = String(text == null ? '' : text);
    const o = opts || {};
    const appendPlain = function (chunk) {
      if (!chunk) return;
      if (!o.timecodes) {
        root.appendChild(D.createTextNode(chunk));
        return;
      }
      TIME_TOKEN_RE.lastIndex = 0;
      let tLast = 0;
      let tm;
      while ((tm = TIME_TOKEN_RE.exec(chunk))) {
        if (tm.index > tLast) root.appendChild(D.createTextNode(chunk.slice(tLast, tm.index)));
        root.appendChild(el('span', 'ms-timecode', tm[1]));
        tLast = tm.index + tm[0].length;
      }
      if (tLast < chunk.length) root.appendChild(D.createTextNode(chunk.slice(tLast)));
    };
    INLINE_TOKEN_RE.lastIndex = 0;
    let last = 0;
    let m;
    while ((m = INLINE_TOKEN_RE.exec(s))) {
      if (m.index > last) appendPlain(s.slice(last, m.index));
      const t = m[0];
      if (t.slice(0, 2) === '**') {
        root.appendChild(el('strong', '', t.slice(2, -2)));
      } else if (t.slice(0, 2) === '~~') {
        root.appendChild(el('del', '', t.slice(2, -2)));
      } else if (t.charAt(0) === '*') {
        root.appendChild(el('em', '', t.slice(1, -1)));
      } else if (t.charAt(0) === '#') {
        root.appendChild(el('span', 'ms-hashtag', t));
      } else if (t.charAt(0) === '@') {
        root.appendChild(el('span', 'ms-mention', displayName(t)));
      } else if (t.charAt(0) === '[') {
        const key = t.slice(1, -1);
        if (EMOJI_MAP[key]) {
          root.appendChild(D.createTextNode(EMOJI_MAP[key]));
        } else {
          root.appendChild(D.createTextNode(t));
        }
      }
      last = m.index + t.length;
    }
    if (last < s.length) appendPlain(s.slice(last));
    return root;
  }

  function splitTextAndMedia(rawText) {
    const str = String(rawText || '');
    const tokens = [];
    let cleanText = '';
    let last = 0;
    let m;
    MEDIA_TOKEN_RE.lastIndex = 0;
    while ((m = MEDIA_TOKEN_RE.exec(str))) {
      cleanText += str.slice(last, m.index);
      tokens.push({ kind: m[1], val: m[2].trim() });
      last = m.index + m[0].length;
    }
    cleanText += str.slice(last);
    return { text: cleanText.trim(), tokens: tokens };
  }

  function buildImageGrid(images, app) {
    if (!images || !images.length) return null;
    const n = images.length;
    const cols = n === 1 ? 'cols-1' : ((n === 2 || n === 4) ? 'cols-2' : 'cols-3');
    const grid = el('div', 'ms-media-grid ' + cols);
    images.forEach(function (desc) {
      grid.appendChild(createPseudoImage(desc, app === 'xhs' ? 'LIVE' : 'HD'));
    });
    return grid;
  }

  /* ============================================================
     7. 统一 DSL 行解析器（标题 / 角色（我） / 【头衔】 / +回复 / 统计）
     ============================================================ */
  function parseHeaderBracket(line) {
    const s = String(line || '').trim();
    if (!s || isReservedBracketToken(s)) return null;
    const m = s.match(/^\[([^\]]+)\]$/) || s.match(/^【([^】]+)】$/);
    if (!m) return null;
    const inner = m[1].trim();
    const pipes = inner.split(/\s*[|｜]\s*/);
    const first = pipes[0];
    const colonIdx = first.search(/[：:]/);
    let prefix = '';
    let title = first;
    if (colonIdx > 0) {
      prefix = first.slice(0, colonIdx).trim();
      title = first.slice(colonIdx + 1).trim();
    }
    return {
      raw: inner,
      prefix: prefix,
      title: title,
      extras: pipes.slice(1)
    };
  }

  function parseStatsBrace(line) {
    const m = String(line || '').trim().match(/^\{([^}]+)\}$/);
    if (!m) return null;
    const out = {};
    m[1].split(/\s*[|｜,，]\s*/).forEach(function (pair) {
      const kv = pair.split(/\s*[：:]\s*/);
      if (kv.length >= 2) out[kv[0].trim()] = kv.slice(1).join(':').trim();
    });
    return out;
  }

  function parseSpeakerSpec(rawSpk, cfg, un) {
    let s = String(rawSpk || '').trim();
    let isSelf = false;
    let badge = '';
    let replyTo = '';

    /* 「豆友@海风」「买家@小陈【已购】」：右侧是网名，不是回复目标 */
    const atNameM = s.match(/^(?:豆友|网友|用户|层主|楼主|匿名用户|路人|买家|卖家|影迷|书友|观众|粉丝)\s*@\s*([^：:\s]+)$/);
    if (atNameM) {
      s = atNameM[1];
    } else if (/^@[^：:\s]+$/.test(s)) {
      s = s.replace(/^@/, '');
    }

    /* 检测「回复 某人」或「@某人」 */
    const repM = s.match(/^(.+?)\s*(?:回复|@)\s*([^：:\s]+)$/);
    if (repM) {
      s = repM[1].trim();
      replyTo = repM[2].trim();
    }

    /* 检测（我）/(我)/【我】/[我]/(self) */
    if (SELF_RE.test(s)) {
      isSelf = true;
      s = s.replace(SELF_RE, '').trim();
    } else if (s === '我' || s === '自己' || s === '本人') {
      isSelf = true;
    }

    /* 提取【头衔】或（楼主/群主/作者） */
    const badgeM = s.match(BADGE_RE);
    if (badgeM) {
      badge = badgeM[1].trim();
      s = s.slice(0, badgeM.index).trim();
    }

    if (!s && isSelf) s = un || '我';
    if (cfg && cfg.matchUser && un && s === un) isSelf = true;
    if (s === '楼主' && !badge) badge = '楼主';

    const resolved = displayName(s || '匿名用户');
    return {
      name: resolved,
      rawName: s || '匿名用户',
      isSelf: isSelf,
      badge: badge,
      replyTo: replyTo ? displayName(replyTo) : ''
    };
  }

  function renderBadge(badge) {
    if (!badge) return null;
    let cls = 'ms-badge ';
    if (badge === '群主') cls += 'ms-badge-owner';
    else if (badge === '管理员') cls += 'ms-badge-admin';
    else if (badge === '龙王') cls += 'ms-badge-dragon';
    else if (badge === '楼主') cls += 'ms-badge-lz';
    else if (badge === '作者' || badge === '博主') cls += 'ms-badge-author';
    else if (/^up主$/i.test(badge)) cls += 'ms-badge-up';
    else if (badge === '黄V') cls += 'ms-badge-v-gold';
    else if (badge === '蓝V' || badge === '官方') cls += 'ms-badge-v-blue';
    else cls += 'ms-badge-lv';
    return el('span', cls, badge);
  }

  function parseBodyLines(body, cfg, un) {
    const rawLines = String(body || '').replace(/\r\n?/g, '\n').split('\n');
    let header = null;
    const items = [];
    let started = false;

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].trim();
      if (!line) continue;

      if (!started) {
        started = true;
        const h = parseHeaderBracket(line);
        if (h) {
          header = h;
          continue;
        }
      }

      if (/^(?:---+|===+)$/.test(line)) {
        items.push({ type: 'divider' });
        continue;
      }

      const st = parseStatsBrace(line);
      if (st) {
        items.push({ type: 'stats', stats: st });
        continue;
      }

      if (/^(?:[♡♥❤]|点赞(?:\s|$))/.test(line) && !/[：:]/.test(line)) {
        items.push({ type: 'likes', text: line.replace(/^(?:[♡♥❤]|点赞)\s*/, '').trim(), raw: line });
        continue;
      }

      /* 系统独立行 [系统：...] / [时间：...] / [弹幕：...] / [章节：...] */
      const sysM = line.match(/^\[(系统|提示|撤回|时间|弹幕|章节)\s*[：:]\s*([^\]]+)\]$/);
      if (sysM) {
        const tType = sysM[1] === '弹幕' ? 'danmaku' : (sysM[1] === '章节' ? 'chapters' : 'system');
        items.push({ type: tType, kind: sysM[1], text: sysM[2].trim() });
        continue;
      }

      /* 检测行首 + 层级 */
      let replyLevel = 0;
      let rest = line;
      const plusM = line.match(/^(\++)[ \t]*(.+)$/);
      if (plusM) {
        replyLevel = plusM[1].length;
        rest = plusM[2].trim();
      }

      /* 发言人：内容（排除纯时间戳 12:30、URL、以及 [媒体：...] 开头） */
      const spkM = !rest.startsWith('[') && !/^https?:/i.test(rest)
        ? rest.match(/^([^：:\[\]{}\n]{1,26}?)\s*[：:]\s*([\s\S]*)$/)
        : null;

      /* 冒号也可能是时间的一部分：「请于本周五 17:00 前」曾被切成发言人「请于本周五 17」，
         正文只剩「00 前…」。这里把 HH:MM 形态的冒号排除掉。 */
      const spkName = spkM ? spkM[1].trim() : '';
      let timeColon = false;
      if (spkM) {
        const hM = spkName.match(/(\d{1,2})$/);
        const mM = spkM[2].trim().match(/^(\d{2})(?!\d)/);
        if (hM && mM && Number(hM[1]) <= 24 && Number(mM[1]) <= 59) timeColon = true;
        else if (/\s/.test(spkName) && /\d$/.test(spkName) && /^\d/.test(spkM[2].trim())) timeColon = true;
      }

      if (spkM && !timeColon && !/^\d{1,2}$/.test(spkName)) {
        const spec = parseSpeakerSpec(spkM[1], cfg, un);
        items.push({
          type: 'msg',
          replyLevel: replyLevel,
          speaker: spec.name,
          rawName: spec.rawName,
          isSelf: spec.isSelf,
          badge: spec.badge,
          replyTo: spec.replyTo,
          content: spkM[2].trim()
        });
      } else {
        items.push({
          type: 'line',
          replyLevel: replyLevel,
          content: rest
        });
      }
    }

    return { header: header, items: items };
  }

  /* ============================================================
     8. 十五大现代应用卡片渲染器
     ============================================================ */

  /* ---------- 8.1 QQ / 微信 / LINE / 短信 聊天渲染 ---------- */
  function splitLineReadState(raw) {
    let text = String(raw || '').trim();
    let readState = '';
    let readCount = '';
    let time = '';

    /* 末尾时间 + 标记，或 标记 + 末尾时间，如「23:12 √」「√3 23:12」「×」 */
    const mAfter = text.match(/^(.*?)\s*(?:(\d{1,2}:\d{2})\s*)?(?:([√✓✔])(\d{1,3})?|([×✗✘]))\s*(\d{1,2}:\d{2})?\s*$/);
    if (mAfter) {
      text = mAfter[1].trim();
      time = mAfter[2] || mAfter[6] || '';
      if (mAfter[3]) {
        readState = 'read';
        readCount = mAfter[4] || '';
      } else if (mAfter[5]) {
        readState = 'unread';
      }
    } else {
      const mTime = text.match(/^(.*?)\s+(\d{1,2}:\d{2})\s*$/);
      if (mTime && mTime[1].trim()) {
        text = mTime[1].trim();
        time = mTime[2];
      }
    }
    return { text: text, readState: readState, readCount: readCount, time: time };
  }

  function renderChatCard(app, parsed) {
    const card = el('div', 'ms-card ms-app-' + app);
    const hdr = parsed.header;

    /* 判断群聊还是私聊 */
    const speakers = new Set();
    parsed.items.forEach(function (it) {
      if (it.type === 'msg' && !it.isSelf) speakers.add(it.speaker);
    });
    const rawTitle = hdr ? (hdr.prefix ? displayName(hdr.prefix) + '：' + hdr.title : hdr.title) : '';
    const isGroup = speakers.size >= 2 || /群|一家人|宿舍|班|组|队|委员会|俱乐部|\(\d+\)|（\d+）/.test(rawTitle);
    const defaultTitle = app === 'qq' ? 'QQ消息' : (app === 'sms' ? '信息' : (app === 'line' ? 'LINE' : '微信'));
    const titleText = (!isGroup && rawTitle ? displayName(rawTitle) : rawTitle) || (speakers.size ? Array.from(speakers)[0] : defaultTitle);
    const subText = hdr && hdr.extras.length ? hdr.extras.join(' · ') : (app === 'qq' && !isGroup ? '手机在线' : '');

    if (app === 'sms') {
      const sh = el('div', 'ms-sms-hdr');
      sh.appendChild(el('div', 'ms-sms-ava', Array.from(titleText)[0] || '信'));
      sh.appendChild(el('div', 'ms-chat-title', titleText));
      if (subText) sh.appendChild(el('div', 'ms-chat-sub', subText));
      card.appendChild(sh);
    } else {
      const ch = el('div', 'ms-chat-hdr');
      ch.appendChild(el('div', 'ms-chat-hdr-l', '‹'));
      const c = el('div', 'ms-chat-hdr-c');
      c.appendChild(el('div', 'ms-chat-title', titleText));
      if (subText) {
        const sub = el('div', 'ms-chat-sub');
        if (app === 'qq' || app === 'line') sub.appendChild(el('span', 'ms-dot-online'));
        sub.appendChild(D.createTextNode(subText));
        c.appendChild(sub);
      }
      ch.appendChild(c);
      ch.appendChild(el('div', 'ms-chat-hdr-r', app === 'qq' || app === 'line' ? '☰' : '···'));
      card.appendChild(ch);
    }

    const body = el('div', 'ms-chat-body');
    let prevMsg = null;

    parsed.items.forEach(function (it) {
      if (it.type === 'system') {
        body.appendChild(el('div', 'ms-chat-sys', it.text));
        return;
      }
      if (it.type === 'line' || it.type === 'likes') {
        const lineText = it.type === 'likes' ? (it.raw || it.text) : it.content;
        const sm = splitTextAndMedia(lineText);
        if (sm.tokens.length && !sm.text) {
          sm.tokens.forEach(function (tk) {
            const w = createMediaWidget(tk.kind, tk.val, app);
            if (w) body.appendChild(w);
          });
        } else {
          body.appendChild(el('div', 'ms-chat-sys', lineText));
        }
        return;
      }
      if (it.type !== 'msg') return;

      const row = el('div', 'ms-msg-row' + (it.isSelf ? ' is-self' : ''));
      if (app !== 'sms') {
        row.appendChild(buildAvatar(it.isSelf ? (it.speaker || '我') : it.speaker, {
          square: app === 'wechat',
          self: it.isSelf
        }));
      }

      const col = el('div', 'ms-msg-col');
      /* 关键约束：己方（我）在聊天软件右侧不显示（我），也不显示自身昵称ID */
      const showMeta = !it.isSelf && (app === 'qq' || isGroup || it.badge) && (app !== 'sms' || isGroup);
      if (showMeta) {
        const meta = el('div', 'ms-msg-meta');
        if (it.badge) {
          const b = renderBadge(it.badge);
          if (b) meta.appendChild(b);
        }
        meta.appendChild(el('span', '', it.speaker));
        col.appendChild(meta);
      }

      const lineInfo = app === 'line' ? splitLineReadState(it.content) : null;
      const msgContent = lineInfo ? lineInfo.text : it.content;
      const sm = splitTextAndMedia(msgContent);
      const quoteTarget = (it.replyLevel > 0 && prevMsg) ? prevMsg : null;

      const pureCardOnly = !sm.text && sm.tokens.length === 1 &&
        /^(红包|转账|表情包|贴纸|图片|照片|配图|视频|位置|定位|文件|链接|分享)$/.test(sm.tokens[0].kind) &&
        !(app === 'qq' && quoteTarget);

      let bubbleNode = null;
      if (pureCardOnly) {
        bubbleNode = createMediaWidget(sm.tokens[0].kind, sm.tokens[0].val, app);
      } else {
        const bub = el('div', 'ms-msg-bub');
        if (app === 'qq' && quoteTarget) {
          const q = el('div', 'ms-qq-inquote');
          const qSm = splitTextAndMedia(quoteTarget.content);
          const qTxt = qSm.text || (qSm.tokens[0] ? '[' + qSm.tokens[0].kind + '] ' + qSm.tokens[0].val.split('|')[0].trim() : '[消息]');
          q.textContent = quoteTarget.speaker + '：' + (qTxt.length > 36 ? qTxt.slice(0, 36) + '…' : qTxt);
          bub.appendChild(q);
        }
        if (sm.text) {
          const txtDiv = el('div');
          appendRichInline(txtDiv, sm.text);
          bub.appendChild(txtDiv);
        }
        sm.tokens.forEach(function (tk) {
          const w = createMediaWidget(tk.kind, tk.val, app);
          if (w) {
            if (sm.text) w.style.marginTop = '6px';
            bub.appendChild(w);
          }
        });
        bubbleNode = bub;
      }

      if (app === 'line' && bubbleNode && lineInfo && (lineInfo.readState || lineInfo.time)) {
        const wrap = el('div', 'ms-line-bub-wrap');
        wrap.appendChild(bubbleNode);
        const st = el('div', 'ms-line-status');
        if (lineInfo.readState === 'read') {
          st.appendChild(el('span', 'ms-line-read', lineInfo.readCount ? ('已读 ' + lineInfo.readCount) : '已读'));
        } else if (lineInfo.readState === 'unread') {
          st.appendChild(el('span', 'ms-line-unread', '未读'));
        }
        if (lineInfo.time) {
          st.appendChild(el('span', 'ms-line-time', lineInfo.time));
        }
        wrap.appendChild(st);
        col.appendChild(wrap);
      } else if (bubbleNode) {
        col.appendChild(bubbleNode);
      }

      if (app !== 'qq' && quoteTarget) {
        const wq = el('div', 'ms-chat-quote');
        const qBase = app === 'line' ? splitLineReadState(quoteTarget.content).text : quoteTarget.content;
        const qSm = splitTextAndMedia(qBase);
        const qTxt = qSm.text || (qSm.tokens[0] ? '[' + qSm.tokens[0].kind + '] ' + qSm.tokens[0].val.split('|')[0].trim() : '[消息]');
        wq.textContent = quoteTarget.speaker + '：' + (qTxt.length > 38 ? qTxt.slice(0, 38) + '…' : qTxt);
        col.appendChild(wq);
      }

      row.appendChild(col);
      body.appendChild(row);
      prevMsg = it;
    });

    card.appendChild(body);

    const ftr = el('div', 'ms-chat-ftr');
    if (app === 'wechat') ftr.appendChild(el('span', 'ms-chat-ico', '🔊'));
    ftr.appendChild(el('div', 'ms-chat-input-fake', app === 'sms' ? 'iMessage' : (app === 'line' ? '输入消息 (Aa)…' : '发消息…')));
    ftr.appendChild(el('span', 'ms-chat-ico', '☺'));
    ftr.appendChild(el('span', 'ms-chat-ico', '⊕'));
    card.appendChild(ftr);
    return card;
  }

  /* ---------- 8.2 百度贴吧 & 论坛盖楼渲染 ---------- */
  function groupFloors(items) {
    const floors = [];
    let cur = null;
    items.forEach(function (it) {
      if (it.type === 'msg') {
        if (it.replyLevel > 0 && cur) {
          let target = it.replyTo || '';
          if (!target && it.replyLevel >= 2 && cur.replies.length) {
            target = cur.replies[cur.replies.length - 1].speaker;
          }
          cur.replies.push(Object.assign({}, it, { resolvedTarget: target }));
        } else {
          cur = {
            speaker: it.speaker,
            isSelf: it.isSelf,
            badge: it.badge,
            lines: [it.content],
            replies: []
          };
          floors.push(cur);
        }
      } else if (it.type === 'line') {
        if (it.replyLevel > 0 && cur && cur.replies.length) {
          cur.replies[cur.replies.length - 1].content += '\n' + it.content;
        } else if (cur) {
          cur.lines.push(it.content);
        } else {
          cur = { speaker: '楼主', isSelf: false, badge: '楼主', lines: [it.content], replies: [] };
          floors.push(cur);
        }
      }
    });
    return floors;
  }

  function renderTiebaCard(parsed) {
    const card = el('div', 'ms-card ms-wide ms-app-tieba');
    const hdr = parsed.header;
    const onlyBar = hdr && !hdr.prefix && hdr.title && /吧$/.test(hdr.title) && hdr.title.length <= 12;
    const barName = hdr ? (hdr.prefix || (onlyBar ? hdr.title : '')) : '';
    const threadTitle = hdr ? (onlyBar ? '' : hdr.title) : '';

    if (barName || threadTitle) {
      const top = el('div', 'ms-tieba-top');
      if (barName) {
        const barRow = el('div', 'ms-tieba-bar');
        const chip = el('div', 'ms-tieba-chip');
        chip.appendChild(el('span', 'ms-tieba-logo', '贴'));
        chip.appendChild(el('span', '', barName));
        barRow.appendChild(chip);
        barRow.appendChild(el('span', 'ms-btn-follow', '+ 关注'));
        top.appendChild(barRow);
      }
      if (threadTitle) {
        top.appendChild(el('div', 'ms-tieba-title', threadTitle));
      }
      card.appendChild(top);
    }

    const floors = groupFloors(parsed.items);
    const lzName = floors.length ? floors[0].speaker : '';

    floors.forEach(function (fl, idx) {
      const fBox = el('div', 'ms-floor');
      const fh = el('div', 'ms-floor-hdr');
      fh.appendChild(buildAvatar(fl.speaker));

      const info = el('div', 'ms-floor-info');
      const nmRow = el('div', 'ms-floor-name');
      nmRow.appendChild(el('span', '', fl.speaker));
      const isLz = idx === 0 || fl.speaker === '楼主' || fl.badge === '楼主' || (lzName && fl.speaker === lzName);
      if (fl.speaker !== '楼主') {
        if (isLz) nmRow.appendChild(renderBadge('楼主'));
        else if (fl.badge) nmRow.appendChild(renderBadge(fl.badge));
      }
      if (fl.isSelf) nmRow.appendChild(el('span', 'ms-badge ms-badge-self', '我'));
      nmRow.appendChild(el('span', 'ms-badge ms-badge-lv', 'Lv.' + ((hashStr(fl.speaker) % 12) + 3)));
      info.appendChild(nmRow);
      info.appendChild(el('div', 'ms-floor-sub', '第' + (idx + 1) + '楼'));
      fh.appendChild(info);
      fBox.appendChild(fh);

      const fb = el('div', 'ms-floor-body');
      const imgs = [];
      fl.lines.forEach(function (ln) {
        const sm = splitTextAndMedia(ln);
        if (sm.text) {
          const p = el('div');
          appendRichInline(p, sm.text);
          fb.appendChild(p);
        }
        sm.tokens.forEach(function (tk) {
          if (tk.kind === '图片' || tk.kind === '照片' || tk.kind === '配图') {
            imgs.push(tk.val);
          } else {
            const w = createMediaWidget(tk.kind, tk.val, 'tieba');
            if (w) fb.appendChild(w);
          }
        });
      });
      if (imgs.length) fb.appendChild(buildImageGrid(imgs, 'tieba'));
      fBox.appendChild(fb);

      if (fl.replies.length) {
        const lzl = el('div', 'ms-lzl');
        fl.replies.forEach(function (rp) {
          const row = el('div', 'ms-lzl-item');
          row.appendChild(el('span', 'ms-lzl-user', rp.speaker));
          if (rp.isSelf) {
            const sb = el('span', 'ms-badge ms-badge-self', '我');
            sb.style.marginLeft = '4px';
            row.appendChild(sb);
          }
          if (rp.speaker !== '楼主' && (rp.speaker === lzName || rp.badge === '楼主')) {
            const lb = renderBadge('楼主');
            lb.style.marginLeft = '4px';
            row.appendChild(lb);
          }
          if (rp.resolvedTarget) {
            row.appendChild(D.createTextNode(' 回复 '));
            row.appendChild(el('span', 'ms-lzl-user', rp.resolvedTarget));
          }
          row.appendChild(D.createTextNode('：'));
          const sm = splitTextAndMedia(rp.content);
          appendRichInline(row, sm.text);
          sm.tokens.forEach(function (tk) {
            const w = createMediaWidget(tk.kind, tk.val, 'tieba');
            if (w) row.appendChild(w);
          });
          lzl.appendChild(row);
        });
        fBox.appendChild(lzl);
      }

      card.appendChild(fBox);
    });

    return card;
  }

  function renderForumCard(rawTag, parsed) {
    const card = el('div', 'ms-card ms-wide ms-app-forum');
    const hdr = parsed.header;
    const board = (hdr && hdr.prefix) || (/墙/.test(rawTag) ? rawTag : '综合讨论区');
    const title = hdr ? hdr.title : '无题讨论串';

    const top = el('div', 'ms-forum-hdr');
    top.appendChild(el('span', 'ms-forum-board', board));
    const tEl = el('span', '', title);
    tEl.style.fontWeight = '750';
    tEl.style.fontSize = '15px';
    top.appendChild(tEl);
    card.appendChild(top);

    const list = [];
    let lastFloor = null;
    let lzName = '';
    parsed.items.forEach(function (it) {
      if (it.type === 'msg') {
        if (!lzName) lzName = it.speaker;
        const fl = {
          speaker: it.speaker,
          isSelf: it.isSelf,
          badge: it.badge,
          quote: (it.replyLevel > 0 && lastFloor) ? lastFloor : null,
          lines: [it.content]
        };
        list.push(fl);
        lastFloor = fl;
      } else if (it.type === 'line' && lastFloor) {
        lastFloor.lines.push(it.content);
      }
    });

    list.forEach(function (fl, idx) {
      const fBox = el('div', 'ms-floor');
      const fh = el('div', 'ms-floor-hdr');
      fh.appendChild(buildAvatar(fl.speaker, { square: true }));
      const info = el('div', 'ms-floor-info');
      const nm = el('div', 'ms-floor-name');
      nm.appendChild(el('span', '', fl.speaker));
      if (idx === 0 || fl.speaker === lzName || fl.badge === '楼主') nm.appendChild(renderBadge('楼主'));
      else if (fl.badge) nm.appendChild(renderBadge(fl.badge));
      if (fl.isSelf) nm.appendChild(el('span', 'ms-badge ms-badge-self', '我'));
      info.appendChild(nm);
      info.appendChild(el('div', 'ms-floor-sub', '#' + idx + ' · UID:' + (100000 + (hashStr(fl.speaker) % 899999))));
      fh.appendChild(info);
      fBox.appendChild(fh);

      const fb = el('div', 'ms-floor-body');
      if (fl.quote) {
        const q = el('div', 'ms-forum-quote');
        const qt = splitTextAndMedia(fl.quote.lines[0] || '').text;
        q.textContent = '引用 ' + fl.quote.speaker + '：' + (qt.length > 48 ? qt.slice(0, 48) + '…' : qt);
        fb.appendChild(q);
      }
      const imgs = [];
      fl.lines.forEach(function (ln) {
        const sm = splitTextAndMedia(ln);
        if (sm.text) {
          const p = el('div');
          appendRichInline(p, sm.text);
          fb.appendChild(p);
        }
        sm.tokens.forEach(function (tk) {
          if (tk.kind === '图片' || tk.kind === '照片' || tk.kind === '配图') imgs.push(tk.val);
          else {
            const w = createMediaWidget(tk.kind, tk.val, 'forum');
            if (w) fb.appendChild(w);
          }
        });
      });
      if (imgs.length) fb.appendChild(buildImageGrid(imgs, 'forum'));
      fBox.appendChild(fb);
      card.appendChild(fBox);
    });
    return card;
  }

  /* ---------- 8.3 朋友圈渲染（支持单条与 --- 多条动态） ---------- */
  function renderMomentsCard(parsed) {
    const card = el('div', 'ms-card ms-app-moments');
    const hdr = el('div', 'ms-moments-hdr');
    hdr.appendChild(el('span', '', parsed.header ? parsed.header.raw : '朋友圈'));
    hdr.appendChild(el('span', '', '📷'));
    card.appendChild(hdr);

    const segments = [[]];
    parsed.items.forEach(function (it) {
      if (it.type === 'divider') segments.push([]);
      else segments[segments.length - 1].push(it);
    });

    segments.filter(function (s) { return s.length > 0; }).forEach(function (seg) {
      let author = parsed.header && segments.length === 1 ? parsed.header.title : '好友';
      let timeLoc = parsed.header && parsed.header.extras.length ? parsed.header.extras.join(' · ') : '刚刚';
      const postLines = [];
      const imgs = [];
      const otherMedia = [];
      let likes = '';
      const comments = [];
      let postOwnerSet = false;
      let lastCommenter = '';

      seg.forEach(function (it) {
        if (it.type === 'likes') {
          likes = it.text;
          return;
        }
        if (it.type === 'stats') {
          if (it.stats['赞'] || it.stats['点赞']) likes = it.stats['赞'] || it.stats['点赞'];
          if (it.stats['时间'] || it.stats['地点']) {
            timeLoc = [it.stats['时间'], it.stats['地点']].filter(Boolean).join(' · ');
          }
          return;
        }
        if (it.type === 'system') {
          timeLoc = it.text;
          return;
        }
        if (it.type === 'msg') {
          if (!postOwnerSet && it.replyLevel === 0) {
            author = it.speaker;
            postOwnerSet = true;
            const sm = splitTextAndMedia(it.content);
            if (sm.text) postLines.push(sm.text);
            sm.tokens.forEach(function (tk) {
              if (tk.kind === '图片' || tk.kind === '照片' || tk.kind === '配图') imgs.push(tk.val);
              else if (tk.kind === '位置' || tk.kind === '定位') timeLoc = tk.val + ' · ' + timeLoc;
              else otherMedia.push(tk);
            });
          } else {
            const target = it.replyTo || (it.replyLevel > 0 ? lastCommenter : '');
            comments.push({ speaker: it.speaker, isSelf: it.isSelf, target: target, content: it.content });
            lastCommenter = it.speaker;
          }
        } else if (it.type === 'line') {
          const sm = splitTextAndMedia(it.content);
          if (sm.text) postLines.push(sm.text);
          sm.tokens.forEach(function (tk) {
            if (tk.kind === '图片' || tk.kind === '照片' || tk.kind === '配图') imgs.push(tk.val);
            else if (tk.kind === '位置' || tk.kind === '定位') timeLoc = tk.val + ' · ' + timeLoc;
            else otherMedia.push(tk);
          });
          postOwnerSet = true;
        }
      });

      const wrap = el('div', 'ms-moment-item');
      wrap.appendChild(buildAvatar(author, { square: true }));
      const main = el('div', 'ms-moment-main');
      main.appendChild(el('div', 'ms-moment-name', author));

      postLines.forEach(function (ln) {
        const p = el('div');
        appendRichInline(p, ln);
        main.appendChild(p);
      });
      if (imgs.length) main.appendChild(buildImageGrid(imgs, 'moments'));
      otherMedia.forEach(function (tk) {
        const w = createMediaWidget(tk.kind, tk.val, 'moments');
        if (w) { w.style.marginTop = '8px'; main.appendChild(w); }
      });

      const meta = el('div', 'ms-moment-meta');
      meta.appendChild(el('span', '', timeLoc));
      meta.appendChild(el('span', 'ms-moment-act', '··'));
      main.appendChild(meta);

      if (likes || comments.length) {
        const box = el('div', 'ms-moment-box');
        if (likes) {
          const lk = el('div', 'ms-moment-likes', '♡ ' + likes);
          if (!comments.length) { lk.style.borderBottom = '0'; lk.style.marginBottom = '0'; lk.style.paddingBottom = '0'; }
          box.appendChild(lk);
        }
        comments.forEach(function (cm) {
          const row = el('div');
          row.appendChild(el('span', 'ms-lzl-user', cm.speaker));
          if (cm.target) {
            row.appendChild(D.createTextNode(' 回复 '));
            row.appendChild(el('span', 'ms-lzl-user', cm.target));
          }
          row.appendChild(D.createTextNode('：'));
          appendRichInline(row, splitTextAndMedia(cm.content).text || cm.content);
          box.appendChild(row);
        });
        main.appendChild(box);
      }

      wrap.appendChild(main);
      card.appendChild(wrap);
    });

    return card;
  }

  /* ---------- 8.4 公共帖+评论抽取器（供微博 / X / 知乎 / 小红书 / 抖音 / B站 / YouTube / Pornhub / Pixiv / 赞助订阅复用） ---------- */
  function extractPostAndComments(parsed, defaultAuthor) {
    const hdr = parsed.header;
    let author = defaultAuthor || '匿名博主';
    let handle = '';
    let bio = '';
    let title = '';
    let badge = '';

    if (hdr) {
      if (hdr.prefix) {
        const sp = parseSpeakerSpec(hdr.prefix, null, '');
        author = sp.name;
        if (sp.badge) badge = sp.badge;
        title = hdr.title;
      } else {
        title = hdr.title;
      }
      if (hdr.extras.length) bio = hdr.extras.join(' · ');
      if (title.startsWith('@') && hdr.extras.length) {
        handle = title;
        author = displayName(hdr.extras[0]);
        bio = hdr.extras.slice(1).join(' · ');
        title = '';
      }
    }

    const postParas = [];
    const images = [];
    const videos = [];
    const danmakus = [];
    const chapters = [];
    const tags = [];
    const plans = [];
    const extras = [];
    let stats = {};
    const comments = [];
    let inComments = false;
    let postClaimed = false;
    let curCmt = null;
    const hasDivider = parsed.items.some(function (x) { return x.type === 'divider'; });

    const consumeTokens = function (tokens) {
      tokens.forEach(function (tk) {
        if (tk.kind === '图片' || tk.kind === '照片' || tk.kind === '配图') images.push(tk.val);
        else if (tk.kind === '视频') videos.push(tk.val);
        else if (tk.kind === '弹幕') tk.val.split(/\s*[|｜]\s*/).forEach(function (d) { if (d) danmakus.push(d); });
        else if (tk.kind === '章节') tk.val.split(/\s*[|｜]\s*/).forEach(function (c) { if (c) chapters.push(c); });
        else extras.push(tk);
      });
    };

    parsed.items.forEach(function (it) {
      if (it.type === 'divider') {
        inComments = true;
        return;
      }
      if (it.type === 'stats') {
        stats = Object.assign(stats, it.stats);
        return;
      }
      if (it.type === 'danmaku') {
        it.text.split(/\s*[|｜/]\s*/).forEach(function (d) { if (d) danmakus.push(d); });
        return;
      }
      if (it.type === 'chapters') {
        it.text.split(/\s*[|｜]\s*/).forEach(function (c) { if (c) chapters.push(c); });
        return;
      }
      if (it.type === 'msg') {
        if (!inComments && (it.rawName === '标签' || it.speaker === '标签')) {
          String(it.content || '').split(/\s*[\/、,，]\s*|\s+(?=#)/).forEach(function (t) {
            const clean = t.trim();
            if (clean) tags.push(clean);
          });
          return;
        }
        if (!inComments && (it.rawName === '方案' || it.speaker === '方案' || it.speaker === '档位')) {
          String(it.content || '').split(/\s*[\/、,，|｜]\s*/).forEach(function (p) {
            const clean = p.trim();
            if (clean) plans.push(clean);
          });
          return;
        }
        if (!inComments && (it.rawName === '画师' || it.rawName === '简介' || it.rawName === '说明')) {
          postClaimed = true;
          const smMeta = splitTextAndMedia(it.content);
          if (smMeta.text) postParas.push(smMeta.text);
          consumeTokens(smMeta.tokens);
          return;
        }
        if (!inComments && !postClaimed && it.replyLevel === 0) {
          author = it.speaker;
          if (it.badge) badge = it.badge;
          postClaimed = true;
          const sm = splitTextAndMedia(it.content);
          if (sm.text) postParas.push(sm.text);
          consumeTokens(sm.tokens);
        } else if (!inComments && hasDivider && it.replyLevel === 0) {
          /* 存在 --- 分隔线时，分隔线前带冒号的段落归属正文，不误判为评论 */
          const smBody = splitTextAndMedia((it.rawName || it.speaker) + '：' + it.content);
          if (smBody.text) postParas.push(smBody.text);
          consumeTokens(smBody.tokens);
        } else {
          inComments = true;
          if (it.replyLevel > 0 && curCmt) {
            curCmt.subs.push(it);
          } else {
            curCmt = { speaker: it.speaker, isSelf: it.isSelf, badge: it.badge, content: it.content, subs: [] };
            comments.push(curCmt);
          }
        }
      } else if (it.type === 'line' || it.type === 'likes') {
        const lineText = it.type === 'likes' ? (it.raw || it.text) : it.content;
        if (inComments && curCmt) {
          curCmt.content += ' ' + lineText;
        } else {
          postClaimed = true;
          const sm = splitTextAndMedia(lineText);
          if (sm.text) postParas.push(sm.text);
          consumeTokens(sm.tokens);
        }
      }
    });

    return {
      author: displayName(author),
      handle: handle || ('@' + (author.replace(/\W+/g, '') || 'user_' + (hashStr(author) % 9999))),
      bio: bio,
      title: title,
      badge: badge,
      postParas: postParas,
      images: images,
      videos: videos,
      danmakus: danmakus,
      chapters: chapters,
      tags: tags,
      plans: plans,
      extras: extras,
      stats: stats,
      comments: comments
    };
  }

  function renderCommentSection(comments, postAuthor, ownerLabel, opts) {
    if (!comments || !comments.length) return null;
    const o = opts || {};
    const box = el('div', 'ms-cmt-list');
    comments.forEach(function (cm) {
      const item = el('div', 'ms-cmt-item');
      const ava = buildAvatar(cm.speaker);
      ava.style.width = '28px';
      ava.style.height = '28px';
      ava.style.flexBasis = '28px';
      ava.style.fontSize = '12px';
      item.appendChild(ava);

      const main = el('div', 'ms-cmt-main');
      const u = el('div', 'ms-cmt-user');
      u.appendChild(el('span', '', cm.speaker));
      if (cm.speaker === postAuthor) u.appendChild(renderBadge(ownerLabel || '作者'));
      if (cm.badge && cm.badge !== ownerLabel) u.appendChild(renderBadge(cm.badge));
      if (cm.isSelf) u.appendChild(el('span', 'ms-badge ms-badge-self', '我'));
      main.appendChild(u);

      const lk = splitTrailingLike(cm.content);
      const body = el('div');
      const sm = splitTextAndMedia(lk.text);
      if (sm.text) appendRichInline(body, sm.text, o);
      sm.tokens.forEach(function (tk) {
        const w = createMediaWidget(tk.kind, tk.val, 'comment');
        if (w) {
          if (sm.text) w.style.marginTop = '6px';
          body.appendChild(w);
        }
      });
      main.appendChild(body);

      if (cm.subs.length) {
        const subs = el('div', 'ms-cmt-subs');
        cm.subs.forEach(function (sb) {
          const subLike = splitTrailingLike(sb.content);
          const r = el('div');
          r.appendChild(el('strong', '', sb.speaker));
          if (sb.speaker === postAuthor) {
            const b = renderBadge(ownerLabel || '作者');
            b.style.margin = '0 4px';
            r.appendChild(b);
          }
          if (sb.replyTo) {
            r.appendChild(D.createTextNode(' 回复 ' + sb.replyTo));
          }
          r.appendChild(D.createTextNode('：'));
          const subSm = splitTextAndMedia(subLike.text);
          appendRichInline(r, subSm.text || subLike.text, o);
          subs.appendChild(r);
        });
        main.appendChild(subs);
      }

      const tools = el('div', 'ms-cmt-tools');
      tools.appendChild(el('span', '', o.timeLabel || '刚刚'));
      tools.appendChild(el('span', '', '回复'));
      const like = el('span', 'ms-cmt-like');
      like.appendChild(svgIcon('heart', 13));
      like.appendChild(el('span', '', lk.like || String(2 + (hashStr(cm.speaker) % 86))));
      tools.appendChild(like);
      main.appendChild(tools);

      item.appendChild(main);
      box.appendChild(item);
    });
    return box;
  }

  /* ---------- 8.5 微博 & 热搜榜 ---------- */
  function renderWeiboCard(parsed) {
    const d = extractPostAndComments(parsed, '微博用户');
    if (d.title && !d.postParas.length) d.postParas.push(d.title);
    else if (d.title && d.author === '微博用户') { d.author = d.title; d.title = ''; }

    const card = el('div', 'ms-card ms-wide ms-app-weibo');
    const post = el('div', 'ms-feed-post');
    const hdr = el('div', 'ms-feed-hdr');
    hdr.appendChild(buildAvatar(d.author));
    const au = el('div', 'ms-feed-author');
    const nm = el('div', 'ms-feed-name');
    nm.appendChild(el('span', '', d.author));
    nm.appendChild(renderBadge(d.badge || '黄V'));
    au.appendChild(nm);
    au.appendChild(el('div', 'ms-feed-sub', d.bio || '刚刚 · 来自 微博网页版'));
    hdr.appendChild(au);
    const flw = el('span', 'ms-xhs-btn', '+ 关注');
    flw.style.borderColor = '#FF8200';
    flw.style.color = '#FF8200';
    hdr.appendChild(flw);
    post.appendChild(hdr);

    const txt = el('div', 'ms-feed-text');
    d.postParas.forEach(function (p) {
      const line = el('div');
      appendRichInline(line, p);
      txt.appendChild(line);
    });
    post.appendChild(txt);
    if (d.images.length) post.appendChild(buildImageGrid(d.images, 'weibo'));
    d.videos.forEach(function (v) { post.appendChild(createPseudoVideo(v)); });
    card.appendChild(post);

    const bar = el('div', 'ms-stats-bar');
    bar.appendChild(statItem('share', d.stats['转发'] || (12 + d.comments.length * 7)));
    bar.appendChild(statItem('comment', d.stats['评论'] || Math.max(d.comments.length, 8)));
    bar.appendChild(statItem('thumbUp', d.stats['点赞'] || d.stats['赞'] || (128 + d.comments.length * 36)));
    card.appendChild(bar);

    const cmts = renderCommentSection(d.comments, d.author, '博主');
    if (cmts) card.appendChild(cmts);
    return card;
  }

  function renderHotSearchCard(parsed) {
    const card = el('div', 'ms-card ms-app-hotsearch');
    const hdr = el('div', 'ms-hs-hdr');
    hdr.appendChild(el('span', 'ms-hs-title', '🔥 ' + (parsed.header ? parsed.header.raw : '微博热搜 · 实时热点')));
    hdr.appendChild(el('span', '', '实时更新'));
    card.appendChild(hdr);

    let rank = 0;
    parsed.items.forEach(function (it) {
      const raw = it.type === 'msg' ? (it.speaker + '：' + it.content) : (it.content || it.text || '');
      if (!raw) return;
      const isTop = /^置顶[：:]/.test(raw);
      let line = raw.replace(/^置顶[：:]\s*/, '').replace(/^\d+[\.、．]\s*/, '');

      let tag = '';
      const tagM = line.match(/\[(爆|沸|热|新|荐)\]/);
      if (tagM) {
        tag = tagM[1];
        line = line.replace(tagM[0], '').trim();
      }
      const parts = line.split(/\s*[|｜]\s*/);
      const word = parts[0].trim();
      if (!isTop) rank++;
      const heat = parts[1] || (isTop ? '' : Math.max(18, 390 - rank * 37) + '万');

      const row = el('div', 'ms-hs-row');
      const rk = el('span', 'ms-hs-rank' + (!isTop && rank <= 3 ? ' top-' + rank : ''), isTop ? '▲' : String(rank));
      row.appendChild(rk);
      const wEl = el('div', 'ms-hs-word');
      appendRichInline(wEl, word.replace(/^#+#?$/g, ''));
      row.appendChild(wEl);
      if (heat) row.appendChild(el('span', 'ms-hs-heat', heat));
      if (tag) {
        const map = { '爆': 'bao', '沸': 'fei', '热': 're', '新': 'xin', '荐': 'jian' };
        row.appendChild(el('span', 'ms-hs-tag ms-hs-' + map[tag], tag));
      }
      card.appendChild(row);
    });
    return card;
  }

  /* ---------- 8.6 X / Twitter ---------- */
  function renderXCard(parsed) {
    const d = extractPostAndComments(parsed, 'X User');
    if (d.title && d.author === 'X User') { d.author = d.title; d.title = ''; }
    else if (d.title) d.postParas.unshift(d.title);

    const card = el('div', 'ms-card ms-wide ms-app-x');
    const post = el('div', 'ms-feed-post');
    const hdr = el('div', 'ms-feed-hdr');
    hdr.appendChild(buildAvatar(d.author));
    const au = el('div', 'ms-feed-author');
    const nm = el('div', 'ms-feed-name');
    nm.appendChild(el('span', '', d.author));
    nm.appendChild(el('span', 'ms-badge ms-badge-v-blue', '✓'));
    au.appendChild(nm);
    au.appendChild(el('div', 'ms-feed-sub', d.handle + (d.bio ? ' · ' + d.bio : '')));
    hdr.appendChild(au);
    const logo = el('span', '', '𝕏');
    logo.style.fontWeight = '900';
    logo.style.fontSize = '18px';
    hdr.appendChild(logo);
    post.appendChild(hdr);

    const txt = el('div', 'ms-feed-text');
    txt.style.fontSize = '15px';
    d.postParas.forEach(function (p) {
      const line = el('div');
      appendRichInline(line, p);
      txt.appendChild(line);
    });
    post.appendChild(txt);
    if (d.images.length) post.appendChild(buildImageGrid(d.images, 'x'));
    d.videos.forEach(function (v) { post.appendChild(createPseudoVideo(v)); });
    card.appendChild(post);

    const bar = el('div', 'ms-stats-bar');
    bar.appendChild(statItem('comment', d.stats['回复'] || d.stats['评论'] || Math.max(d.comments.length, 5)));
    bar.appendChild(statItem('repost', d.stats['转推'] || d.stats['转发'] || 42));
    bar.appendChild(statItem('heart', d.stats['喜欢'] || d.stats['点赞'] || d.stats['赞'] || '1.4K'));
    bar.appendChild(statItem('chart', d.stats['观看'] || '2.8万'));
    card.appendChild(bar);

    const cmts = renderCommentSection(d.comments, d.author, 'OP');
    if (cmts) card.appendChild(cmts);
    return card;
  }

  /* ---------- 8.7 知乎问答 ---------- */
  function renderZhihuCard(parsed) {
    const d = extractPostAndComments(parsed, '匿名答主');
    const card = el('div', 'ms-card ms-wide ms-app-zhihu');

    if (d.title) {
      const qBox = el('div', 'ms-zh-q');
      qBox.appendChild(el('div', 'ms-zh-qtitle', d.title));
      card.appendChild(qBox);
    }

    const post = el('div', 'ms-feed-post');
    const hdr = el('div', 'ms-feed-hdr');
    hdr.appendChild(buildAvatar(d.author));
    const au = el('div', 'ms-feed-author');
    const nm = el('div', 'ms-feed-name');
    nm.appendChild(el('span', '', d.author));
    if (d.badge) nm.appendChild(renderBadge(d.badge));
    au.appendChild(nm);
    au.appendChild(el('div', 'ms-feed-sub', d.bio || '知乎认证答主'));
    hdr.appendChild(au);
    post.appendChild(hdr);

    const txt = el('div', 'ms-feed-text');
    d.postParas.forEach(function (p) {
      const line = el('div');
      appendRichInline(line, p);
      txt.appendChild(line);
    });
    post.appendChild(txt);
    if (d.images.length) post.appendChild(buildImageGrid(d.images, 'zhihu'));

    const act = el('div');
    act.style.marginTop = '12px';
    act.style.display = 'flex';
    act.style.alignItems = 'center';
    act.style.gap = '14px';
    const up = d.stats['赞同'] || d.stats['点赞'] || d.stats['赞'] || (320 + d.comments.length * 85);
    act.appendChild(el('span', 'ms-zh-upbtn', '▲ 赞同 ' + up));
    const cCount = el('span', 'ms-feed-sub', '💬 ' + (d.stats['评论'] || Math.max(d.comments.length, 6)) + ' 条评论');
    act.appendChild(cCount);
    post.appendChild(act);
    card.appendChild(post);

    const cmts = renderCommentSection(d.comments, d.author, '答主');
    if (cmts) card.appendChild(cmts);
    return card;
  }

  /* ---------- 8.8 小红书笔记（带轮播伪图或大字报封面） ---------- */
  function renderXhsCard(parsed) {
    const d = extractPostAndComments(parsed, '小红薯');
    const card = el('div', 'ms-card ms-app-xhs');

    if (d.images.length) {
      let cur = 0;
      const mood0 = classifyImageMood(d.images[0]);
      const stage = el('div', 'ms-xhs-cover ' + mood0.cls);
      const top = el('div', 'ms-pimg-top');
      top.appendChild(el('span', 'ms-pimg-pill', '小红书图文'));
      const countPill = el('span', 'ms-pimg-pill', '1 / ' + d.images.length);
      top.appendChild(countPill);
      const cap = el('div', 'ms-pimg-cap', d.images[0]);
      cap.style.webkitLineClamp = '4';
      stage.appendChild(top);
      stage.appendChild(cap);

      if (d.images.length > 1) {
        const updateSlide = function () {
          const m = classifyImageMood(d.images[cur]);
          stage.className = 'ms-xhs-cover ' + m.cls;
          countPill.textContent = (cur + 1) + ' / ' + d.images.length;
          cap.textContent = d.images[cur];
        };
        const prev = el('button', 'ms-xhs-nav ms-xhs-prev', '‹');
        const next = el('button', 'ms-xhs-nav ms-xhs-next', '›');
        prev.type = 'button';
        next.type = 'button';
        prev.addEventListener('click', function (e) { e.stopPropagation(); cur = (cur - 1 + d.images.length) % d.images.length; updateSlide(); });
        next.addEventListener('click', function (e) { e.stopPropagation(); cur = (cur + 1) % d.images.length; updateSlide(); });
        stage.appendChild(prev);
        stage.appendChild(next);
      }
      card.appendChild(stage);
    } else if (d.videos.length) {
      const v = createPseudoVideo(d.videos[0]);
      v.style.marginTop = '0';
      v.style.borderRadius = '0';
      card.appendChild(v);
    } else if (d.title || d.postParas.length) {
      const qCover = el('div', 'ms-xhs-cover ms-xhs-quote-cover');
      qCover.appendChild(el('div', 'ms-xhs-quote-big', '「 ' + (d.title || d.postParas[0].slice(0, 32)) + ' 」'));
      card.appendChild(qCover);
    }

    const post = el('div', 'ms-feed-post');
    const hdr = el('div', 'ms-feed-hdr');
    hdr.appendChild(buildAvatar(d.author));
    const au = el('div', 'ms-feed-author');
    au.appendChild(el('div', 'ms-feed-name', d.author));
    if (d.bio) au.appendChild(el('div', 'ms-feed-sub', d.bio));
    hdr.appendChild(au);
    hdr.appendChild(el('span', 'ms-xhs-btn', '关注'));
    post.appendChild(hdr);

    if (d.title) {
      const t = el('div', '', d.title);
      t.style.fontWeight = '750';
      t.style.fontSize = '15.5px';
      t.style.marginBottom = '6px';
      post.appendChild(t);
    }
    const txt = el('div', 'ms-feed-text');
    d.postParas.forEach(function (p) {
      const line = el('div');
      appendRichInline(line, p);
      txt.appendChild(line);
    });
    post.appendChild(txt);
    card.appendChild(post);

    const bar = el('div', 'ms-stats-bar');
    bar.appendChild(statItem('heart', d.stats['点赞'] || d.stats['赞'] || (260 + d.comments.length * 40)));
    bar.appendChild(statItem('bookmark', d.stats['收藏'] || 142));
    bar.appendChild(statItem('comment', d.stats['评论'] || Math.max(d.comments.length, 4)));
    card.appendChild(bar);

    const cmts = renderCommentSection(d.comments, d.author, '作者');
    if (cmts) card.appendChild(cmts);
    return card;
  }

  /* ---------- 8.9 抖音 & B站（视频舞台 + 弹幕 + 神评） ---------- */
  function buildDanmakuLayer(list) {
    const layer = el('div', 'ms-danmaku-layer');
    if (!list || !list.length) return layer;
    const rows = [[], []];
    list.forEach(function (d, i) { rows[i % 2].push(d); });
    rows.forEach(function (r) {
      if (!r.length) return;
      const row = el('div', 'ms-dm-row');
      r.forEach(function (txt) { row.appendChild(el('span', '', txt)); });
      layer.appendChild(row);
    });
    return layer;
  }

  function renderDouyinCard(parsed) {
    const d = extractPostAndComments(parsed, '抖音创作者');
    const cleanAu = String(d.author || '抖音创作者').replace(/^@+/, '');
    const card = el('div', 'ms-card ms-app-douyin');

    const stage = el('div', 'ms-dy-stage');
    const dmLayer = buildDanmakuLayer(d.danmakus);
    stage.appendChild(dmLayer);

    const sceneDesc = String(d.videos[0] || d.images[0] || d.title || '短视频画面播放中').split('|')[0].trim();
    const mid = el('div');
    mid.style.margin = '14px 0';
    mid.style.textAlign = 'center';
    const play = el('div', 'ms-pvid-play', '▶');
    play.style.margin = '0 auto 10px';
    const sc = el('div', 'ms-pimg-cap', '🎬 ' + sceneDesc);
    sc.style.display = 'inline-block';
    mid.appendChild(play);
    mid.appendChild(sc);
    stage.appendChild(mid);

    stage.addEventListener('click', function () {
      play.textContent = play.textContent === '▶' ? '⏸' : '▶';
    });

    const bottom = el('div');
    const at = el('div', '', '@' + cleanAu);
    at.style.fontWeight = '750';
    at.style.fontSize = '15px';
    at.style.marginBottom = '4px';
    bottom.appendChild(at);
    const cap = el('div');
    cap.style.fontSize = '13px';
    cap.style.opacity = '0.92';
    appendRichInline(cap, d.postParas.join(' ') || d.title || '');
    bottom.appendChild(cap);
    const music = el('div', '', '♪ 原声 - ' + cleanAu + ' 创作的原声');
    music.style.fontSize = '11.5px';
    music.style.opacity = '0.72';
    music.style.marginTop = '6px';
    bottom.appendChild(music);
    stage.appendChild(bottom);

    const rail = el('div', 'ms-dy-rail');
    const lk = el('div');
    const lkIco = el('div', 'ms-dy-ico');
    lkIco.appendChild(svgIcon('heart', 16));
    lk.appendChild(lkIco);
    lk.appendChild(el('div', '', d.stats['点赞'] || d.stats['赞'] || '1.8w'));
    const cm = el('div');
    const cmIco = el('div', 'ms-dy-ico');
    cmIco.appendChild(svgIcon('comment', 16));
    cm.appendChild(cmIco);
    cm.appendChild(el('div', '', d.stats['评论'] || Math.max(d.comments.length, 64)));
    const st = el('div');
    const stIco = el('div', 'ms-dy-ico');
    stIco.appendChild(svgIcon('bookmark', 16));
    st.appendChild(stIco);
    st.appendChild(el('div', '', d.stats['收藏'] || '2304'));
    rail.appendChild(lk);
    rail.appendChild(cm);
    rail.appendChild(st);
    if (d.stats['转发'] || d.stats['分享']) {
      const sh = el('div');
      const shIco = el('div', 'ms-dy-ico');
      shIco.appendChild(svgIcon('share', 16));
      sh.appendChild(shIco);
      sh.appendChild(el('div', '', d.stats['转发'] || d.stats['分享']));
      rail.appendChild(sh);
    }
    stage.appendChild(rail);
    card.appendChild(stage);

    const cmts = renderCommentSection(d.comments, d.author, '作者');
    if (cmts) card.appendChild(cmts);
    return card;
  }

  function renderBilibiliCard(parsed) {
    const d = extractPostAndComments(parsed, 'UP主');
    const card = el('div', 'ms-card ms-wide ms-app-bilibili');

    const player = el('div', 'ms-bili-player');
    const hasDm = d.danmakus.length > 0;
    const dmLayer = hasDm ? buildDanmakuLayer(d.danmakus) : null;
    if (dmLayer) player.appendChild(dmLayer);

    const mid = el('div');
    mid.style.textAlign = 'center';
    mid.style.margin = '10px 0';
    const play = el('div', 'ms-pvid-play', '▶');
    play.style.margin = '0 auto 8px';
    const vParts = String(d.videos[0] || d.images[0] || '视频画面').split('|');
    mid.appendChild(play);
    mid.appendChild(el('div', 'ms-pvid-desc', vParts[0].trim()));
    player.appendChild(mid);

    const ctrl = el('div', 'ms-pvid-bar');
    ctrl.appendChild(el('span', '', '01:14 / ' + (vParts[1] ? vParts[1].trim() : '04:32')));
    const trk = el('div', 'ms-pvid-track');
    const fill = el('div', 'ms-pvid-fill');
    fill.style.background = '#FB7299';
    trk.appendChild(fill);
    ctrl.appendChild(trk);
    if (dmLayer) {
      const dmBtn = el('button', 'ms-dm-toggle', '弹');
      dmBtn.type = 'button';
      dmBtn.style.border = '0';
      dmBtn.title = '开关弹幕';
      dmBtn.setAttribute('aria-pressed', 'true');
      dmBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        const off = dmLayer.classList.toggle('is-off');
        dmBtn.classList.toggle('is-off', off);
        dmBtn.setAttribute('aria-pressed', off ? 'false' : 'true');
      });
      ctrl.appendChild(dmBtn);
    }
    player.appendChild(ctrl);
    player.addEventListener('click', function () {
      play.textContent = play.textContent === '▶' ? '⏸' : '▶';
    });
    card.appendChild(player);

    const post = el('div', 'ms-feed-post');
    if (d.title) {
      const t = el('div', '', d.title);
      t.style.fontWeight = '750';
      t.style.fontSize = '15.5px';
      t.style.marginBottom = '8px';
      post.appendChild(t);
    }
    const hdr = el('div', 'ms-feed-hdr');
    hdr.appendChild(buildAvatar(d.author));
    const au = el('div', 'ms-feed-author');
    const nm = el('div', 'ms-feed-name');
    nm.appendChild(el('span', '', d.author));
    nm.appendChild(renderBadge('UP主'));
    au.appendChild(nm);
    if (d.bio) au.appendChild(el('div', 'ms-feed-sub', d.bio));
    hdr.appendChild(au);
    const flw = el('span', 'ms-btn-follow', '+ 关注');
    flw.style.background = '#FB7299';
    hdr.appendChild(flw);
    post.appendChild(hdr);

    if (d.postParas.length) {
      const txt = el('div', 'ms-feed-text');
      txt.style.fontSize = '13.5px';
      d.postParas.forEach(function (p) {
        const l = el('div');
        appendRichInline(l, p);
        txt.appendChild(l);
      });
      post.appendChild(txt);
    }
    card.appendChild(post);

    const metaRow = el('div', 'ms-bili-meta');
    metaRow.appendChild(statItem('play', (d.stats['播放'] || d.stats['播放量'] || '12.3万') + ' 播放'));
    if (d.stats['弹幕'] || hasDm) {
      metaRow.appendChild(el('span', '', (d.stats['弹幕'] || String(d.danmakus.length * 120)) + ' 弹幕'));
    }
    metaRow.appendChild(el('span', '', d.stats['日期'] || d.stats['时间'] || '刚刚'));
    if (d.stats['分P']) metaRow.appendChild(el('span', 'ms-bili-part', d.stats['分P']));
    card.appendChild(metaRow);

    const bar = el('div', 'ms-stats-bar');
    bar.appendChild(statItem('thumbUp', d.stats['点赞'] || d.stats['赞'] || '1.2万'));
    bar.appendChild(statItem('coin', d.stats['投币'] || '6420'));
    bar.appendChild(statItem('bookmark', d.stats['收藏'] || '4810'));
    bar.appendChild(statItem('share', d.stats['转发'] || '930'));
    card.appendChild(bar);

    if (d.comments.length) {
      const ch = el('div', 'ms-cmt-head');
      ch.appendChild(el('span', '', '评论 ' + (d.stats['评论'] || d.comments.length)));
      const tabs = el('div', 'ms-cmt-tabs');
      tabs.appendChild(el('span', 'is-on', '最热'));
      tabs.appendChild(el('span', '', '最新'));
      ch.appendChild(tabs);
      card.appendChild(ch);
      const cmts = renderCommentSection(d.comments, d.author, 'UP主');
      if (cmts) card.appendChild(cmts);
    }
    return card;
  }

  /* ---------- 8.9b YouTube 长视频 ---------- */
  function buildChapterBar(chapters, onSelect) {
    if (!chapters || !chapters.length) return null;
    const bar = el('div', 'ms-chapters');
    chapters.forEach(function (ch, idx) {
      const btn = el('button', 'ms-chap-btn' + (idx === 0 ? ' is-on' : ''), ch);
      btn.type = 'button';
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        Array.prototype.forEach.call(bar.children, function (n) { n.classList.remove('is-on'); });
        btn.classList.add('is-on');
        if (onSelect) onSelect(idx, ch);
      });
      bar.appendChild(btn);
    });
    return bar;
  }

  function renderYouTubeCard(parsed) {
    const d = extractPostAndComments(parsed, 'YouTube Creator');
    const card = el('div', 'ms-card ms-wide ms-app-youtube');

    const stage = el('div', 'ms-yt-stage');
    const top = el('div', 'ms-pimg-top');
    const logo = el('span', 'ms-yt-logo');
    logo.appendChild(el('span', 'ms-yt-playtag', '▶'));
    logo.appendChild(el('span', '', 'YouTube'));
    top.appendChild(logo);
    const quality = d.stats['清晰度'] || d.stats['画质'] || '4K';
    top.appendChild(el('span', 'ms-pimg-pill', quality));
    stage.appendChild(top);

    const vParts = String(d.videos[0] || d.images[0] || d.title || '视频画面').split('|');
    const dur = vParts[1] ? vParts[1].trim() : '12:30';
    const mid = el('div');
    mid.style.textAlign = 'center';
    mid.style.margin = '12px 0';
    const play = el('div', 'ms-pvid-play', '▶');
    play.style.margin = '0 auto 8px';
    mid.appendChild(play);
    mid.appendChild(el('div', 'ms-pvid-desc', vParts[0].trim()));
    stage.appendChild(mid);

    const ctrl = el('div', 'ms-pvid-bar');
    const curTime = el('span', '', '01:28 / ' + dur);
    ctrl.appendChild(curTime);
    const trk = el('div', 'ms-pvid-track');
    const fill = el('div', 'ms-pvid-fill ms-yt-fill');
    trk.appendChild(fill);
    ctrl.appendChild(trk);
    stage.appendChild(ctrl);

    const chapBar = buildChapterBar(d.chapters, function (idx, label) {
      const m = label.match(/^(\d{1,2}:\d{2}(?::\d{2})?)/);
      if (m) curTime.textContent = m[1] + ' / ' + dur;
      fill.style.width = Math.min(96, Math.round(((idx + 0.5) / d.chapters.length) * 100)) + '%';
    });
    if (chapBar) stage.appendChild(chapBar);

    stage.addEventListener('click', function () {
      const on = stage.classList.toggle('is-playing');
      play.textContent = on ? '⏸' : '▶';
    });
    card.appendChild(stage);

    const post = el('div', 'ms-feed-post');
    if (d.title) {
      const t = el('div', '', d.title);
      t.style.fontWeight = '750';
      t.style.fontSize = '16px';
      t.style.lineHeight = '1.42';
      t.style.marginBottom = '5px';
      post.appendChild(t);
    }
    const metaSub = el('div', 'ms-feed-sub', (d.stats['观看'] || d.stats['播放'] || '32.8万') + ' 次观看 · ' + (d.stats['日期'] || d.stats['时间'] || '刚刚'));
    metaSub.style.marginBottom = '10px';
    post.appendChild(metaSub);

    const hdr = el('div', 'ms-feed-hdr');
    hdr.appendChild(buildAvatar(d.author));
    const au = el('div', 'ms-feed-author');
    const nm = el('div', 'ms-feed-name');
    nm.appendChild(el('span', '', d.author));
    if (d.badge) nm.appendChild(renderBadge(d.badge));
    au.appendChild(nm);
    if (d.bio) au.appendChild(el('div', 'ms-feed-sub', d.bio));
    hdr.appendChild(au);
    hdr.appendChild(el('span', 'ms-yt-sub-btn', '订阅'));
    post.appendChild(hdr);

    if (d.postParas.length) {
      const txt = el('div', 'ms-feed-text');
      txt.style.fontSize = '13.5px';
      d.postParas.forEach(function (p) {
        const l = el('div');
        appendRichInline(l, p, { timecodes: true });
        txt.appendChild(l);
      });
      post.appendChild(txt);
    }
    card.appendChild(post);

    const pills = el('div', 'ms-yt-pills');
    pills.appendChild(statItem('thumbUp', d.stats['点赞'] || d.stats['赞'] || '1.4万', 'ms-yt-pill'));
    pills.appendChild(statItem('share', '分享', 'ms-yt-pill'));
    pills.appendChild(statItem('bookmark', '保存', 'ms-yt-pill'));
    card.appendChild(pills);

    if (d.comments.length) {
      const ch = el('div', 'ms-cmt-head');
      ch.appendChild(el('span', '', '评论 ' + (d.stats['评论'] || d.comments.length)));
      ch.appendChild(el('span', 'ms-feed-sub', '按热度排序'));
      card.appendChild(ch);
      const cmts = renderCommentSection(d.comments, d.author, '频道主', { timecodes: true });
      if (cmts) card.appendChild(cmts);
    }
    return card;
  }

  /* ---------- 8.9c Pornhub 暗夜黑橙视频 ---------- */
  function buildHeatwaveSvg() {
    if (typeof D.createElementNS !== 'function') return null;
    const svg = D.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 320 28');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ms-ph-heat');
    const area = D.createElementNS(SVG_NS, 'path');
    area.setAttribute('d', 'M0 28 L0 22 Q28 20 52 17 T108 19 Q142 15 168 6 T228 14 Q264 4 290 12 L320 22 L320 28 Z');
    area.setAttribute('fill', 'rgba(255, 144, 0, 0.28)');
    const line = D.createElementNS(SVG_NS, 'path');
    line.setAttribute('d', 'M0 22 Q28 20 52 17 T108 19 Q142 15 168 6 T228 14 Q264 4 290 12 L320 22');
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', '#FF9000');
    line.setAttribute('stroke-width', '1.4');
    svg.appendChild(area);
    svg.appendChild(line);
    return svg;
  }

  function renderPornhubCard(parsed) {
    const d = extractPostAndComments(parsed, 'Verified Channel');
    const card = el('div', 'ms-card ms-wide ms-app-pornhub');

    const stage = el('div', 'ms-ph-stage');
    const top = el('div', 'ms-pimg-top');
    const brand = el('span', 'ms-ph-brand');
    brand.appendChild(D.createTextNode('Porn'));
    brand.appendChild(el('b', '', 'hub'));
    top.appendChild(brand);
    const qual = (parsed.header && parsed.header.extras[0]) || d.stats['清晰度'] || '4K';
    top.appendChild(el('span', 'ms-pimg-pill', qual));
    stage.appendChild(top);

    const vParts = String(d.videos[0] || d.images[0] || d.title || '视频画面').split('|');
    const dur = vParts[1] ? vParts[1].trim() : '16:40';
    const mid = el('div');
    mid.style.textAlign = 'center';
    mid.style.margin = '10px 0';
    const play = el('div', 'ms-pvid-play', '▶');
    play.style.margin = '0 auto 8px';
    play.style.borderColor = '#FF9000';
    mid.appendChild(play);
    mid.appendChild(el('div', 'ms-pvid-desc', vParts[0].trim()));
    stage.appendChild(mid);

    const heat = buildHeatwaveSvg();
    if (heat) stage.appendChild(heat);

    const ctrl = el('div', 'ms-pvid-bar');
    const curTime = el('span', '', '05:40 / ' + dur);
    ctrl.appendChild(curTime);
    const trk = el('div', 'ms-pvid-track');
    const fill = el('div', 'ms-pvid-fill ms-ph-fill');
    trk.appendChild(fill);
    ctrl.appendChild(trk);
    stage.appendChild(ctrl);

    const chapBar = buildChapterBar(d.chapters, function (idx, label) {
      const m = label.match(/^(\d{1,2}:\d{2}(?::\d{2})?)/);
      if (m) curTime.textContent = m[1] + ' / ' + dur;
      fill.style.width = Math.min(96, Math.round(((idx + 0.5) / d.chapters.length) * 100)) + '%';
    });
    if (chapBar) stage.appendChild(chapBar);

    stage.addEventListener('click', function () {
      const on = stage.classList.toggle('is-playing');
      play.textContent = on ? '⏸' : '▶';
    });
    card.appendChild(stage);

    const post = el('div', 'ms-feed-post');
    if (d.title) {
      const t = el('div', '', d.title);
      t.style.fontWeight = '750';
      t.style.fontSize = '15.5px';
      t.style.lineHeight = '1.42';
      post.appendChild(t);
    }

    const rateRaw = String(d.stats['好评率'] || '94%');
    const rateNum = Math.max(1, Math.min(100, parseInt(rateRaw.replace(/[^\d]/g, ''), 10) || 94));
    const meterRow = el('div', 'ms-ph-meter-row');
    meterRow.appendChild(statItem('eye', (d.stats['观看'] || d.stats['播放'] || '62.4万') + ' 次观看'));
    const meter = el('span', 'ms-ph-meter');
    const mTrack = el('span', 'ms-ph-meter-track');
    const mFill = el('span', 'ms-ph-meter-fill');
    mFill.style.width = rateNum + '%';
    mTrack.appendChild(mFill);
    meter.appendChild(mTrack);
    meter.appendChild(el('span', '', rateNum + '%'));
    meterRow.appendChild(meter);
    meterRow.appendChild(el('span', '', d.stats['日期'] || d.stats['时间'] || '刚刚'));
    post.appendChild(meterRow);

    const hdr = el('div', 'ms-feed-hdr');
    hdr.style.marginTop = '12px';
    hdr.style.marginBottom = '6px';
    hdr.appendChild(buildAvatar(d.author));
    const au = el('div', 'ms-feed-author');
    const nm = el('div', 'ms-feed-name');
    nm.appendChild(el('span', '', d.author));
    nm.appendChild(renderBadge(d.badge || '认证频道'));
    au.appendChild(nm);
    hdr.appendChild(au);
    const subBtn = el('span', 'ms-btn-follow', '+ 订阅');
    subBtn.style.background = '#FF9000';
    subBtn.style.color = '#000000';
    hdr.appendChild(subBtn);
    post.appendChild(hdr);

    if (d.postParas.length) {
      const txt = el('div', 'ms-feed-text');
      txt.style.fontSize = '13px';
      d.postParas.forEach(function (p) {
        const l = el('div');
        appendRichInline(l, p, { timecodes: true });
        txt.appendChild(l);
      });
      post.appendChild(txt);
    }

    if (d.tags.length) {
      const cloud = el('div', 'ms-tag-cloud');
      d.tags.forEach(function (tg) { cloud.appendChild(el('span', 'ms-tag-chip', tg.replace(/^#/, ''))); });
      post.appendChild(cloud);
    }
    card.appendChild(post);

    const bar = el('div', 'ms-stats-bar');
    bar.appendChild(statItem('thumbUp', d.stats['点赞'] || d.stats['赞'] || '1.1万'));
    bar.appendChild(statItem('bookmark', d.stats['收藏'] || '4820'));
    bar.appendChild(statItem('comment', d.stats['评论'] || d.comments.length || 24));
    card.appendChild(bar);

    if (d.comments.length) {
      const cmts = renderCommentSection(d.comments, d.author, '频道主', { timecodes: true });
      if (cmts) card.appendChild(cmts);
    }
    return card;
  }

  /* ---------- 8.9d Pixiv 插画与同人站 ---------- */
  function renderPixivCard(parsed) {
    const d = extractPostAndComments(parsed, 'Pixiv 画师');
    const card = el('div', 'ms-card ms-wide ms-app-pixiv');
    const ratingRaw = (parsed.header && parsed.header.extras[0]) || '';
    const isR18 = /r-?18/i.test(ratingRaw) || d.tags.some(function (t) { return /r-?18/i.test(t); });
    const ratingLabel = /r-?18g/i.test(ratingRaw) ? 'R-18G' : (isR18 ? 'R-18' : '');

    if (d.images.length) {
      let cur = 0;
      const mood0 = classifyImageMood(d.images[0]);
      const stage = el('div', 'ms-px-stage ' + mood0.cls);
      const top = el('div', 'ms-pimg-top');
      const leftGrp = el('div');
      leftGrp.style.display = 'flex';
      leftGrp.style.alignItems = 'center';
      leftGrp.style.gap = '6px';
      leftGrp.appendChild(el('span', 'ms-pimg-pill', 'pixiv'));
      if (ratingLabel) leftGrp.appendChild(el('span', 'ms-px-r18', ratingLabel));
      top.appendChild(leftGrp);
      const countPill = el('span', 'ms-pimg-pill', '1 / ' + d.images.length);
      top.appendChild(countPill);
      const cap = el('div', 'ms-pimg-cap', d.images[0]);
      cap.style.webkitLineClamp = '4';
      stage.appendChild(top);
      stage.appendChild(cap);

      stage.addEventListener('click', function () {
        const m = classifyImageMood(d.images[cur]);
        openMediaLightbox(m.cls, 'pixiv · ' + (cur + 1) + '/' + d.images.length, d.images[cur]);
      });

      if (d.images.length > 1) {
        const updateSlide = function () {
          const m = classifyImageMood(d.images[cur]);
          stage.className = 'ms-px-stage ' + m.cls;
          countPill.textContent = (cur + 1) + ' / ' + d.images.length;
          cap.textContent = d.images[cur];
        };
        const prev = el('button', 'ms-xhs-nav ms-xhs-prev', '‹');
        const next = el('button', 'ms-xhs-nav ms-xhs-next', '›');
        prev.type = 'button';
        next.type = 'button';
        prev.setAttribute('aria-label', '上一张插画');
        next.setAttribute('aria-label', '下一张插画');
        prev.addEventListener('click', function (e) { e.stopPropagation(); cur = (cur - 1 + d.images.length) % d.images.length; updateSlide(); });
        next.addEventListener('click', function (e) { e.stopPropagation(); cur = (cur + 1) % d.images.length; updateSlide(); });
        stage.appendChild(prev);
        stage.appendChild(next);
      }
      card.appendChild(stage);
    }

    const post = el('div', 'ms-feed-post');
    if (d.title) {
      const t = el('div', '', d.title);
      t.style.fontWeight = '800';
      t.style.fontSize = '16.5px';
      t.style.marginBottom = '6px';
      post.appendChild(t);
    }
    if (d.tags.length) {
      const cloud = el('div', 'ms-tag-cloud');
      cloud.style.marginTop = '2px';
      cloud.style.marginBottom = '10px';
      d.tags.forEach(function (tg) {
        const label = tg.charAt(0) === '#' ? tg : ('#' + tg);
        cloud.appendChild(el('span', /r-?18/i.test(tg) ? 'ms-px-r18' : 'ms-px-tag', label));
      });
      post.appendChild(cloud);
    }
    if (d.postParas.length) {
      const txt = el('div', 'ms-feed-text');
      txt.style.fontSize = '13.5px';
      txt.style.marginBottom = '12px';
      d.postParas.forEach(function (p) {
        const l = el('div');
        appendRichInline(l, p);
        txt.appendChild(l);
      });
      post.appendChild(txt);
    }

    const hdr = el('div', 'ms-feed-hdr');
    hdr.style.marginBottom = '0';
    hdr.appendChild(buildAvatar(d.author));
    const au = el('div', 'ms-feed-author');
    au.appendChild(el('div', 'ms-feed-name', d.author));
    au.appendChild(el('div', 'ms-feed-sub', (d.stats['日期'] || d.stats['时间'] || '今日') + ' 投稿'));
    hdr.appendChild(au);
    hdr.appendChild(el('span', 'ms-px-follow', '+ 关注'));
    post.appendChild(hdr);
    card.appendChild(post);

    const bar = el('div', 'ms-stats-bar');
    bar.appendChild(statItem('eye', d.stats['浏览'] || '2.6万'));
    bar.appendChild(statItem('thumbUp', d.stats['喜欢'] || d.stats['点赞'] || '4200'));
    bar.appendChild(statItem('heart', d.stats['收藏'] || d.stats['书签'] || '8600'));
    card.appendChild(bar);

    const cmts = renderCommentSection(d.comments, d.author, '画师');
    if (cmts) card.appendChild(cmts);
    return card;
  }

  /* ---------- 8.9e 创作者赞助订阅（Fanbox / Fantia / OnlyFans） ---------- */
  function renderCreatorSubCard(app, parsed) {
    const d = extractPostAndComments(parsed, app === 'onlyfans' ? 'Creator' : '创作者');
    const card = el('div', 'ms-card ms-wide ms-app-' + app);
    const brandMap = { fanbox: 'PIXIV FANBOX', fantia: 'Fantia', onlyfans: 'OnlyFans' };
    const tierText = d.bio || (app === 'onlyfans' ? 'Subscription' : '支援者限定');

    const top = el('div', 'ms-sub-top');
    top.appendChild(el('span', 'ms-sub-brand', brandMap[app] || app));
    top.appendChild(el('span', 'ms-sub-tier', tierText));
    card.appendChild(top);

    const post = el('div', 'ms-feed-post');
    const hdr = el('div', 'ms-feed-hdr');
    hdr.appendChild(buildAvatar(d.author));
    const au = el('div', 'ms-feed-author');
    const nm = el('div', 'ms-feed-name');
    nm.appendChild(el('span', '', d.author));
    if (app === 'onlyfans') nm.appendChild(el('span', 'ms-badge ms-badge-v-blue', '✓'));
    else if (d.badge) nm.appendChild(renderBadge(d.badge));
    au.appendChild(nm);
    const subLine = app === 'onlyfans'
      ? (d.handle + (d.stats['订阅者'] ? ' · ' + d.stats['订阅者'] + ' 订阅' : ''))
      : (d.stats['订阅者'] || d.stats['赞助者'] ? (d.stats['订阅者'] || d.stats['赞助者']) + ' 位支援者' : '创作者动态');
    au.appendChild(el('div', 'ms-feed-sub', subLine));
    hdr.appendChild(au);
    post.appendChild(hdr);

    if (d.title) {
      const t = el('div', '', d.title);
      t.style.fontWeight = '750';
      t.style.fontSize = '15.5px';
      t.style.marginBottom = '6px';
      post.appendChild(t);
    }

    if (d.plans.length) {
      const pl = el('div', 'ms-sub-plans');
      d.plans.forEach(function (p) { pl.appendChild(el('span', 'ms-sub-plan', p)); });
      post.appendChild(pl);
    }

    if (d.postParas.length) {
      const txt = el('div', 'ms-feed-text');
      d.postParas.forEach(function (p) {
        const l = el('div');
        appendRichInline(l, p);
        txt.appendChild(l);
      });
      post.appendChild(txt);
    }

    if (d.images.length) post.appendChild(buildImageGrid(d.images, app));
    d.videos.forEach(function (v) { post.appendChild(createPseudoVideo(v)); });
    d.extras.forEach(function (tk) {
      const w = createMediaWidget(tk.kind, tk.val, app);
      if (w) { w.style.marginTop = '10px'; post.appendChild(w); }
    });
    card.appendChild(post);

    const bar = el('div', 'ms-stats-bar');
    bar.appendChild(statItem('heart', d.stats['点赞'] || d.stats['赞'] || '680'));
    bar.appendChild(statItem('comment', d.stats['评论'] || Math.max(d.comments.length, 6)));
    if (d.stats['打赏'] || app === 'onlyfans') {
      bar.appendChild(statItem('tip', '打赏 ' + (d.stats['打赏'] || '$20')));
    } else {
      bar.appendChild(statItem('bookmark', d.stats['赞助者'] || d.stats['订阅者'] || '支援'));
    }
    card.appendChild(bar);

    const cmts = renderCommentSection(d.comments, d.author, '创作者');
    if (cmts) card.appendChild(cmts);
    return card;
  }

  /* ---------- 8.10 闲鱼 / 外卖订单 / 新闻与蓝底警情通报 ---------- */
  function renderXianyuCard(parsed) {
    const d = extractPostAndComments(parsed, '闲鱼卖家');
    const card = el('div', 'ms-card ms-app-xianyu');
    const hdr = el('div', 'ms-xy-hdr');
    hdr.appendChild(el('span', '', '🐟 闲鱼 · 二手闲置'));
    hdr.appendChild(el('span', '', '芝麻信用极好'));
    card.appendChild(hdr);

    const post = el('div', 'ms-feed-post');
    let price = d.stats['价格'] || d.stats['售价'] || '';
    if (!price && parsed.header && parsed.header.extras.length) {
      price = parsed.header.extras[0];
    }
    if (!price) price = '￥99';
    if (!/^￥|¥/.test(price)) price = '￥' + price;
    post.appendChild(el('div', 'ms-xy-price', price));

    if (d.title) {
      const t = el('div', '', d.title);
      t.style.fontWeight = '700';
      t.style.marginBottom = '6px';
      post.appendChild(t);
    }
    const txt = el('div', 'ms-feed-text');
    d.postParas.forEach(function (p) {
      const l = el('div');
      appendRichInline(l, p);
      txt.appendChild(l);
    });
    post.appendChild(txt);
    if (d.images.length) post.appendChild(buildImageGrid(d.images, 'xianyu'));
    card.appendChild(post);

    const cmts = renderCommentSection(d.comments, d.author, '卖家');
    if (cmts) card.appendChild(cmts);
    return card;
  }

  function renderOrderCard(parsed) {
    const card = el('div', 'ms-card ms-app-order');
    const hdr = parsed.header;
    const shop = hdr ? (hdr.prefix || hdr.title) : '生活服务订单';
    const status = (hdr && hdr.prefix ? hdr.title : (hdr && hdr.extras[0])) || '已完成';

    const top = el('div', 'ms-order-hdr');
    top.appendChild(el('span', '', '🧾 ' + shop));
    top.appendChild(el('span', '', status));
    card.appendChild(top);

    const body = el('div', 'ms-feed-post');
    parsed.items.forEach(function (it) {
      if (it.type === 'msg') {
        const r = el('div', 'ms-order-row');
        r.appendChild(el('span', '', it.speaker));
        r.appendChild(el('strong', '', it.content));
        body.appendChild(r);
      } else if (it.type === 'line') {
        const parts = it.content.split(/\s*[|｜]\s*/);
        const r = el('div', 'ms-order-row');
        r.appendChild(el('span', '', parts[0]));
        if (parts[1]) r.appendChild(el('strong', '', parts[1]));
        body.appendChild(r);
      } else if (it.type === 'stats') {
        Object.keys(it.stats).forEach(function (k) {
          const r = el('div', 'ms-order-row');
          r.appendChild(el('span', '', k));
          r.appendChild(el('strong', '', it.stats[k]));
          body.appendChild(r);
        });
      }
    });
    card.appendChild(body);
    return card;
  }

  function renderPoliceOrNewsCard(app, rawTag, parsed) {
    if (app === 'police' || /警情|通报|通告/.test(rawTag)) {
      const card = el('div', 'ms-card ms-wide ms-app-police');
      const inner = el('div', 'ms-police-inner');
      const title = (parsed.header && parsed.header.title) || rawTag || '警情通报';
      inner.appendChild(el('div', 'ms-police-title', title));
      const bd = el('div', 'ms-police-body');
      let sign = (parsed.header && parsed.header.prefix) ? parsed.header.prefix : '';
      parsed.items.forEach(function (it) {
        if (it.type === 'msg' && /^(落款|发布单位|署名|时间|日期)$/.test(it.speaker)) {
          sign += (sign ? '\n' : '') + it.content;
        } else {
          const txt = it.type === 'msg' ? (it.speaker + '：' + it.content) : (it.content || it.text || '');
          if (txt) {
            const p = el('div');
            appendRichInline(p, txt);
            bd.appendChild(p);
          }
        }
      });
      inner.appendChild(bd);
      if (sign || (parsed.header && parsed.header.extras.length)) {
        const sg = el('div', 'ms-police-sign');
        sg.style.whiteSpace = 'pre-line';
        sg.textContent = sign + (parsed.header && parsed.header.extras.length ? '\n' + parsed.header.extras.join('\n') : '');
        inner.appendChild(sg);
      }
      card.appendChild(inner);
      return card;
    }

    const d = extractPostAndComments(parsed, '新闻客户端');
    const card = el('div', 'ms-card ms-wide ms-app-news');
    const post = el('div', 'ms-feed-post');
    const badgeRow = el('div');
    badgeRow.style.marginBottom = '8px';
    badgeRow.style.display = 'flex';
    badgeRow.style.alignItems = 'center';
    badgeRow.style.gap = '8px';
    const b = el('span', 'ms-badge ms-badge-author', '快讯');
    b.style.borderRadius = '4px';
    badgeRow.appendChild(b);
    badgeRow.appendChild(el('span', 'ms-feed-sub', d.author + (d.bio ? ' · ' + d.bio : ' · 刚刚')));
    post.appendChild(badgeRow);

    if (d.title) {
      const t = el('div', '', d.title);
      t.style.fontSize = '16.5px';
      t.style.fontWeight = '750';
      t.style.marginBottom = '8px';
      post.appendChild(t);
    }
    const txt = el('div', 'ms-feed-text');
    d.postParas.forEach(function (p) {
      const l = el('div');
      appendRichInline(l, p);
      txt.appendChild(l);
    });
    post.appendChild(txt);
    if (d.images.length) post.appendChild(buildImageGrid(d.images, 'news'));
    card.appendChild(post);
    const cmts = renderCommentSection(d.comments, d.author, '编辑');
    if (cmts) card.appendChild(cmts);
    return card;
  }


  function renderMusicCard(parsed) {
    const d = extractPostAndComments(parsed, '网易云音乐');
    const card = el('div', 'ms-card ms-app-music');
    const hdr = parsed.header;
    const song = hdr ? (hdr.title || hdr.raw) : (d.title || '未命名单曲');
    const artist = (hdr && hdr.prefix) ? hdr.prefix : (hdr && hdr.extras[0] ? hdr.extras[0] : d.author);

    const top = el('div', 'ms-music-top');
    const vinyl = el('div', 'ms-vinyl is-spinning', '♪');
    vinyl.title = '点击播放/暂停黑胶旋转';
    vinyl.addEventListener('click', function () {
      vinyl.classList.toggle('is-spinning');
    });
    top.appendChild(vinyl);

    const meta = el('div', 'ms-music-meta');
    meta.appendChild(el('div', 'ms-music-song', song));
    meta.appendChild(el('div', 'ms-music-artist', '歌手：' + artist + ' · 网易云音乐黑胶VIP'));
    if (d.postParas.length) {
      meta.appendChild(el('div', 'ms-music-lyric', '“' + d.postParas.join(' / ') + '”'));
    }
    top.appendChild(meta);
    card.appendChild(top);

    const cmts = renderCommentSection(d.comments, artist, '音乐人');
    if (cmts) {
      const subHdr = el('div', 'ms-feed-sub', '🔥 精彩热评');
      subHdr.style.padding = '8px 16px 0';
      subHdr.style.fontWeight = '700';
      card.appendChild(subHdr);
      card.appendChild(cmts);
    }
    return card;
  }

  function renderLiveCard(parsed) {
    const hdr = parsed.header;
    const host = (hdr && hdr.prefix) || '人气主播';
    const roomTitle = (hdr && hdr.title) || '正在直播中';
    const viewers = (hdr && hdr.extras[0]) || '2.4万看过';

    const card = el('div', 'ms-card ms-app-live');
    const stage = el('div', 'ms-live-stage');

    const topRow = el('div');
    topRow.style.display = 'flex';
    topRow.style.alignItems = 'center';
    topRow.style.justifyContent = 'space-between';
    topRow.style.gap = '8px';
    const leftPill = el('div');
    leftPill.style.display = 'flex';
    leftPill.style.alignItems = 'center';
    leftPill.style.gap = '7px';
    leftPill.appendChild(el('span', 'ms-live-pill', '● LIVE'));
    const rt = el('span', '', host + ' · ' + roomTitle);
    rt.style.fontWeight = '700';
    rt.style.fontSize = '13px';
    leftPill.appendChild(rt);
    topRow.appendChild(leftPill);
    topRow.appendChild(el('span', 'ms-pimg-pill', viewers));
    stage.appendChild(topRow);

    let sceneDesc = '直播镜头画面实时推流中';
    const chatRows = [];

    parsed.items.forEach(function (it) {
      if (it.type === 'line') {
        const sm = splitTextAndMedia(it.content);
        sm.tokens.forEach(function (tk) {
          if (tk.kind === '视频' || tk.kind === '图片' || tk.kind === '照片') sceneDesc = tk.val.split('|')[0].trim();
          else chatRows.push({ gift: true, text: '🎁 ' + tk.val });
        });
        if (sm.text) {
          if (/送出|打赏|火箭|嘉年华|超火|跑车|舰长|SC/.test(sm.text)) chatRows.push({ gift: true, text: '🎁 ' + sm.text });
          else sceneDesc = sm.text;
        }
      } else if (it.type === 'system') {
        chatRows.push({ gift: true, text: '✨ ' + it.text });
      } else if (it.type === 'msg') {
        if (/^(画面|镜头)$/.test(it.speaker)) {
          sceneDesc = splitTextAndMedia(it.content).text || it.content;
        } else if (/送出|打赏|加入舰长|醒目留言|SC/.test(it.content)) {
          chatRows.push({ gift: true, text: '🎁 ' + it.speaker + ' ' + it.content });
        } else {
          chatRows.push({ gift: false, speaker: it.speaker, badge: it.badge, isSelf: it.isSelf, content: it.content });
        }
      }
    });

    const mid = el('div', 'ms-pimg-cap', '🎥 ' + sceneDesc);
    mid.style.margin = '18px 0 8px';
    stage.appendChild(mid);
    card.appendChild(stage);

    if (chatRows.length) {
      const chat = el('div', 'ms-live-chat');
      chatRows.forEach(function (r) {
        if (r.gift) {
          chat.appendChild(el('div', 'ms-live-gift', r.text));
        } else {
          const row = el('div');
          if (r.badge) {
            const b = renderBadge(r.badge);
            b.style.marginRight = '5px';
            row.appendChild(b);
          }
          if (r.isSelf) {
            const sb = el('span', 'ms-badge ms-badge-self', '我');
            sb.style.marginRight = '5px';
            row.appendChild(sb);
          }
          row.appendChild(el('span', 'ms-live-msg-user', r.speaker + '：'));
          appendRichInline(row, splitTextAndMedia(r.content).text || r.content);
          chat.appendChild(row);
        }
      });
      card.appendChild(chat);
    }
    return card;
  }

  function renderEmailCard(parsed) {
    const card = el('div', 'ms-card ms-wide ms-app-email');
    const hdr = parsed.header;
    let subj = hdr ? hdr.title : '无主题邮件';
    let from = (hdr && hdr.prefix) || '';
    let to = '';
    let time = (hdr && hdr.extras[0]) || '刚刚';
    const paras = [];
    const attachments = [];

    parsed.items.forEach(function (it) {
      if (it.type === 'msg') {
        if (/^(发件人|From)$/i.test(it.speaker)) from = it.content;
        else if (/^(收件人|To)$/i.test(it.speaker)) to = it.content;
        else if (/^(主题|标题|Subject)$/i.test(it.speaker)) subj = it.content;
        else if (/^(时间|日期|Date)$/i.test(it.speaker)) time = it.content;
        else {
          if (!from) from = it.speaker;
          const sm = splitTextAndMedia(it.content);
          if (sm.text) paras.push(sm.text);
          sm.tokens.forEach(function (tk) { attachments.push(tk); });
        }
      } else if (it.type === 'line') {
        const sm = splitTextAndMedia(it.content);
        if (sm.text) paras.push(sm.text);
        sm.tokens.forEach(function (tk) { attachments.push(tk); });
      }
    });

    const top = el('div', 'ms-email-hdr');
    top.appendChild(el('div', 'ms-email-subj', '✉️ ' + subj));
    const meta = el('div', 'ms-email-meta');
    meta.appendChild(el('div', '', '发件人：' + (from || 'system@mail.com')));
    if (to) meta.appendChild(el('div', '', '收件人：' + to));
    meta.appendChild(el('div', '', '时　间：' + time));
    top.appendChild(meta);
    card.appendChild(top);

    const bd = el('div', 'ms-feed-post');
    const txt = el('div', 'ms-feed-text');
    paras.forEach(function (p) {
      const l = el('div');
      appendRichInline(l, p);
      txt.appendChild(l);
    });
    bd.appendChild(txt);
    attachments.forEach(function (tk) {
      const w = createMediaWidget(tk.kind, tk.val, 'email');
      if (w) { w.style.marginTop = '10px'; bd.appendChild(w); }
    });
    card.appendChild(bd);
    return card;
  }

  /* ---------- 统一渲染总入口 ---------- */
  /* ============================================================
     7.5 通用小工具：评分、点赞、媒体拆分
     ============================================================ */
  const DB_META_KEYS = ['导演', '主演', '类型', '年份', '地区', '片长', '又名', '作者', '出版社', '出版年', '页数', '定价', 'ISBN', '简介'];

  function splitTrailingLike(text) {
    const s = String(text || '');
    const m = s.match(TRAILING_LIKE_RE);
    return m ? { text: m[1].trim(), like: m[2] } : { text: s, like: '' };
  }

  function starText(score10) {
    const n = Math.max(0, Math.min(5, Math.round(Number(score10) / 2)));
    return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
  }

  function pseudoCount(text, base) {
    const m = String(text || '').match(/([\d.]+)\s*([万亿])?/);
    if (m) return m[1] + (m[2] || '');
    return String(base || '');
  }

  /* ============================================================
     7.6 豆瓣小组
     ============================================================ */
  function renderDoubanCard(parsed) {
    const card = el('div', 'ms-card ms-wide ms-app-douban');
    const hdr = parsed.header;
    const group = hdr && hdr.prefix ? hdr.prefix : '豆瓣小组';
    const title = hdr ? hdr.title : '';
    const floors = groupFloors(parsed.items);

    const top = el('div', 'ms-db-top');
    const grp = el('div', 'ms-db-grp');
    grp.appendChild(el('div', 'ms-db-logo', '豆'));
    const gi = el('div');
    gi.appendChild(el('div', 'ms-db-gname', group));
    gi.appendChild(el('div', 'ms-db-gsub', '小组讨论 · ' + Math.max(6, floors.length * 4 + 3) + ' 人参与'));
    grp.appendChild(gi);
    grp.appendChild(el('span', 'ms-db-follow', '+ 加入小组'));
    top.appendChild(grp);
    if (title) top.appendChild(el('div', 'ms-db-title', title));
    top.appendChild(el('div', 'ms-db-tmeta', '来自 豆瓣小组 · ' + (floors.length ? floors[0].speaker : '豆友') + ' 发起'));
    card.appendChild(top);

    const lzName = floors.length ? floors[0].speaker : '';
    floors.forEach(function (fl, idx) {
      const box = el('div', 'ms-floor');
      const fh = el('div', 'ms-floor-hdr');
      fh.appendChild(buildAvatar(fl.speaker));

      const info = el('div', 'ms-floor-info');
      const nm = el('div', 'ms-floor-name');
      nm.appendChild(el('span', '', fl.speaker));
      if (fl.speaker !== '楼主') {
        if (idx === 0 || fl.badge === '楼主' || (lzName && fl.speaker === lzName)) nm.appendChild(renderBadge('楼主'));
        else if (fl.badge) nm.appendChild(renderBadge(fl.badge));
      }
      if (fl.isSelf) nm.appendChild(el('span', 'ms-badge ms-badge-self', '我'));
      nm.appendChild(el('span', 'ms-db-floor-no', (idx + 1) + '楼'));
      info.appendChild(nm);
      info.appendChild(el('div', 'ms-floor-sub', '刚刚 · 回应 ' + (3 + (hashStr(fl.speaker) % 26))));
      fh.appendChild(info);
      box.appendChild(fh);

      const body = el('div', 'ms-floor-body');
      const imgs = [];
      fl.lines.forEach(function (ln) {
        const sm = splitTextAndMedia(ln);
        if (sm.text) {
          const p = el('div');
          appendRichInline(p, sm.text);
          body.appendChild(p);
        }
        sm.tokens.forEach(function (tk) {
          if (tk.kind === '图片' || tk.kind === '照片' || tk.kind === '配图') imgs.push(tk.val);
          else {
            const w = createMediaWidget(tk.kind, tk.val, 'douban');
            if (w) body.appendChild(w);
          }
        });
      });
      if (imgs.length) body.appendChild(buildImageGrid(imgs, 'douban'));
      box.appendChild(body);

      if (fl.replies.length) {
        const lzl = el('div', 'ms-db-lzl');
        fl.replies.forEach(function (rp) {
          const row = el('div', 'ms-lzl-item');
          row.appendChild(el('span', 'ms-lzl-user', rp.speaker));
          if (rp.isSelf) {
            const sb = el('span', 'ms-badge ms-badge-self', '我');
            sb.style.marginLeft = '4px';
            row.appendChild(sb);
          }
          if (rp.speaker !== '楼主' && (rp.speaker === lzName || rp.badge === '楼主')) {
            const lb = renderBadge('楼主');
            lb.style.marginLeft = '4px';
            row.appendChild(lb);
          }
          if (rp.resolvedTarget) {
            row.appendChild(D.createTextNode(' 回复 '));
            row.appendChild(el('span', 'ms-lzl-user', rp.resolvedTarget));
          }
          row.appendChild(D.createTextNode('：'));
          appendRichInline(row, splitTextAndMedia(rp.content).text || rp.content);
          lzl.appendChild(row);
        });
        box.appendChild(lzl);
      }

      const act = el('div', 'ms-db-actions');
      act.appendChild(el('span', '', '♡ 赞 ' + (idx ? (2 + (hashStr(fl.speaker) % 40)) : (18 + (hashStr(fl.speaker) % 90)))));
      act.appendChild(el('span', '', '↩ 回应'));
      act.appendChild(el('span', '', '⋯'));
      box.appendChild(act);
      card.appendChild(box);
    });

    return card;
  }

  /* ============================================================
     7.7 豆瓣电影 / 豆瓣读书
     ============================================================ */
  function renderDoubanMediaCard(rawTag, parsed) {
    const isBook = /读书|图书|书/.test(rawTag);
    const card = el('div', 'ms-card ms-app-douban-media');
    const hdr = parsed.header;
    const fullTitle = hdr ? (hdr.prefix ? hdr.prefix + '：' + hdr.title : hdr.title) : '';
    const title = fullTitle || (isBook ? '未命名图书' : '未命名影片');
    const rawScore = hdr && hdr.extras.length ? String(hdr.extras[0]).replace(/[^\d.]/g, '') : '';
    const score = Math.max(0, Math.min(10, parseFloat(rawScore) || 8.2));

    const meta = {};
    const images = [];
    const reviews = [];
    const dist = [];
    let intro = '';
    let stats = {};
    let cur = null;
    let inReviews = false;

    parsed.items.forEach(function (it) {
      if (it.type === 'divider') { inReviews = true; return; }
      if (it.type === 'stats') { stats = Object.assign(stats, it.stats); return; }
      if (it.type === 'line') {
        const sm = splitTextAndMedia(it.content);
        const txt = String(sm.text || '').trim();
        if (txt) {
          const dm = txt.match(/^([1-5])\s*星\s*[：:]?\s*(\d+)\s*%?$/);
          if (dm) {
            dist.push({ star: Number(dm[1]), pct: Number(dm[2]) });
          } else if (!inReviews) {
            const km = txt.match(/^([^：:]{1,6})[：:]\s*([\s\S]+)$/);
            if (km && DB_META_KEYS.indexOf(km[1]) >= 0) {
              if (km[1] === '简介') intro = km[2];
              else meta[km[1]] = km[2];
            } else {
              intro += (intro ? ' ' : '') + txt;
            }
          } else if (cur) {
            cur.content += ' ' + txt;
          }
        }
        sm.tokens.forEach(function (tk) {
          if (tk.kind === '图片' || tk.kind === '照片' || tk.kind === '配图') images.push(tk.val);
        });
        return;
      }
      if (it.type === 'msg') {
        if (!inReviews && DB_META_KEYS.indexOf(it.speaker) >= 0) {
          if (it.speaker === '简介') intro = it.content;
          else meta[it.speaker] = it.content;
          return;
        }
        if (it.replyLevel > 0 && cur) { cur.subs.push(it); return; }
        if (!inReviews) inReviews = true;
        cur = { speaker: it.speaker, isSelf: it.isSelf, badge: it.badge, content: it.content, subs: [] };
        reviews.push(cur);
      }
    });

    const hero = el('div', 'ms-db-hero');
    const poster = el('div', 'ms-db-poster ' + classifyImageMood(images[0] || title).cls);
    poster.appendChild(el('b', '', Array.from(title)[0] || '豆'));
    poster.appendChild(el('span', '', isBook ? '豆瓣读书' : '豆瓣电影'));
    hero.appendChild(poster);

    const info = el('div', 'ms-db-info');
    info.appendChild(el('div', 'ms-db-kicker', isBook ? '豆瓣读书 · 图书' : '豆瓣电影 · 影片'));
    info.appendChild(el('div', 'ms-db-name', title));
    const subParts = [];
    ['年份', '地区', '类型', '导演', '主演', '作者', '出版社'].forEach(function (k) {
      if (!meta[k]) return;
      if (k === '导演' || k === '主演' || k === '作者') subParts.push(k + '：' + meta[k]);
      else subParts.push(meta[k]);
    });
    if (subParts.length) info.appendChild(el('div', 'ms-db-sub', subParts.join(' / ')));

    const sr = el('div', 'ms-db-score-row');
    sr.appendChild(el('span', 'ms-db-score', score.toFixed(1)));
    const sc = el('div');
    sc.appendChild(el('div', 'ms-db-stars', starText(score)));
    sc.appendChild(el('div', 'ms-db-score-sub', (stats['评价人数'] || stats['评价'] || (12000 + (hashStr(title) % 88000))) + ' 人评价'));
    sr.appendChild(sc);
    info.appendChild(sr);
    hero.appendChild(info);
    card.appendChild(hero);

    const rawRows = dist.length ? dist : (function () {
      const r5 = Math.max(2, Math.round(score * 7.8));
      const r4 = Math.max(4, Math.round((10 - Math.abs(score - 7.5)) * 4.5));
      const r3 = Math.max(2, Math.round((10 - score) * 3.2 + 3));
      const r2 = Math.max(1, Math.round((10 - score) * 1.1 + 1));
      const r1 = 1;
      const sum = r5 + r4 + r3 + r2 + r1;
      const p5 = Math.round((r5 / sum) * 100);
      const p4 = Math.round((r4 / sum) * 100);
      const p3 = Math.round((r3 / sum) * 100);
      const p2 = Math.round((r2 / sum) * 100);
      const p1 = Math.max(1, 100 - p5 - p4 - p3 - p2);
      return [
        { star: 5, pct: p5 },
        { star: 4, pct: p4 },
        { star: 3, pct: p3 },
        { star: 2, pct: p2 },
        { star: 1, pct: p1 }
      ];
    })();
    const rows = rawRows;
    const db = el('div', 'ms-db-dist');
    rows.slice().sort(function (a, b) { return b.star - a.star; }).forEach(function (r) {
      const line = el('div', 'ms-db-dist-row');
      line.appendChild(el('span', '', r.star + '星'));
      const bar = el('div', 'ms-db-dist-bar');
      const fill = el('i');
      fill.style.width = Math.max(1, Math.min(100, r.pct)) + '%';
      bar.appendChild(fill);
      line.appendChild(bar);
      line.appendChild(el('span', '', r.pct + '%'));
      db.appendChild(line);
    });
    card.appendChild(db);

    if (intro) {
      const ib = el('div', 'ms-db-intro');
      appendRichInline(ib, intro);
      card.appendChild(ib);
    }

    if (reviews.length) {
      const sec = el('div', 'ms-db-sec');
      sec.appendChild(el('span', '', '短评'));
      sec.appendChild(el('em', '', reviews.length + ' 条'));
      card.appendChild(sec);
      reviews.forEach(function (rv) {
        const box = el('div', 'ms-db-review');
        box.appendChild(buildAvatar(rv.speaker));
        const main = el('div', 'ms-db-rv-main');
        const h = el('div', 'ms-db-rv-hdr');
        h.appendChild(el('span', '', rv.speaker));
        if (rv.badge) h.appendChild(renderBadge(rv.badge));
        if (rv.isSelf) h.appendChild(el('span', 'ms-badge ms-badge-self', '我'));
        main.appendChild(h);
        const stars = 3 + (hashStr(rv.speaker + rv.content) % 3);
        main.appendChild(el('div', 'ms-db-rv-stars', starText(stars * 2)));
        const txt = el('div', 'ms-db-rv-txt');
        const lk = splitTrailingLike(rv.content);
        appendRichInline(txt, lk.text);
        main.appendChild(txt);
        const ftr = el('div', 'ms-db-rv-ftr');
        ftr.appendChild(el('span', '', lk.like ? '有用 ' + lk.like : '有用'));
        ftr.appendChild(el('span', '', '回应'));
        main.appendChild(ftr);

        if (rv.subs.length) {
          const subs = el('div', 'ms-db-lzl');
          rv.subs.forEach(function (sb) {
            const r = el('div', 'ms-lzl-item');
            r.appendChild(el('span', 'ms-lzl-user', sb.speaker));
            r.appendChild(D.createTextNode('：'));
            appendRichInline(r, splitTextAndMedia(sb.content).text || sb.content);
            subs.appendChild(r);
          });
          main.appendChild(subs);
        }
        box.appendChild(main);
        card.appendChild(box);
      });
    }

    return card;
  }

  /* ============================================================
     7.8 淘宝商品与评价
     ============================================================ */
  function renderTaobaoCard(parsed) {
    const card = el('div', 'ms-card ms-app-taobao');
    const hdr = parsed.header;
    const title = hdr ? hdr.title : '未命名商品';
    const extras = (hdr && hdr.extras) || [];
    let price = '';
    let orig = '';
    extras.forEach(function (x) {
      if (!/￥|¥|\d/.test(x)) return;
      if (!price) price = x;
      else if (!orig) orig = x;
    });

    let shop = hdr && hdr.prefix ? hdr.prefix : '';
    let sales = '';
    let desc = '';
    const specs = [];
    const images = [];
    const reviews = [];
    const qa = [];
    let stats = {};
    let cur = null;
    let curQ = null;
    let inReviews = false;

    parsed.items.forEach(function (it) {
      if (it.type === 'stats') { stats = Object.assign(stats, it.stats); return; }
      if (it.type === 'divider') { inReviews = true; return; }
      if (it.type === 'line') {
        const sm = splitTextAndMedia(it.content);
        const txt = String(sm.text || '').trim();
        if (txt) {
          if (/^(已售|销量|月销|成交)/.test(txt)) sales = txt;
          else if (inReviews && cur) cur.content += ' ' + txt;
          else if (!inReviews) desc += (desc ? ' ' : '') + txt;
        }
        sm.tokens.forEach(function (tk) {
          if (tk.kind === '图片' || tk.kind === '照片' || tk.kind === '配图') {
            if (inReviews && cur) cur.images.push(tk.val);
            else images.push(tk.val);
          }
        });
        return;
      }
      if (it.type !== 'msg') return;

      const spk = it.speaker;
      if (spk === '店铺') { shop = it.content; return; }
      if (spk === '规格' || spk === '选项' || spk === '版本' || spk === '颜色' || spk === '尺码') {
        String(it.content).split(/\s*[\/、,，]\s*/).forEach(function (x) { if (x) specs.push(x); });
        return;
      }
      if (spk === '简介' || spk === '详情' || spk === '商品描述') { desc += (desc ? ' ' : '') + it.content; return; }
      if (spk === '问') {
        curQ = { q: it.content, answers: [] };
        qa.push(curQ);
        return;
      }
      if (spk === '答') {
        if (curQ) curQ.answers.push(it.content);
        return;
      }
      if (spk === '追评' && cur) {
        const fsm = splitTextAndMedia(it.content);
        cur.follow = fsm.text;
        fsm.tokens.forEach(function (tk) {
          if (tk.kind === '图片' || tk.kind === '照片' || tk.kind === '配图') cur.images.push(tk.val);
        });
        return;
      }
      if (it.replyLevel > 0 && cur) {
        cur.replies.push(it);
        return;
      }
      if (!inReviews) inReviews = true;
      const rvsm = splitTextAndMedia(it.content);
      cur = {
        speaker: spk,
        isSelf: it.isSelf,
        badge: it.badge,
        content: rvsm.text,
        images: rvsm.tokens.filter(function (tk) {
          return tk.kind === '图片' || tk.kind === '照片' || tk.kind === '配图';
        }).map(function (tk) { return tk.val; }),
        replies: [],
        follow: ''
      };
      reviews.push(cur);
    });

    /* 主图与缩略图 */
    if (images.length) {
      const gal = el('div', 'ms-tb-gallery');
      const main = el('div', 'ms-tb-main');
      const renderMain = function (idx) {
        main.textContent = '';
        main.appendChild(createPseudoImage(images[idx], '商品图 ' + (idx + 1) + '/' + images.length));
      };
      renderMain(0);
      gal.appendChild(main);

      const thumbs = el('div', 'ms-tb-thumbs');
      images.slice(0, 6).forEach(function (img, idx) {
        const th = el('div', 'ms-tb-thumb' + (idx === 0 ? ' is-on' : ''));
        th.appendChild(el('div', 'ms-pimg ' + classifyImageMood(img).cls));
        th.addEventListener('click', function (ev) {
          ev.stopPropagation();
          Array.prototype.forEach.call(thumbs.children, function (n) { n.classList.remove('is-on'); });
          th.classList.add('is-on');
          renderMain(idx);
        });
        thumbs.appendChild(th);
      });
      gal.appendChild(thumbs);
      card.appendChild(gal);
    }

    const pb = el('div', 'ms-tb-pricebox');
    if (price) {
      const p = el('div', 'ms-tb-price');
      const num = String(price).replace(/[^\d.]/g, '');
      p.appendChild(el('small', '', '￥'));
      p.appendChild(D.createTextNode(num || String(price)));
      pb.appendChild(p);
    }
    if (orig) pb.appendChild(el('span', 'ms-tb-orig', orig));
    pb.appendChild(el('span', 'ms-tb-sales', sales || ('已售 ' + (stats['销量'] || (1.2 + (hashStr(title) % 30) / 10) + '万'))));
    card.appendChild(pb);

    card.appendChild(el('div', 'ms-tb-title', title));

    if (shop) {
      const sr = el('div', 'ms-tb-shop');
      sr.appendChild(buildAvatar(shop, { square: true }));
      const si = el('div');
      si.appendChild(el('div', 'ms-tb-shop-name', shop));
      si.appendChild(el('div', 'ms-tb-shop-sub', '店铺评分 4.9 · 粉丝 12.6万'));
      sr.appendChild(si);
      sr.appendChild(el('span', 'ms-tb-go', '进店'));
      card.appendChild(sr);
    }

    if (specs.length) {
      const sp = el('div', 'ms-tb-specs');
      specs.forEach(function (s) { sp.appendChild(el('span', 'ms-tb-spec', s)); });
      card.appendChild(sp);
    }

    if (desc) {
      const db = el('div', 'ms-tb-desc');
      appendRichInline(db, desc);
      card.appendChild(db);
    }

    if (reviews.length) {
      const sec = el('div', 'ms-tb-sec');
      sec.appendChild(el('span', '', '宝贝评价'));
      sec.appendChild(el('em', '', (stats['评论'] || (reviews.length * 37 + 86)) + ' 条 · 好评率 98%'));
      card.appendChild(sec);

      reviews.forEach(function (rv) {
        const box = el('div', 'ms-tb-review');
        const h = el('div', 'ms-tb-rv-hdr');
        h.appendChild(buildAvatar(rv.speaker));
        const nm = el('div');
        const nameEl = el('div', 'ms-tb-rv-name', rv.speaker);
        const bad = rv.badge || '已购';
        nameEl.appendChild(el('span', 'ms-badge ms-badge-lv', bad));
        nm.appendChild(nameEl);
        h.appendChild(nm);
        const stars = /差|一般|退货|色差/.test(rv.content) ? 3 : 5;
        h.appendChild(el('span', 'ms-tb-rv-stars', starText(stars * 2)));
        box.appendChild(h);

        const txt = el('div', 'ms-tb-rv-txt');
        const lk = splitTrailingLike(rv.content);
        appendRichInline(txt, lk.text);
        box.appendChild(txt);

        if (rv.images && rv.images.length) box.appendChild(buildImageGrid(rv.images, 'taobao'));

        if (rv.follow) {
          const fb = el('div', 'ms-tb-rv-sub');
          const b = el('b', '', '追评：');
          fb.appendChild(b);
          appendRichInline(fb, rv.follow);
          box.appendChild(fb);
        }

        (rv.replies || []).forEach(function (rp) {
          const sb = el('div', 'ms-tb-rv-sub');
          const b = el('b', '', (rp.speaker || '卖家') + '：');
          sb.appendChild(b);
          appendRichInline(sb, splitTextAndMedia(rp.content).text || rp.content);
          box.appendChild(sb);
        });

        card.appendChild(box);
      });
    }

    if (qa.length) {
      const sec = el('div', 'ms-tb-sec');
      sec.appendChild(el('span', '', '问大家'));
      sec.appendChild(el('em', '', qa.length + ' 个问题'));
      card.appendChild(sec);
      qa.forEach(function (item) {
        const box = el('div', 'ms-tb-qa');
        const q = el('div', 'ms-tb-q');
        q.appendChild(el('b', '', '问'));
        q.appendChild(D.createTextNode(item.q));
        box.appendChild(q);
        if (item.answers.length) {
          item.answers.forEach(function (a) { box.appendChild(el('div', 'ms-tb-a', a)); });
        } else {
          box.appendChild(el('div', 'ms-tb-a', '还没有人回答'));
        }
        card.appendChild(box);
      });
    }

    return card;
  }

  function renderAppBlock(rawTag, rawBody, cfg, forcedDark) {
    const key = String(rawTag || '').trim().toLowerCase();
    const app = APP_ALIASES[key];
    if (!app) return null;

    const c = cfg || readCfg();
    const un = userName();
    /* 解析阶段就会把真名解析成网名，所以平台上下文必须提前生效 */
    const prevPlatform = activePlatform;
    activePlatform = app;
    let node = null;
    let parsed = null;
    try {
      parsed = parseBodyLines(rawBody, c, un);
    if (app === 'qq' || app === 'wechat' || app === 'line' || app === 'sms') {
      node = renderChatCard(app, parsed);
    } else if (app === 'tieba') {
      node = renderTiebaCard(parsed);
    } else if (app === 'forum') {
      node = renderForumCard(rawTag, parsed);
    } else if (app === 'moments') {
      node = renderMomentsCard(parsed);
    } else if (app === 'weibo') {
      node = renderWeiboCard(parsed);
    } else if (app === 'hotsearch') {
      node = renderHotSearchCard(parsed);
    } else if (app === 'x') {
      node = renderXCard(parsed);
    } else if (app === 'zhihu') {
      node = renderZhihuCard(parsed);
    } else if (app === 'xhs') {
      node = renderXhsCard(parsed);
    } else if (app === 'douyin') {
      node = renderDouyinCard(parsed);
    } else if (app === 'bilibili') {
      node = renderBilibiliCard(parsed);
    } else if (app === 'youtube') {
      node = renderYouTubeCard(parsed);
    } else if (app === 'pornhub') {
      node = renderPornhubCard(parsed);
    } else if (app === 'pixiv') {
      node = renderPixivCard(parsed);
    } else if (app === 'fanbox' || app === 'fantia' || app === 'onlyfans') {
      node = renderCreatorSubCard(app, parsed);
    } else if (app === 'douban') {
      node = renderDoubanCard(parsed);
    } else if (app === 'douban_media') {
      node = renderDoubanMediaCard(rawTag, parsed);
    } else if (app === 'taobao') {
      node = renderTaobaoCard(parsed);
    } else if (app === 'xianyu') {
      node = renderXianyuCard(parsed);
    } else if (app === 'order') {
      node = renderOrderCard(parsed);
    } else if (app === 'news' || app === 'police') {
      node = renderPoliceOrNewsCard(app, rawTag, parsed);
    } else if (app === 'music') {
      node = renderMusicCard(parsed);
    } else if (app === 'live') {
      node = renderLiveCard(parsed);
    } else if (app === 'email') {
      node = renderEmailCard(parsed);
    }
    } finally {
      activePlatform = prevPlatform;
    }

    if (node) {
      node.setAttribute('data-gh-keep', '1');
      node.setAttribute('data-ms-app', app);
      const isDark = typeof forcedDark === 'boolean' ? forcedDark : effectiveDark(c);
      if (app !== 'pornhub') node.classList.toggle('ms-dark', isDark);
    }
    return node;
  }

  /* ============================================================
     9. 原文提取与酒馆 DOM 三通道无损替换
     ============================================================ */
  function stripFencedCode(src) {
    return String(src || '').replace(/(?:^|\n)[ \t]*(?:```|~~~)[^\n]*\n[\s\S]*?\n[ \t]*(?:```|~~~)(?=\s*(?:\n|$))/g, function (m) {
      return m.replace(/[^\n]/g, ' ');
    });
  }

  function extractRawBlocks(text) {
    const raw = String(text || '');
    if (!raw || raw.indexOf('<') < 0) return [];
    const src = raw.indexOf('```') >= 0 || raw.indexOf('~~~') >= 0 ? stripFencedCode(raw) : raw;
    RAW_BLOCK_RE.lastIndex = 0;
    const list = [];
    let m;
    while ((m = RAW_BLOCK_RE.exec(src))) {
      list.push({
        tag: m[1],
        body: m[2],
        full: m[0],
        index: m.index
      });
    }
    return list;
  }

  function normCmp(s) {
    return String(s || '')
      .replace(/^[+\-*•>\s]+/gm, '')
      .replace(/^\d+[\.、．]\s*/gm, '')
      .replace(/\*\*|~~|\*|`/g, '')
      .replace(/[\s\u200b\u3000]+/g, '')
      .toLowerCase();
  }

  /* 匹配用键：抹掉 Markdown 造成的差异（#标签# 被渲染成标题后丢掉行首 #、
     粗体包裹的花括号数据、方括号标题、列表符号），再逐行比对。 */
  function matchKey(s) {
    return String(s || '')
      .replace(/^[+\-*•>\s]+/, '')
      .replace(/^\d+[\.、．]\s*/, '')
      .replace(/[\s\u200b\u3000]+/g, '')
      .replace(/[#*`~{}()（）\[\]【】「」『』]/g, '')
      .toLowerCase();
  }

  function bodySignatureLines(body) {
    return String(body || '')
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map(function (l) { return l.trim(); })
      .filter(function (l) { return l && !/^(?:---+|===+)$/.test(l); })
      .map(normCmp)
      .filter(Boolean);
  }

  const PROTECTED_NODE_SEL = '.ms-card, .TH-render, .sexcombat-mount, [data-gh-keep], iframe, pre, code, img, picture, video, audio, svg, canvas, script, style';
  const SAFE_EMPTY_TAG_RE = /^(P|DIV|SPAN|H1|H2|H3|H4|H5|H6|BLOCKQUOTE|LI)$/;
  const cardOrigMap = new WeakMap();

  function isProtectedNode(node) {
    if (!node || node.nodeType !== 1) return false;
    const t = node.tagName;
    if (t === 'IFRAME' || t === 'PRE' || t === 'CODE' || t === 'IMG' || t === 'PICTURE' || t === 'VIDEO' || t === 'AUDIO' || t === 'SVG' || t === 'CANVAS' || t === 'SCRIPT' || t === 'STYLE' || t === 'HR') return true;
    if (node.classList) {
      for (let i = 0; i < node.classList.length; i++) {
        const c = node.classList[i];
        if (c === 'ms-card' || c === 'TH-render' || c === 'sexcombat-mount' || c.indexOf('TH-') === 0) return true;
      }
    }
    if (node.hasAttribute && node.hasAttribute('data-gh-keep')) return true;
    return !!(node.querySelector && node.querySelector(PROTECTED_NODE_SEL));
  }

  function snapshotNodesHtml(nodes) {
    const wrap = D.createElement('div');
    nodes.forEach(function (n) {
      if (n) wrap.appendChild(n.cloneNode(true));
    });
    return wrap.innerHTML;
  }

  function restoreCardsInBox(box) {
    if (!box || !box.isConnected) return false;
    const cards = Array.prototype.slice.call(box.querySelectorAll('.ms-card'));
    if (!cards.length) return false;
    cards.forEach(function (card) {
      try {
        const origHtml = cardOrigMap.get(card);
        if (typeof origHtml === 'string' && card.parentNode) {
          const tmp = D.createElement('div');
          tmp.innerHTML = origHtml;
          while (tmp.firstChild) card.parentNode.insertBefore(tmp.firstChild, card);
          card.remove();
          return;
        }
        card.remove();
      } catch (e) {}
    });
    return true;
  }

  function explodeParagraphs(container) {
    Array.prototype.slice.call(container.children).forEach(function (child) {
      if (child.classList && (child.classList.contains('ms-card') || child.classList.contains('gh-prose'))) return;
      if (isProtectedNode(child)) return;
      const tag = child.tagName;
      const plain = (tag === 'DIV' || tag === 'SPAN') && !child.className;
      if (tag !== 'P' && !plain) return;
      const hasBr = !!child.querySelector('br');
      const hasNl = (child.textContent || '').indexOf('\n') >= 0;
      if (!hasBr && !hasNl) return;

      const lines = [];
      let cur = D.createDocumentFragment();
      const flush = function () {
        if (cur.childNodes.length) lines.push(cur);
        cur = D.createDocumentFragment();
      };
      Array.prototype.forEach.call(child.childNodes, function (n) {
        if (n.nodeType === 3) {
          const parts = String(n.nodeValue || '').split('\n');
          for (let i = 0; i < parts.length; i++) {
            if (i > 0) flush();
            if (parts[i]) cur.appendChild(D.createTextNode(parts[i]));
          }
        } else if (n.nodeType === 1 && n.tagName === 'BR') {
          flush();
        } else {
          cur.appendChild(n.cloneNode(true));
        }
      });
      flush();
      if (lines.length <= 1) return;

      lines.forEach(function (frag) {
        const p = D.createElement(tag === 'P' ? 'p' : 'div');
        if (tag === 'P' && child.className) p.className = child.className;
        p.appendChild(frag);
        container.insertBefore(p, child);
      });
      child.remove();
    });
  }

  /* 宽松匹配：把各子节点文本拼成一条长串，再找整块原文；
     能容忍 DOM 把多行并成一段、或把一行拆成多段。 */
  /* 卡生成后清掉残留的 <标签> / </标签> 纯文本行 */
  function sweepTagResidue(scope, tag) {
    const re = new RegExp('^\\s*<\\/?' + escapeRe(tag) + '\\s*>\\s*$', 'i');
    Array.prototype.slice.call(scope.children).forEach(function (n) {
      if (isProtectedNode(n)) return;
      if (n.children && n.children.length) return;
      if (re.test(String(n.textContent || ''))) {
        try { n.remove(); } catch (e) {}
      }
    });
  }

  function matchBlockByText(kids, sigs) {
    if (!sigs.length) return null;
    const target = sigs.join('');
    if (target.length < 8) return null;
    let acc = '';
    const spans = [];
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i];
      if (isProtectedNode(k)) {
        acc += '\u0002';
        spans.push([-1, -1]);
        continue;
      }
      const t = matchKey(k.textContent || '');
      spans.push([acc.length, acc.length + t.length]);
      acc += t;
    }
    const at = acc.indexOf(target);
    if (at < 0) return null;
    const end = at + target.length;
    let first = -1;
    let last = -1;
    for (let i = 0; i < spans.length; i++) {
      const sp = spans[i];
      if (sp[0] < 0) continue;
      if (first < 0 && sp[1] > at) first = i;
      if (sp[0] < end && sp[1] > sp[0]) last = i;
    }
    if (first < 0 || last < first) return null;
    return { start: first, end: last };
  }

  /* 按字符偏移定位：把整段文字拼成一条流，命中 <标签>…</标签> 后
     用 Range 删除这段字符并插入卡片。不依赖 DOM 分成几个节点、
     也不受 Markdown 把某些行变成标题/粗体的影响。 */
  function textRangeNodes(box) {
    const list = [];
    let full = '';
    let walker = null;
    try { walker = D.createTreeWalker(box, 4, null); } catch (e) { return { list: list, full: full }; }
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n || !n.nodeValue) continue;
      if (n.parentNode && n.parentNode.closest && n.parentNode.closest('.ms-card, .TH-render, .sexcombat-mount, pre, code, script, style, iframe')) continue;
      list.push({ node: n, start: full.length, end: full.length + n.nodeValue.length });
      full += n.nodeValue;
    }
    return { list: list, full: full };
  }

  function locateOffset(list, off, preferEnd) {
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (off > it.start && off < it.end) return { node: it.node, offset: off - it.start };
      if (off === it.start) return { node: it.node, offset: 0 };
      if (off === it.end && (preferEnd || i === list.length - 1)) {
        if (i + 1 < list.length && !preferEnd) return { node: list[i + 1].node, offset: 0 };
        return { node: it.node, offset: it.end - it.start };
      }
    }
    return null;
  }

  function replaceByTextRange(box, tag, body, cfg, forcedDark) {
    const info = textRangeNodes(box);
    if (!info.list.length) return false;
    const tagRe = new RegExp('<' + escapeRe(tag) + '(?:\\s+[^>\\n]*)?>([\\s\\S]*?)<\\/' + escapeRe(tag) + '>', 'gi');
    const targetSig = matchKey(String(body || '').slice(0, 60));
    let chosen = null;
    let m;
    while ((m = tagRe.exec(info.full))) {
      if (!chosen) chosen = { from: m.index, to: m.index + m[0].length };
      if (targetSig && matchKey(m[1]).indexOf(targetSig.slice(0, 18)) >= 0) {
        chosen = { from: m.index, to: m.index + m[0].length };
        break;
      }
    }
    if (!chosen) return false;

    const s1 = locateOffset(info.list, chosen.from, false);
    const s2 = locateOffset(info.list, chosen.to, true);
    const card = renderAppBlock(tag, body, cfg, forcedDark);
    if (!s1 || !s2 || !card) return false;

    const range = D.createRange();
    try {
      range.setStart(s1.node, s1.offset);
      range.setEnd(s2.node, s2.offset);
      const removedFrag = range.extractContents();
      const tmpWrap = D.createElement('div');
      tmpWrap.appendChild(removedFrag);
      cardOrigMap.set(card, tmpWrap.innerHTML);
      range.insertNode(card);
    } catch (e) {
      return false;
    }

    /* 把卡片提到 .mes_text 的直接子层，同时按插入点拆开包裹段落，确保不倒置前后旁白顺序 */
    if (card.parentNode !== box) {
      let top = card;
      while (top.parentNode && top.parentNode !== box) top = top.parentNode;
      if (top.parentNode === box) {
        try {
          const tailRange = D.createRange();
          tailRange.setStartAfter(card);
          tailRange.setEndAfter(top.lastChild || card);
          const tailFrag = tailRange.extractContents();
          const hasBefore = String(top.textContent || '').trim().length > 0;
          const hasAfter = String(tailFrag.textContent || '').trim().length > 0;
          if (top.classList && top.classList.contains('gh-prose')) {
            top.setAttribute('data-gh-split', '1');
          }
          if (hasBefore) {
            box.insertBefore(card, top.nextSibling);
            if (hasAfter) {
              const afterBox = D.createElement(top.tagName === 'P' ? 'p' : 'div');
              if (top.className) afterBox.className = top.className;
              if (afterBox.classList && afterBox.classList.contains('gh-prose')) {
                afterBox.setAttribute('data-gh-split', '1');
              }
              afterBox.appendChild(tailFrag);
              box.insertBefore(afterBox, card.nextSibling);
            }
          } else {
            box.insertBefore(card, top);
            if (hasAfter) {
              top.appendChild(tailFrag);
            } else if (top.classList && top.classList.contains('gh-prose') && !isProtectedNode(top)) {
              try { top.remove(); } catch (e) {}
            }
          }
        } catch (e) {
          try { box.insertBefore(card, top); } catch (e2) {}
        }
      }
    }

    /* 清掉被挖空后剩下的纯文本空段落 / 空标题，绝不误删媒体、iframe、TH-render 或挂载点 */
    Array.prototype.slice.call(box.children).forEach(function (node) {
      if (node === card) return;
      if (!SAFE_EMPTY_TAG_RE.test(node.tagName || '')) return;
      if (node.classList && node.classList.contains('ms-card')) return;
      if (isProtectedNode(node)) return;
      if (node.children.length && !(node.classList && node.classList.contains('gh-prose') && !String(node.textContent || '').trim())) return;
      if (!String(node.textContent || '').trim()) {
        try { node.remove(); } catch (e) {}
      }
    });

    return true;
  }

  function replaceBlocksInContainer(box, rawText, cfg, forcedDark) {
    const rawBlocks = extractRawBlocks(rawText || box.textContent || '');
    if (!rawBlocks.length) return false;

    const scopes = [box].concat(Array.prototype.slice.call(box.querySelectorAll('.gh-prose')));
    scopes.forEach(explodeParagraphs);

    let changed = false;

    rawBlocks.forEach(function (blk) {
      const tagLower = blk.tag.toLowerCase();

      /* 通道 0：文字流里能看见完整标签时，按字符位置整段替换（最稳） */
      try {
        if (replaceByTextRange(box, blk.tag, blk.body, cfg, forcedDark)) {
          changed = true;
          return;
        }
      } catch (e) {}

      /* 通道 1：自定义 HTML 标签直接保留在 DOM 中 */
      try {
        const customEl = box.querySelector(tagLower);
        if (customEl && !customEl.closest('.ms-card, .TH-render, pre, code, iframe')) {
          const widget = renderAppBlock(blk.tag, blk.body, cfg, forcedDark);
          if (widget) {
            cardOrigMap.set(widget, snapshotNodesHtml([customEl]));
            customEl.parentNode.insertBefore(widget, customEl);
            customEl.remove();
            changed = true;
            return;
          }
        }
      } catch (e) {}

      for (let s = 0; s < scopes.length; s++) {
        const scope = scopes[s];
        if (!scope.isConnected && scope !== box) continue;
        const kids = Array.prototype.slice.call(scope.children);

        /* 通道 2：字面量 <标签> ... </标签> 跨节点匹配 */
        const openRe = new RegExp('^\\s*<' + escapeRe(blk.tag) + '(?:\\s+[^>\\n]*)?>\\s*$', 'i');
        const openStartRe = new RegExp('^\\s*<' + escapeRe(blk.tag) + '(?:\\s+[^>\\n]*)?>\\s*', 'i');
        const closeRe = new RegExp('\\s*<\\/' + escapeRe(blk.tag) + '>\\s*$', 'i');

        let startIdx = -1;
        let endIdx = -1;
        for (let i = 0; i < kids.length; i++) {
          if (isProtectedNode(kids[i])) {
            if (startIdx >= 0) { startIdx = -1; }
            continue;
          }
          const t = kids[i].textContent || '';
          if (startIdx < 0 && (openRe.test(t) || openStartRe.test(t))) {
            startIdx = i;
          }
          if (startIdx >= 0 && closeRe.test(t)) {
            endIdx = i;
            break;
          }
        }

        if (startIdx >= 0 && endIdx >= startIdx) {
          const widget = renderAppBlock(blk.tag, blk.body, cfg, forcedDark);
          if (widget) {
            cardOrigMap.set(widget, snapshotNodesHtml(kids.slice(startIdx, endIdx + 1)));
            scope.insertBefore(widget, kids[startIdx]);
            for (let k = startIdx; k <= endIdx; k++) {
              try { kids[k].remove(); } catch (e) {}
            }
            changed = true;
            break;
          }
        }

        /* 通道 3：标签被剥掉时，按原文行指纹序列锚定 */
        const sigs = bodySignatureLines(blk.body).map(matchKey);
        if (!sigs.length) continue;

        let matchStart = -1;
        let matchEnd = -1;
        for (let i = 0; i < kids.length; i++) {
          if (isProtectedNode(kids[i])) continue;
          let si = 0;
          let j = i;
          while (j < kids.length && si < sigs.length) {
            const node = kids[j];
            if (isProtectedNode(node)) break;
            if (node.tagName === 'HR') { j++; continue; }
            const nt = matchKey(node.textContent || '');
            if (!nt) { j++; continue; }
            if (nt === sigs[si]) {
              si++;
              j++;
            } else if (nt.indexOf(sigs[si]) >= 0) {
              while (si < sigs.length && nt.indexOf(sigs[si]) >= 0) si++;
              j++;
            } else {
              break;
            }
          }
          if (si === sigs.length) {
            matchStart = i;
            matchEnd = j - 1;
            break;
          }
        }

        if (matchStart >= 0 && matchEnd >= matchStart) {
          const widget = renderAppBlock(blk.tag, blk.body, cfg, forcedDark);
          if (widget) {
            cardOrigMap.set(widget, snapshotNodesHtml(kids.slice(matchStart, matchEnd + 1)));
            scope.insertBefore(widget, kids[matchStart]);
            for (let k = matchStart; k <= matchEnd; k++) {
              try { kids[k].remove(); } catch (e) {}
            }
            changed = true;
            break;
          }
        }

        /* 通道 4：行被合并 / 拆开时，按整块文本定位 */
        const loose = matchBlockByText(kids, sigs);
        if (loose) {
          const widget = renderAppBlock(blk.tag, blk.body, cfg, forcedDark);
          if (widget) {
            cardOrigMap.set(widget, snapshotNodesHtml(kids.slice(loose.start, loose.end + 1)));
            scope.insertBefore(widget, kids[loose.start]);
            for (let k = loose.start; k <= loose.end; k++) {
              try { kids[k].remove(); } catch (e) {}
            }
            changed = true;
            break;
          }
        }
      }
    });

    if (changed) {
      const tags = {};
      rawBlocks.forEach(function (b) { tags[b.tag] = 1; });
      Object.keys(tags).forEach(function (t) {
        scopes.forEach(function (sc) { try { sweepTagResidue(sc, t); } catch (e) {} });
      });
    }

    return changed;
  }

  /* ============================================================
     10. 消息扫描、缓存还原与事件监听
     ============================================================ */
  const cache = new Map();
  const tryCount = new Map();
  const retryTimers = new Set();
  const eventDisposers = [];
  const dirtyMes = new Set();
  const NEIGHBOR_OFFSETS = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8, -8];

  let onState = true;
  let scanning = false;
  let fullScanPending = true;
  let scanTimer = 0;
  let streamRetry = 0;
  let remute = 0;
  let attachTimer = 0;
  let obs = null;
  let themeObs = null;
  let storageHandler = null;
  let pagehideHandler = null;
  let destroyed = false;

  function clearRetryTimers() {
    retryTimers.forEach(function (t) { clrT(t); });
    retryTimers.clear();
  }

  function streaming() {
    try {
      const stop = D.getElementById('mes_stop');
      if (stop && stop.offsetParent !== null && !stop.hidden && !stop.classList.contains('displayNone')) return true;
    } catch (e) {}
    try {
      const c = stCtx();
      if (c && c.isGenerating) return true;
    } catch (e) {}
    return false;
  }

  function applyThemeToCards(forcedDark) {
    const dark = typeof forcedDark === 'boolean' ? forcedDark : effectiveDark(readCfg());
    Array.prototype.forEach.call(D.querySelectorAll('#chat .ms-card, .ms-card'), function (c) {
      if (c.getAttribute('data-ms-app') === 'pornhub') return;
      c.classList.toggle('ms-dark', dark);
    });
  }

  function restoreAll() {
    clearRetryTimers();
    tryCount.clear();
    dirtyMes.clear();
    cache.forEach(function (rec) {
      try {
        if (!rec.box || !rec.box.isConnected) return;
        /* 优先按卡片粒度原位还原，避免用 innerHTML 覆写整楼导致同楼 iframe（如插图/状态栏）丢失 */
        if (rec.box.querySelector('iframe, .TH-render, .sexcombat-mount, .gh-prose')) {
          restoreCardsInBox(rec.box);
        } else if (!restoreCardsInBox(rec.box) && rec.html) {
          rec.box.innerHTML = rec.html;
        }
      } catch (e) {}
    });
    Array.prototype.forEach.call(D.querySelectorAll('#chat .mes .mes_text'), function (box) {
      if (box.querySelector('.ms-card')) restoreCardsInBox(box);
    });
    cache.clear();
    Array.prototype.forEach.call(D.querySelectorAll('#chat .mes'), function (m) {
      m.removeAttribute('data-ms-sig');
    });
  }

  /* 楼层号与 chat 数组下标可能错位（删楼、隐藏楼层、swipe）。
     先按内容重合度找真正对得上的那条原文，避免整楼不渲染。 */
  function domScore(normDom, text) {
    const blocks = extractRawBlocks(text);
    if (!blocks.length) return 0;
    const sigs = bodySignatureLines(blocks[0].body).map(matchKey);
    if (!sigs.length) return 0;
    const probe = sigs.slice(0, 8);
    let hit = 0;
    probe.forEach(function (x) { if (x && normDom.indexOf(x) >= 0) hit++; });
    return hit / probe.length;
  }

  /* textContent 会把整楼压成一条没有换行的长串；按叶子节点重建换行。 */
  function domTextLines(box) {
    if (!box) return '';
    const parts = [];
    Array.prototype.forEach.call(box.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6, div, span'), function (n) {
      if (n.children && n.children.length) return;
      const t = String(n.textContent || '').replace(/\u00a0/g, ' ').trim();
      if (t) parts.push(t);
    });
    if (!parts.length) return String(box.textContent || '');
    return parts.join('\n');
  }

  function resolveRawText(id, box) {
    const domText = box ? String(box.textContent || '') : '';
    const direct = rawMes(id) || '';
    if (!extractRawBlocks(direct).length) {
      const rebuilt0 = domTextLines(box);
      if (extractRawBlocks(rebuilt0).length) return rebuilt0;
      const nDom = matchKey(domText);
      /* 标签被卫生化剥掉且楼层号还错位：这一条原文跟 DOM 对不上，去邻近条目里找 */
      if (nDom && nDom !== matchKey(direct)) {
        let hit = '';
        let hitScore = 0;
        for (let i = 0; i < NEIGHBOR_OFFSETS.length; i++) {
          const cand = rawMes(id + NEIGHBOR_OFFSETS[i]);
          if (!cand) continue;
          const cbs = extractRawBlocks(cand);
          if (!cbs.length) continue;
          const sigs = bodySignatureLines(cbs[0].body).slice(0, 3).map(matchKey);
          if (!sigs.some(function (x) { return x && nDom.indexOf(x) >= 0; })) continue;
          const sc = domScore(nDom, cand);
          if (sc > hitScore) { hitScore = sc; hit = cand; }
          if (hitScore >= 0.85) break;
        }
        if (hit && hitScore >= 0.45) return hit;
      }
      return direct;
    }

    const normDom = matchKey(domText);
    const base = domScore(normDom, direct);
    if (base >= 0.45) return direct;

    let best = direct;
    let bestScore = base;
    for (let i = 0; i < NEIGHBOR_OFFSETS.length; i++) {
      const cand = rawMes(id + NEIGHBOR_OFFSETS[i]);
      if (!cand || !extractRawBlocks(cand).length) continue;
      const sc = domScore(normDom, cand);
      if (sc > bestScore) { bestScore = sc; best = cand; }
      if (bestScore >= 0.85) break;
    }
    if (bestScore >= 0.45) return best;

    const rebuilt = domTextLines(box);
    if (extractRawBlocks(rebuilt).length) return rebuilt;
    return best;
  }

  function processMessage(mesEl, id, lastId, cfg, dark) {
    if (!mesEl || !mesEl.isConnected) return;
    if (mesEl.querySelector('textarea.edit_textarea, .edit_textarea')) return;

    const box = mesEl.querySelector('.mes_text');
    if (!box) return;

    if (streaming() && id === lastId) {
      clrT(streamRetry);
      streamRetry = setT(function () {
        if (destroyed) return;
        fullScanPending = true;
        scan();
      }, 650);
      return;
    }

    const direct = rawMes(id) || '';
    const stamp = mesEl.getAttribute('data-ms-sig');
    if (stamp && direct) {
      const dSig = sigOf(direct);
      if (stamp === dSig && box.querySelector('.ms-card')) return;
      if (stamp === ('none:' + dSig) && direct.indexOf('<') < 0 && !box.querySelector('.ms-card')) return;
    }

    const raw = resolveRawText(id, box) || box.textContent || '';
    const blocks = extractRawBlocks(raw);
    const hasCandidate = blocks.length > 0 || extractRawBlocks(box.textContent || '').length > 0;
    const cardCount = box.querySelectorAll('.ms-card').length;
    const hasRendered = cardCount > 0;

    if (!hasCandidate && !hasRendered) {
      if (direct) mesEl.setAttribute('data-ms-sig', 'none:' + sigOf(direct));
      return;
    }

    const sig = sigOf(raw);
    const rec = cache.get(id);
    const short = blocks.length > cardCount;
    const tryKey = id + ':' + sig;

    if (stamp === sig && hasRendered && !short) return;

    const attempts = tryCount.get(tryKey) || 0;
    if (short && attempts >= 3) return;

    if (hasRendered) {
      try {
        /* 重试或内容更新前优先按卡片粒度原位还原，绝不销毁同楼 iframe / TH-render / gh-prose */
        if (box.querySelector('iframe, .TH-render, .sexcombat-mount, .gh-prose')) {
          restoreCardsInBox(box);
        } else if (!restoreCardsInBox(box) && rec && rec.html) {
          box.innerHTML = rec.html;
        }
      } catch (e) {}
    }

    if (!hasCandidate) {
      mesEl.removeAttribute('data-ms-sig');
      cache.delete(id);
      return;
    }

    const cleanBefore = (!cache.has(id) && box.querySelectorAll('.ms-card').length === 0) ? box.innerHTML : (rec ? rec.html : '');
    const didRender = replaceBlocksInContainer(box, raw, cfg, dark);
    const nowCards = box.querySelectorAll('.ms-card').length;
    if (didRender || nowCards > 0) {
      if (cleanBefore && (!cache.has(id) || cache.get(id).sig !== sig)) {
        cache.set(id, { sig: sig, html: cleanBefore, box: box });
        if (cache.size > 120) {
          const first = cache.keys().next();
          if (!first.done) cache.delete(first.value);
        }
      }
      mesEl.setAttribute('data-ms-sig', sig);

      if (blocks.length > nowCards) {
        tryCount.set(tryKey, attempts + 1);
        if (tryCount.size > 240) {
          const firstTry = tryCount.keys().next();
          if (!firstTry.done) tryCount.delete(firstTry.value);
        }
        try {
          const left = blocks.filter(function (b) { return b.tag; }).map(function (b) { return '<' + b.tag + '>'; });
          console.warn('[现代媒介渲染] 第 ' + id + ' 楼有区块未渲染：' + left.join(' '), raw.slice(0, 100));
        } catch (e) {}
      } else {
        tryCount.delete(tryKey);
      }

      /* 与其它脚本抢 DOM 时，卡片可能被对方回滚；900ms 后受控自检一次 */
      if ((tryCount.get(tryKey) || 0) < 3) {
        const rt = setT(function () {
          retryTimers.delete(rt);
          if (destroyed) return;
          try {
            if (!box.isConnected) return;
            if (box.querySelectorAll('.ms-card').length >= blocks.length) return;
            if ((tryCount.get(tryKey) || 0) >= 3) return;
            if (!extractRawBlocks(raw).length) return;
            mesEl.removeAttribute('data-ms-sig');
            dirtyMes.add(mesEl);
            schedule(80, false);
          } catch (e) {}
        }, 900);
        retryTimers.add(rt);
      }
    } else if (blocks.length > 0) {
      tryCount.set(tryKey, attempts + 1);
    }
  }

  function scan() {
    if (destroyed || scanning) return;
    const cfg = readCfg();
    if (!cfg.on) {
      if (onState) { restoreAll(); onState = false; }
      return;
    }
    if (!onState) { cache.clear(); onState = true; fullScanPending = true; }

    scanning = true;
    try { if (obs) obs.disconnect(); } catch (e) {}
    try {
      const dark = effectiveDark(cfg);
      const allList = D.querySelectorAll('#chat .mes');
      const lastEl = allList.length ? allList[allList.length - 1] : null;
      const lastAttr = lastEl ? lastEl.getAttribute('mesid') : null;
      const lastId = lastAttr !== null ? Number(lastAttr) : (allList.length ? allList.length - 1 : -1);

      const useDirty = !fullScanPending && dirtyMes.size > 0;
      const targets = useDirty
        ? Array.from(dirtyMes).filter(function (m) { return m && m.isConnected; })
        : Array.prototype.slice.call(allList);
      dirtyMes.clear();
      fullScanPending = false;

      targets.forEach(function (m, idx) {
        const a = m.getAttribute('mesid');
        const id = a !== null ? Number(a) : idx;
        try { processMessage(m, id, lastId, cfg, dark); } catch (e) {
          console.warn('[现代媒介渲染] 单楼解析异常', id, e);
        }
      });
      if (!useDirty) applyThemeToCards(dark);
    } finally {
      scanning = false;
      clrT(remute);
      remute = setT(function () {
        if (destroyed) return;
        try {
          const chatNode = D.getElementById('chat');
          if (obs && chatNode) obs.observe(chatNode, { childList: true, subtree: true, characterData: true });
        } catch (e) {}
      }, 240);
    }
  }

  function schedule(ms, full) {
    if (destroyed) return;
    if (full !== false) fullScanPending = true;
    clrT(scanTimer);
    scanTimer = setT(scan, ms == null ? 150 : ms);
  }

  function notifyToast(msg) {
    try {
      if (W.toastr && typeof W.toastr.info === 'function') {
        W.toastr.info(msg, '现代媒介渲染');
        return;
      }
    } catch (e) {}
    console.log('[现代媒介渲染] ' + msg);
  }

  function bindTavernEvents() {
    const evOn = api('eventOn');
    if (!evOn) return;
    const hook = function (name, fn) {
      try {
        const ret = evOn(name, fn);
        if (ret && typeof ret.stop === 'function') {
          eventDisposers.push(function () { ret.stop(); });
        } else if (typeof ret === 'function') {
          eventDisposers.push(ret);
        }
      } catch (e) {}
    };

    hook('chat_id_changed', function () {
      clearRetryTimers();
      cache.clear();
      tryCount.clear();
      dirtyMes.clear();
      Array.prototype.forEach.call(D.querySelectorAll('#chat .mes'), function (m) {
        m.removeAttribute('data-ms-sig');
      });
      schedule(280, true);
    });

    ['character_message_rendered', 'user_message_rendered', 'message_rendered', 'message_edited', 'message_swiped'].forEach(function (n) {
      hook(n, function () { schedule(180, true); });
    });
    hook('generation_ended', function () { schedule(120, true); });
    hook('generation_stopped', function () { schedule(240, true); });

    const getBtn = api('getButtonEvent');
    if (getBtn) {
      try {
        hook(getBtn('开关渲染'), function () {
          const next = writeCfg({ on: !readCfg().on });
          notifyToast(next.on ? '已开启现代社交与媒介卡片渲染' : '已关闭渲染并还原纯文本');
          schedule(30, true);
        });
        hook(getBtn('切换主题'), function () {
          const order = ['auto', 'dark', 'light'];
          const cur = readCfg().theme;
          const nextTheme = order[(order.indexOf(cur) + 1) % order.length];
          writeCfg({ theme: nextTheme });
          const label = nextTheme === 'auto' ? '自动跟随酒馆' : (nextTheme === 'dark' ? '深色模式' : '浅色模式');
          applyThemeToCards();
          notifyToast('卡片主题已切换为：' + label);
        });
        hook(getBtn('刷新卡片'), function () {
          restoreAll();
          schedule(30, true);
          notifyToast('已重新扫描并刷新当前对话卡片');
        });
      } catch (e) {}
    }
  }

  function boot() {
    if (destroyed) return;
    ensureStyle();

    if (W.MutationObserver) {
      obs = new W.MutationObserver(function (mutations) {
        if (destroyed || scanning) return;
        let touched = false;
        for (let i = 0; i < mutations.length; i++) {
          const t = mutations[i].target;
          const elNode = t && t.nodeType === 1 ? t : (t && t.parentElement);
          if (!elNode) continue;
          if (elNode.closest && elNode.closest('.ms-card')) continue;
          const mes = elNode.closest ? elNode.closest('.mes') : null;
          if (mes) {
            dirtyMes.add(mes);
            touched = true;
          } else if (mutations[i].addedNodes && mutations[i].addedNodes.length) {
            for (let j = 0; j < mutations[i].addedNodes.length; j++) {
              const an = mutations[i].addedNodes[j];
              if (an && an.nodeType === 1 && an.classList && an.classList.contains('mes')) {
                dirtyMes.add(an);
                touched = true;
              }
            }
          }
        }
        if (!touched) return;
        if (streaming()) {
          clrT(streamRetry);
          streamRetry = setT(function () {
            if (!destroyed) schedule(120, false);
          }, 500);
          return;
        }
        schedule(180, false);
      });
      const attach = function () {
        if (destroyed) return;
        const chatNode = D.getElementById('chat');
        if (!chatNode) {
          attachTimer = setT(attach, 400);
          return;
        }
        try { obs.observe(chatNode, { childList: true, subtree: true, characterData: true }); } catch (e) {}
      };
      if (D.getElementById('chat') || !W.__MS_STANDALONE_DEMO__) attach();

      /* 轻量宿主主题变化监听（仅属性变化，不含 childList，替代 1200ms 轮询） */
      themeObs = new W.MutationObserver(function () {
        if (destroyed) return;
        const c = readCfg();
        if (c.on && c.theme === 'auto') applyThemeToCards();
      });
      try {
        if (D.body) themeObs.observe(D.body, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
        if (D.documentElement) themeObs.observe(D.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
      } catch (e) {}
    }

    storageHandler = function (ev) {
      if (destroyed || (ev && ev.key && ev.key !== LS_KEY)) return;
      const c = readCfg();
      if (!c.on) {
        if (onState) { restoreAll(); onState = false; }
      } else {
        if (!onState) { onState = true; schedule(40, true); }
        else applyThemeToCards();
      }
    };
    try { W.addEventListener('storage', storageHandler); } catch (e) {}

    pagehideHandler = function () { publicApi.destroy(); };
    try { W.addEventListener('pagehide', pagehideHandler); } catch (e) {}

    bindTavernEvents();
    onState = readCfg().on;

    if (D.getElementById('chat') && !W.__MS_STANDALONE_DEMO__) {
      schedule(200, true);
      console.log('[现代媒介渲染] 已加载 v' + VERSION + '（现代应用卡片）');
    }
  }

  const publicApi = {
    version: VERSION,
    renderBlock: renderAppBlock,
    replaceInContainer: replaceBlocksInContainer,
    extractBlocks: extractRawBlocks,
    refresh: function () { schedule(0, true); },
    rebuild: function () { restoreAll(); schedule(0, true); },
    setTheme: function (t) { writeCfg({ theme: t }); applyThemeToCards(); },
    toggle: function (on) {
      const v = typeof on === 'boolean' ? on : !readCfg().on;
      writeCfg({ on: v });
      schedule(0, true);
      return v;
    },
    registerAvatars: function (map) {
      W.__MS_AVATARS__ = Object.assign({}, W.__MS_AVATARS__ || {}, map || {});
    },
    getConfig: readCfg,
    diagnose: function () {
      const out = [];
      Array.prototype.forEach.call(D.querySelectorAll('#chat .mes'), function (m, idx) {
        const a = m.getAttribute('mesid');
        const id = a !== null ? Number(a) : idx;
        const box = m.querySelector('.mes_text');
        if (!box) return;
        const raw = resolveRawText(id, box);
        const blocks = extractRawBlocks(raw);
        if (!blocks.length) return;
        out.push({
          id: id,
          tags: blocks.map(function (b) { return b.tag; }),
          cards: box.querySelectorAll('.ms-card').length,
          sig: m.getAttribute('data-ms-sig') || '',
          head: String(box.textContent || '').replace(/\s+/g, ' ').slice(0, 70)
        });
      });
      return out;
    },
    destroy: function () {
      if (destroyed) return;
      destroyed = true;
      try { if (obs) obs.disconnect(); } catch (e) {}
      try { if (themeObs) themeObs.disconnect(); } catch (e) {}
      try { if (storageHandler) W.removeEventListener('storage', storageHandler); } catch (e) {}
      try { if (pagehideHandler) W.removeEventListener('pagehide', pagehideHandler); } catch (e) {}
      while (eventDisposers.length) {
        try { eventDisposers.pop()(); } catch (e) {}
      }
      clrT(scanTimer);
      clrT(streamRetry);
      clrT(remute);
      clrT(attachTimer);
      clearRetryTimers();
      blobUrls.forEach(function (u) {
        try { W.URL.revokeObjectURL(u); } catch (e) {}
      });
      blobUrls.clear();
      avaSeen.clear();
      avaWarmed.clear();
      try {
        closeMediaLightbox();
        if (lbEl) lbEl.remove();
      } catch (e) {}
      lbEl = null;
      restoreAll();
      try {
        const st = D.getElementById(STYLE_ID);
        if (st) st.remove();
      } catch (e) {}
      try { if (W[MOUNT_KEY] === publicApi) delete W[MOUNT_KEY]; } catch (e) {}
      try { if (window[MOUNT_KEY] === publicApi) delete window[MOUNT_KEY]; } catch (e) {}
    }
  };

  ensureStyle();
  try { W[MOUNT_KEY] = publicApi; } catch (e) {}
  try { window[MOUNT_KEY] = publicApi; } catch (e) {}

  if (D.readyState === 'loading') {
    D.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
