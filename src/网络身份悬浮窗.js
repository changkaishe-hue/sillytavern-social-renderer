/**
 * 网络身份悬浮窗 v2.1（真名 / 多网名 / 各自头像）
 * ---------------------------------------------------------------
 * 独立于社交渲染器：只负责维护当前聊天的身份对照与头像，写入两个聊天变量：
 *   ms_net_ids     每行「真名｜网名｜平台1,平台2」；同一真名可重复多行，每行一个网名（小号）
 *   ms_net_avatars JSON：{ "网名": "data:image/webp;base64,..." 或 "https://..." }
 *                  旧版以真名为键的数据会在读取时自动迁移到该真名的首个网名
 *
 * 世界书用 {{getvar::ms_net_ids}} 读取第一项，实现全局世界书 + 聊天级隔离；
 * 渲染器读取两项，按「当前卡片平台」挑对应网名，并取该网名自己的头像。
 * ---------------------------------------------------------------
 */
(function () {
  'use strict';

  const VERSION = '2.1.1';
  const STYLE_ID = 'ms-id-style';
  const MOUNT_KEY = '__MS_IDENTITY_PANEL__';
  const POS_KEY = 'ms_id_launcher_fy_v2';
  const LEGACY_POS_KEY = 'ms_id_launcher_top';
  const VAR_IDS = 'ms_net_ids';
  const VAR_AVATARS = 'ms_net_avatars';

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

  try {
    if (W[MOUNT_KEY] && typeof W[MOUNT_KEY].destroy === 'function') {
      W[MOUNT_KEY].destroy();
    }
  } catch (e) {}

  const CSS = `
#ms-id-launcher, #ms-id-panel {
  --id-accent: #4F6EF7;
  --id-accent-soft: rgba(79, 110, 247, 0.12);
  --id-bg: rgba(255, 255, 255, 0.88);
  --id-bg-solid: #FFFFFF;
  --id-bg-sub: rgba(244, 246, 251, 0.86);
  --id-tab-bg: rgba(255, 255, 255, 0.84);
  --id-ink: #14171F;
  --id-ink-2: #525968;
  --id-ink-3: #8A92A3;
  --id-line: rgba(15, 23, 42, 0.10);
  --id-line-soft: rgba(15, 23, 42, 0.055);
  --id-hi: rgba(255, 255, 255, 0.72);
  --id-shadow: 0 24px 60px -22px rgba(15, 23, 42, 0.30), 0 4px 14px -4px rgba(15, 23, 42, 0.08);
  --id-font: "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Noto Sans SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color-scheme: light;
}
#ms-id-launcher.is-dark, #ms-id-panel.is-dark {
  --id-accent: #7393FF;
  --id-accent-soft: rgba(115, 147, 255, 0.16);
  --id-bg: rgba(22, 24, 31, 0.86);
  --id-bg-solid: #171920;
  --id-bg-sub: rgba(32, 35, 45, 0.86);
  --id-tab-bg: rgba(24, 27, 35, 0.82);
  --id-ink: #EEF0F6;
  --id-ink-2: #A6ADBC;
  --id-ink-3: #717888;
  --id-line: rgba(255, 255, 255, 0.11);
  --id-line-soft: rgba(255, 255, 255, 0.06);
  --id-hi: rgba(255, 255, 255, 0.08);
  --id-shadow: 0 28px 68px -22px rgba(0, 0, 0, 0.76), 0 4px 16px -4px rgba(0, 0, 0, 0.45);
  color-scheme: dark;
}

/* 克制磨砂玻璃贴边耳（原生 <button>） */
#ms-id-launcher {
  position: fixed;
  right: 0;
  top: 42%;
  z-index: 20040;
  width: 38px;
  min-height: 76px;
  padding: 10px 0;
  border: 1px solid var(--id-line);
  border-right: 0;
  border-radius: 14px 0 0 14px;
  background: var(--id-tab-bg);
  backdrop-filter: blur(16px) saturate(1.3);
  -webkit-backdrop-filter: blur(16px) saturate(1.3);
  color: var(--id-ink);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  touch-action: pan-x;
  font-family: var(--id-font);
  box-shadow: -8px 10px 28px -12px rgba(15, 23, 42, 0.28), inset 1px 1px 0 var(--id-hi);
  transition: width 0.18s ease, background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}
#ms-id-launcher:hover {
  width: 44px;
  border-color: var(--id-accent);
}
#ms-id-launcher:active { cursor: grabbing; }
#ms-id-launcher:focus-visible,
#ms-id-panel :is(button, input):focus-visible {
  outline: 2px solid var(--id-accent);
  outline-offset: 2px;
}
#ms-id-launcher .id-svg {
  width: 16px;
  height: 16px;
  color: var(--id-accent);
  flex: 0 0 auto;
}
#ms-id-launcher .id-txt {
  font-size: 10px;
  font-weight: 650;
  letter-spacing: 0.12em;
  color: var(--id-ink-2);
  writing-mode: vertical-rl;
  line-height: 1;
}
#ms-id-launcher .id-badge {
  min-width: 17px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--id-accent-soft);
  color: var(--id-accent);
  font-size: 9.5px;
  font-weight: 750;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-variant-numeric: tabular-nums;
}
#ms-id-launcher .id-badge:empty { display: none; }

/* 主面板：双层磨砂玻璃浮窗 */
#ms-id-panel {
  position: fixed;
  right: 14px;
  top: 50%;
  z-index: 20050;
  width: 392px;
  max-width: calc(100vw - 24px);
  max-height: min(80dvh, 700px);
  display: none;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--id-line);
  border-radius: 18px;
  background: var(--id-bg);
  backdrop-filter: blur(20px) saturate(1.3);
  -webkit-backdrop-filter: blur(20px) saturate(1.3);
  color: var(--id-ink);
  font-family: var(--id-font);
  box-shadow: var(--id-shadow), inset 0 1px 0 var(--id-hi);
  opacity: 0;
  transform: translateY(-50%) scale(0.97);
  transition: opacity 0.18s ease, transform 0.18s ease;
  isolation: isolate;
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  #ms-id-launcher, #ms-id-panel { background: var(--id-bg-solid); }
}
#ms-id-panel.is-open {
  display: flex;
  opacity: 1;
  transform: translateY(-50%) scale(1);
}
#ms-id-panel *, #ms-id-panel *::before, #ms-id-panel *::after { box-sizing: border-box; }

.msid-hdr {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 15px 12px;
  border-bottom: 1px solid var(--id-line-soft);
  background: linear-gradient(180deg, var(--id-accent-soft), transparent);
}
.msid-title-row {
  display: flex;
  align-items: center;
  gap: 7px;
}
.msid-title { font-size: 15px; font-weight: 750; line-height: 1.3; }
.msid-count {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--id-accent-soft);
  color: var(--id-accent);
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.msid-sub { margin-top: 2px; font-size: 11px; line-height: 1.45; color: var(--id-ink-3); }
.msid-x {
  margin-left: auto;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--id-line);
  border-radius: 9px;
  background: transparent;
  color: var(--id-ink-2);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s ease, color 0.15s ease;
}
.msid-x:hover { background: var(--id-bg-sub); color: var(--id-ink); }

.msid-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 12px 14px 14px;
  scrollbar-width: thin;
}
.msid-body::-webkit-scrollbar { width: 6px; }
.msid-body::-webkit-scrollbar-thumb { background: var(--id-line); border-radius: 3px; }

.msid-search-wrap { margin-bottom: 10px; }
.msid-search {
  width: 100%;
  padding: 7px 11px;
  border: 1px solid var(--id-line);
  border-radius: 10px;
  background: var(--id-bg-sub);
  color: var(--id-ink);
  font-family: inherit;
  font-size: 12px;
}
.msid-search::placeholder { color: var(--id-ink-3); }

.msid-empty {
  padding: 24px 16px;
  border: 1px dashed var(--id-line);
  border-radius: 13px;
  color: var(--id-ink-3);
  font-size: 12px;
  line-height: 1.75;
  text-align: center;
}
.msid-empty b { color: var(--id-ink-2); font-weight: 650; }

.msid-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.msid-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 11px;
  border: 1px solid var(--id-line);
  border-radius: 13px;
  background: var(--id-bg-solid);
  transition: border-color 0.15s ease, transform 0.15s ease;
}
.msid-row:hover { border-color: var(--id-accent); }

/* 真名分组：一个真名 → 多个网名（小号），每个网名独立头像 */
.msid-groups { display: flex; flex-direction: column; gap: 9px; }
.msid-group {
  border: 1px solid var(--id-line);
  border-radius: 13px;
  background: var(--id-bg-solid);
  overflow: hidden;
  transition: border-color 0.15s ease;
}
.msid-group:hover { border-color: var(--id-accent); }
.msid-group-hdr {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 11px;
  border-bottom: 1px solid var(--id-line-soft);
  background: var(--id-bg-sub);
}
.msid-group-name {
  min-width: 0;
  font-size: 12.5px;
  font-weight: 750;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.msid-group-count {
  flex: 0 0 auto;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--id-accent-soft);
  color: var(--id-accent);
  font-size: 9.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
.msid-group-add {
  margin-left: auto;
  flex: 0 0 auto;
  padding: 3px 8px;
  border: 1px dashed var(--id-line);
  border-radius: 999px;
  background: transparent;
  color: var(--id-ink-2);
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.35;
  cursor: pointer;
  white-space: nowrap;
}
.msid-group-add:hover { border-color: var(--id-accent); color: var(--id-accent); }
.msid-alias {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 11px;
  border-top: 1px solid var(--id-line-soft);
}
.msid-alias:first-of-type { border-top: 0; }
.msid-alias .msid-ava {
  flex: 0 0 36px;
  width: 36px;
  height: 36px;
  font-size: 13px;
}
.msid-alias .msid-ops { width: 58px; flex: 0 0 58px; }
.msid-net-line { display: flex; align-items: center; gap: 5px; min-width: 0; }
.msid-net-line .msid-net { margin-top: 0; }
.msid-net.is-muted { color: var(--id-ink-3); font-weight: 500; }
.msid-tag {
  flex: 0 0 auto;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--id-accent-soft);
  color: var(--id-accent);
  font-size: 9.5px;
  font-weight: 650;
}
.msid-tag.is-primary { background: var(--id-accent); color: #FFFFFF; }
.msid-tag.is-sub { background: var(--id-bg-sub); color: var(--id-ink-3); }
.msid-ava {
  flex: 0 0 42px;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #4F6EF7, #6366F1);
  color: #FFFFFF;
  font-size: 15px;
  font-weight: 700;
  user-select: none;
}
.msid-ava img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  margin: 0 !important;
  padding: 0 !important;
  border-radius: 0;
}
.msid-main { flex: 1; min-width: 0; }
.msid-real {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.35;
}
.msid-real .msid-tag {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--id-accent-soft);
  color: var(--id-accent);
  font-size: 9.5px;
  font-weight: 650;
}
.msid-net {
  margin-top: 2px;
  font-size: 12px;
  color: var(--id-accent);
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.msid-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.msid-chip {
  padding: 1px 7px;
  border: 1px solid var(--id-line-soft);
  border-radius: 999px;
  background: var(--id-bg-sub);
  color: var(--id-ink-2);
  font-size: 10px;
  line-height: 1.5;
}
.msid-ops {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 62px;
  flex: 0 0 62px;
}
.msid-mini {
  width: 100%;
  padding: 4px 0;
  border: 1px solid var(--id-line);
  border-radius: 7px;
  background: transparent;
  color: var(--id-ink-2);
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  text-align: center;
  white-space: nowrap;
}
.msid-mini:hover { background: var(--id-bg-sub); color: var(--id-ink); }
.msid-mini.is-danger { color: #E05252; border-color: rgba(224, 82, 82, 0.30); }
.msid-mini.is-danger:hover { background: rgba(224, 82, 82, 0.10); }
.msid-mini.is-confirm { background: #E05252; border-color: #E05252; color: #FFFFFF; }

.msid-form {
  margin-top: 10px;
  padding: 13px;
  border: 1px solid var(--id-line);
  border-radius: 13px;
  background: var(--id-bg-sub);
}
.msid-form-title { margin-bottom: 8px; font-size: 13px; font-weight: 750; }
.msid-field { margin-top: 9px; }
.msid-field > label {
  display: block;
  margin-bottom: 4px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--id-ink-2);
}
.msid-field input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--id-line);
  border-radius: 9px;
  outline: none;
  background: var(--id-bg-solid);
  color: var(--id-ink);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.4;
}
.msid-field input::placeholder { color: var(--id-ink-3); }
.msid-field input:focus {
  border-color: var(--id-accent);
  box-shadow: 0 0 0 3px var(--id-accent-soft);
}
.msid-plat-group { margin-top: 5px; }
.msid-plat-glabel {
  font-size: 9.5px;
  color: var(--id-ink-3);
  margin: 4px 0 3px;
}
.msid-plats { display: flex; flex-wrap: wrap; gap: 5px; }
.msid-plat {
  padding: 4px 9px;
  border: 1px solid var(--id-line);
  border-radius: 999px;
  background: var(--id-bg-solid);
  color: var(--id-ink-2);
  font-family: inherit;
  font-size: 10.5px;
  line-height: 1.35;
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.msid-plat.is-on {
  border-color: var(--id-accent);
  background: var(--id-accent);
  color: #FFFFFF;
}
.msid-ava-row { display: flex; align-items: center; gap: 10px; margin-top: 11px; }
.msid-ava.big {
  flex-basis: 58px;
  width: 58px;
  height: 58px;
  border-radius: 14px;
  font-size: 20px;
  border: 1.5px dashed var(--id-line);
}
.msid-ava.is-drop { border-color: var(--id-accent); outline: 2px solid var(--id-accent-soft); }
.msid-ava-actions { flex: 1; display: flex; flex-wrap: wrap; gap: 6px; }
.msid-btn {
  padding: 5px 10px;
  border: 1px solid var(--id-line);
  border-radius: 8px;
  background: var(--id-bg-solid);
  color: var(--id-ink-2);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
  cursor: pointer;
}
.msid-btn:hover { background: var(--id-bg-sub); color: var(--id-ink); }
.msid-btn.primary {
  border-color: var(--id-accent);
  background: var(--id-accent);
  color: #FFFFFF;
}
.msid-btn.primary:hover { filter: brightness(1.06); }
.msid-btn.ghost { background: transparent; }
.msid-url {
  width: 100%;
  margin-top: 6px;
  padding: 7px 10px;
  border: 1px solid var(--id-line);
  border-radius: 8px;
  outline: none;
  background: var(--id-bg-solid);
  color: var(--id-ink);
  font-family: inherit;
  font-size: 11.5px;
  line-height: 1.4;
}
.msid-url::placeholder { color: var(--id-ink-3); }
.msid-url:focus {
  border-color: var(--id-accent);
  box-shadow: 0 0 0 3px var(--id-accent-soft);
}
.msid-form-ops { display: flex; gap: 8px; margin-top: 12px; }
.msid-hint {
  margin-top: 4px;
  font-size: 10px;
  line-height: 1.55;
  color: var(--id-ink-3);
}
.msid-form-ops .msid-btn { flex: 1; padding: 8px; font-size: 12px; }

.msid-ftr {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid var(--id-line-soft);
  background: var(--id-bg-sub);
  font-size: 10.5px;
  color: var(--id-ink-3);
}
.msid-status { flex: 1; min-width: 0; line-height: 1.45; }
.msid-add {
  padding: 6px 12px;
  border: 0;
  border-radius: 9px;
  background: var(--id-accent);
  color: #FFFFFF;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.4;
  cursor: pointer;
  white-space: nowrap;
}
.msid-add:hover { filter: brightness(1.06); }

@media (max-width: 640px) {
  #ms-id-launcher { width: 36px; min-height: 66px; }
  #ms-id-panel {
    right: 8px;
    left: 8px;
    top: auto;
    bottom: 8px;
    width: auto;
    max-height: 82dvh;
    transform: translateY(14px) scale(0.98);
  }
  #ms-id-panel.is-open { transform: translateY(0) scale(1); }
  .msid-x { width: 38px; height: 38px; }
  .msid-ftr { padding-bottom: max(12px, env(safe-area-inset-bottom)); }
}

@media (prefers-reduced-motion: reduce) {
  #ms-id-launcher,
  #ms-id-panel,
  #ms-id-panel * {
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
    } catch (e) {}
  }

  /* ============================================================
     宿主、安全校验与变量读写
     ============================================================ */
  function stCtx() {
    try {
      const st = W.SillyTavern || window.SillyTavern;
      return st && st.getContext ? st.getContext() : null;
    } catch (e) {
      return null;
    }
  }

  function getApi(name) {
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

  function isSafeAvatarUrl(url) {
    const s = String(url || '').trim();
    if (!s || s.length > 150000) return false;
    if (/^https?:\/\//i.test(s)) return true;
    if (/^\/(?:characters|user|thumbnail|img|assets)\//i.test(s) || /^\/thumbnail\?/i.test(s)) return true;
    if (/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return true;
    return false;
  }

  function asText(v) {
    if (typeof v === 'string') return v;
    if (v == null) return '';
    if (typeof v === 'object') {
      try { return JSON.stringify(v); } catch (e) { return ''; }
    }
    return String(v);
  }

  function readVars() {
    let ids = '';
    let avatars = '';
    try {
      const c = stCtx();
      const v = c && c.chatMetadata && c.chatMetadata.variables;
      if (v && typeof v === 'object') {
        ids = asText(v[VAR_IDS]);
        avatars = asText(v[VAR_AVATARS]);
      }
    } catch (e) {}
    if (!ids || !avatars) {
      try {
        const g = getApi('getVariables');
        const v = g ? g({ type: 'chat' }) : null;
        if (v && typeof v === 'object') {
          if (!ids) ids = asText(v[VAR_IDS]);
          if (!avatars) avatars = asText(v[VAR_AVATARS]);
        }
      } catch (e) {}
    }
    return { ids: ids, avatars: avatars };
  }

  function writeVars(idsText, avatarMap) {
    const avText = JSON.stringify(avatarMap || {});
    let coreOk = false;

    try {
      const c = stCtx();
      if (c && c.variables && c.variables.local && c.variables.local.set) {
        c.variables.local.set(VAR_IDS, idsText);
        c.variables.local.set(VAR_AVATARS, avText);
        if (typeof c.saveMetadataDebounced === 'function') c.saveMetadataDebounced();
        else if (typeof c.saveMetadata === 'function') c.saveMetadata();
        coreOk = true;
      } else if (c && c.chatMetadata) {
        if (!c.chatMetadata.variables) c.chatMetadata.variables = {};
        c.chatMetadata.variables[VAR_IDS] = idsText;
        c.chatMetadata.variables[VAR_AVATARS] = avText;
        if (typeof c.saveMetadataDebounced === 'function') c.saveMetadataDebounced();
        else if (typeof c.saveMetadata === 'function') c.saveMetadata();
        coreOk = true;
      }
    } catch (e) {}

    const ins = getApi('insertOrAssignVariables');
    if (!coreOk) {
      if (!ins) return Promise.resolve(false);
      try {
        return Promise.resolve(ins({ [VAR_IDS]: idsText, [VAR_AVATARS]: avText }, { type: 'chat' }))
          .then(function () { return true; })
          .catch(function () { return false; });
      } catch (e) {
        return Promise.resolve(false);
      }
    }

    if (ins) {
      try {
        Promise.resolve(ins({ [VAR_IDS]: idsText, [VAR_AVATARS]: avText }, { type: 'chat' })).catch(function () {});
      } catch (e) {}
    }
    return Promise.resolve(true);
  }

  /* ============================================================
     数据模型与清理追踪
     ============================================================ */
  let entries = [];
  let editing = -1;
  let draft = { real: '', net: '', platforms: [], avatar: '' };
  let searchQuery = '';
  let lastVarSig = '';
  let openState = false;
  let pollTimer = 0;
  let panel = null;
  let launcher = null;
  let launcherFy = 0.42;
  let themeObs = null;
  let keydownHandler = null;
  let viewportHandler = null;
  let pagehideHandler = null;
  let destroyed = false;
  const eventDisposers = [];

  function parseIds(text) {
    const out = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      const s = line.trim();
      if (!s || s.charAt(0) === '#') return;
      const p = s.split(/[｜|]/).map(function (x) { return x.trim(); });
      if (!p[0] || !p[1]) return;
      out.push({
        real: p[0],
        net: p[1].replace(/^@/, ''),
        platforms: (p[2] || '').split(/[,，、/\s]+/).filter(Boolean),
        avatar: ''
      });
    });
    return out;
  }

  function idsText() {
    return entries.map(function (e) {
      return [e.real, e.net, e.platforms.join(',')].join('｜');
    }).join('\n');
  }

  function avatarMap() {
    const map = {};
    entries.forEach(function (e) {
      if (e.avatar && isSafeAvatarUrl(e.avatar)) map[e.net] = e.avatar;
    });
    return map;
  }

  function syncIfStale() {
    const v = readVars();
    const sig = v.ids + '\u0001' + v.avatars;
    if (sig !== lastVarSig) loadEntries();
  }

  function updateCountBadges() {
    const n = entries.length;
    if (launcher) {
      const b = launcher.querySelector('.id-badge');
      if (b) b.textContent = n > 0 ? String(n) : '';
    }
    if (panel) {
      const c = panel.querySelector('.msid-count');
      if (c) c.textContent = String(n);
    }
  }

  function loadEntries() {
    const v = readVars();
    entries = parseIds(v.ids);
    let map = {};
    try {
      const obj = JSON.parse(v.avatars || '{}');
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) map = obj;
    } catch (e) {}
    const safe = function (u) {
      return u && isSafeAvatarUrl(u) ? String(u) : '';
    };

    /* 新版：头像按网名分别存储 */
    entries.forEach(function (e) {
      e.avatar = safe(map[e.net]);
    });

    /* 旧版兼容：头像存在真名键下，迁移给该真名下第一个还没有头像的网名 */
    const legacyUsed = {};
    entries.forEach(function (e) {
      if (e.avatar || legacyUsed[e.real]) return;
      const legacy = safe(map[e.real]);
      if (legacy) {
        e.avatar = legacy;
        legacyUsed[e.real] = true;
      }
    });
    lastVarSig = v.ids + '\u0001' + v.avatars;
    updateCountBadges();
  }

  function persist() {
    const tIds = idsText();
    const tAv = avatarMap();
    return writeVars(tIds, tAv).then(function (ok) {
      if (ok) {
        lastVarSig = tIds + '\u0001' + JSON.stringify(tAv);
        updateCountBadges();
        refreshRenderer();
      }
      return ok;
    });
  }

  function refreshRenderer() {
    try {
      const r = W.__MODERN_SOCIAL_UI__ || window.__MODERN_SOCIAL_UI__;
      if (r && typeof r.rebuild === 'function') r.rebuild();
      else if (r && typeof r.refresh === 'function') r.refresh();
    } catch (e) {}
  }

  /* ============================================================
     小工具与视口夹取
     ============================================================ */
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function h(tag, cls, text) {
    const node = D.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function buildIdIcon() {
    if (typeof D.createElementNS !== 'function') return h('span', 'id-svg', 'ID');
    const svg = D.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.9');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'id-svg');
    const rect = D.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', '3');
    rect.setAttribute('y', '5');
    rect.setAttribute('width', '18');
    rect.setAttribute('height', '14');
    rect.setAttribute('rx', '2.5');
    const circle = D.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', '9');
    circle.setAttribute('cy', '11');
    circle.setAttribute('r', '2');
    const p1 = D.createElementNS(SVG_NS, 'path');
    p1.setAttribute('d', 'M6.5 16c.6-1.4 1.6-2 2.5-2s1.9.6 2.5 2M14.5 10h3.5M14.5 14h2.5');
    svg.appendChild(rect);
    svg.appendChild(circle);
    svg.appendChild(p1);
    return svg;
  }

  function visibleViewportHeight() {
    try {
      if (W.visualViewport && W.visualViewport.height) return W.visualViewport.height;
    } catch (e) {}
    return W.innerHeight || 800;
  }

  function loadStoredFy() {
    try {
      const raw = W.localStorage.getItem(POS_KEY);
      if (raw != null) {
        const n = parseFloat(raw);
        if (!isNaN(n)) return Math.max(0.06, Math.min(0.88, n));
      }
      const old = W.localStorage.getItem(LEGACY_POS_KEY) || '';
      if (old.endsWith('%')) {
        const pct = parseFloat(old) / 100;
        if (!isNaN(pct)) return Math.max(0.06, Math.min(0.88, pct));
      } else if (old.endsWith('px')) {
        const px = parseFloat(old);
        if (!isNaN(px)) return Math.max(0.06, Math.min(0.88, px / visibleViewportHeight()));
      }
    } catch (e) {}
    return 0.42;
  }

  function clampLauncherPosition() {
    if (!launcher) return;
    const vh = visibleViewportHeight();
    const hgt = launcher.offsetHeight || 76;
    const maxTop = Math.max(12, vh - hgt - 12);
    const target = Math.round(launcherFy * vh);
    const clamped = Math.max(12, Math.min(maxTop, target));
    launcher.style.top = clamped + 'px';
  }

  function initial(name) {
    const s = String(name || '?').replace(/^@/, '').trim();
    return Array.from(s)[0] || '?';
  }

  function avatarBox(name, url, cls) {
    const box = h('div', 'msid-ava' + (cls ? ' ' + cls : ''));
    if (url && isSafeAvatarUrl(url)) {
      const img = D.createElement('img');
      img.src = url;
      img.alt = String(name || '');
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.onerror = function () {
        try { img.remove(); } catch (e) {}
        box.textContent = initial(name);
      };
      box.appendChild(img);
    } else {
      box.textContent = initial(name);
    }
    return box;
  }

  function hostDark() {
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

  function applyTheme() {
    const dark = hostDark();
    if (panel) panel.classList.toggle('is-dark', dark);
    if (launcher) launcher.classList.toggle('is-dark', dark);
  }

  function status(msg) {
    if (!panel) return;
    const node = panel.querySelector('.msid-status');
    if (node) node.textContent = msg;
  }

  function toast(msg) {
    status(msg);
    try {
      if (W.toastr && typeof W.toastr.info === 'function') W.toastr.info(msg, '网络身份');
    } catch (e) {}
  }

  function characterNames() {
    const set = new Set();
    try {
      const c = stCtx();
      if (c && c.name2) set.add(String(c.name2).trim());
      const list = (c && c.characters) || [];
      list.forEach(function (x) {
        if (x && x.name) set.add(String(x.name).trim());
      });
    } catch (e) {}
    entries.forEach(function (e) { if (e.real) set.add(e.real); });
    return Array.from(set).filter(Boolean);
  }

  function charAvatar(name) {
    try {
      const c = stCtx();
      const list = (c && c.characters) || [];
      let hit = null;
      for (let i = 0; i < list.length; i++) {
        if (String(list[i] && list[i].name || '').trim() === name) { hit = list[i]; break; }
      }
      if (!hit) return '';
      if (typeof c.getThumbnailUrl === 'function') {
        try {
          const u = c.getThumbnailUrl('avatar', hit.avatar);
          if (u && isSafeAvatarUrl(u)) return String(u);
        } catch (e) {}
      }
      if (hit.avatar) return '/characters/' + encodeURIComponent(String(hit.avatar));
    } catch (e) {}
    return '';
  }

  /* ============================================================
     头像压缩（160px WebP + JPEG 回退 + 显式释放画布内存）
     ============================================================ */
  function encodeCanvas(cv, webpQ, jpegQ) {
    let out = '';
    try { out = cv.toDataURL('image/webp', webpQ); } catch (e) {}
    if (!/^data:image\/webp/i.test(out)) {
      try { out = cv.toDataURL('image/jpeg', jpegQ); } catch (e) {}
    }
    return out;
  }

  function compressFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\/(?:png|jpe?g|webp|gif|avif|bmp)/i.test(file.type || '')) {
        reject(new Error('请选择常见光栅图片（PNG/JPG/WebP/GIF）'));
        return;
      }
      let url = '';
      try { url = W.URL.createObjectURL(file); } catch (e) { reject(e); return; }

      const img = new W.Image();
      img.onload = function () {
        const cv = D.createElement('canvas');
        let small = null;
        try {
          const nw = img.naturalWidth || img.width;
          const nh = img.naturalHeight || img.height;
          const side = Math.min(nw, nh);
          const sx = Math.max(0, (nw - side) / 2);
          const sy = Math.max(0, (nh - side) / 2);

          cv.width = 160;
          cv.height = 160;
          const g = cv.getContext('2d');
          g.imageSmoothingEnabled = true;
          g.imageSmoothingQuality = 'high';
          g.drawImage(img, sx, sy, side, side, 0, 0, 160, 160);

          let out = encodeCanvas(cv, 0.82, 0.84);
          if (!out) throw new Error('无法生成头像');

          if (out.length > 42000) {
            small = D.createElement('canvas');
            small.width = 112;
            small.height = 112;
            const sg = small.getContext('2d');
            sg.imageSmoothingEnabled = true;
            sg.imageSmoothingQuality = 'high';
            sg.drawImage(cv, 0, 0, 112, 112);
            out = encodeCanvas(small, 0.72, 0.76);
          }

          cv.width = 0;
          cv.height = 0;
          if (small) { small.width = 0; small.height = 0; }
          try { W.URL.revokeObjectURL(url); } catch (e) {}
          resolve(out);
        } catch (e) {
          cv.width = 0;
          cv.height = 0;
          if (small) { small.width = 0; small.height = 0; }
          try { W.URL.revokeObjectURL(url); } catch (e2) {}
          reject(e);
        }
      };
      img.onerror = function () {
        try { W.URL.revokeObjectURL(url); } catch (e) {}
        reject(new Error('图片读取失败'));
      };
      img.src = url;
    });
  }

  /* ============================================================
     UI 构建
     ============================================================ */
  const PLATFORM_GROUPS = [
    {
      label: '社交通讯与社区',
      items: ['微信', 'QQ', 'LINE', '短信', '微博', '小红书', '豆瓣', '贴吧', '知乎', 'X', '淘宝']
    },
    {
      label: '影音直播与创作订阅',
      items: ['B站', '抖音', '直播', 'YouTube', 'Pornhub', 'Pixiv', 'Fanbox', 'Fantia', 'OnlyFans']
    },
    {
      label: '生活与其他场景',
      items: ['朋友圈', '闲鱼', '邮箱', '热搜', '订单', '音乐', '新闻', '通报']
    }
  ];

  function buildLauncher() {
    launcher = h('button');
    launcher.type = 'button';
    launcher.id = 'ms-id-launcher';
    launcher.setAttribute('data-gh-keep', '1');
    launcher.setAttribute('aria-label', '打开网络身份面板');
    launcher.setAttribute('aria-controls', 'ms-id-panel');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.title = '网络身份：真名 / 网名 / 头像（上下拖动调整位置）';
    launcher.appendChild(buildIdIcon());
    launcher.appendChild(h('span', 'id-txt', '身份'));
    launcher.appendChild(h('span', 'id-badge', ''));

    launcherFy = loadStoredFy();
    (D.body || D.documentElement).appendChild(launcher);
    clampLauncherPosition();

    let drag = null;
    let suppressClick = false;
    launcher.addEventListener('pointerdown', function (ev) {
      if (!ev.isPrimary || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
      if (drag) return;
      drag = {
        pointerId: ev.pointerId,
        y: ev.clientY,
        top: launcher.getBoundingClientRect().top,
        moved: false
      };
      try { launcher.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    launcher.addEventListener('pointermove', function (ev) {
      if (!drag || ev.pointerId !== drag.pointerId) return;
      const dy = ev.clientY - drag.y;
      if (Math.abs(dy) > 5) drag.moved = true;
      if (!drag.moved) return;
      const vh = visibleViewportHeight();
      const maxTop = Math.max(12, vh - (launcher.offsetHeight || 76) - 12);
      const next = Math.max(12, Math.min(maxTop, drag.top + dy));
      launcher.style.top = next + 'px';
      launcherFy = Math.max(0.02, Math.min(0.95, next / vh));
    });
    const finishPointer = function (ev, cancelled) {
      if (!drag || ev.pointerId !== drag.pointerId) return;
      const moved = drag.moved;
      try { launcher.releasePointerCapture(ev.pointerId); } catch (e) {}
      drag = null;
      if (cancelled) return;
      if (moved) {
        suppressClick = true;
        try { W.localStorage.setItem(POS_KEY, launcherFy.toFixed(4)); } catch (e) {}
        W.setTimeout(function () { suppressClick = false; }, 120);
      }
    };
    launcher.addEventListener('pointerup', function (ev) { finishPointer(ev, false); });
    launcher.addEventListener('pointercancel', function (ev) { finishPointer(ev, true); });
    launcher.addEventListener('click', function () {
      if (suppressClick) return;
      toggle();
    });
  }

  function buildPanel() {
    if (panel && panel.isConnected) return panel;
    panel = h('div');
    panel.id = 'ms-id-panel';
    panel.setAttribute('data-gh-keep', '1');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', 'msid-panel-title');

    const hdr = h('div', 'msid-hdr');
    const titleBox = h('div');
    const tRow = h('div', 'msid-title-row');
    const titleEl = h('div', 'msid-title', '网络身份');
    titleEl.id = 'msid-panel-title';
    tRow.appendChild(titleEl);
    tRow.appendChild(h('span', 'msid-count', '0'));
    titleBox.appendChild(tRow);
    titleBox.appendChild(h('div', 'msid-sub', '一个真名 ↔ 多个网名 ↔ 各自头像 · 当前聊天隔离'));
    hdr.appendChild(titleBox);
    const x = h('button', 'msid-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', '关闭网络身份面板');
    x.addEventListener('click', close);
    hdr.appendChild(x);
    panel.appendChild(hdr);

    const body = h('div', 'msid-body');
    body.appendChild(h('div', 'msid-search-host'));
    body.appendChild(h('div', 'msid-list'));
    body.appendChild(h('div', 'msid-form-host'));
    panel.appendChild(body);

    const ftr = h('div', 'msid-ftr');
    const st = h('span', 'msid-status', '写入聊天变量');
    st.setAttribute('aria-live', 'polite');
    ftr.appendChild(st);
    const add = h('button', 'msid-add', '＋ 新建身份');
    add.type = 'button';
    add.addEventListener('click', function () { newEntry(''); });
    ftr.appendChild(add);
    panel.appendChild(ftr);

    (D.body || D.documentElement).appendChild(panel);
    return panel;
  }

  function renderSearchBox() {
    if (!panel) return;
    const host = panel.querySelector('.msid-search-host');
    if (!host) return;
    if (entries.length < 4) {
      searchQuery = '';
      host.textContent = '';
      return;
    }
    if (host.querySelector('.msid-search')) return;
    const wrap = h('div', 'msid-search-wrap');
    const inp = D.createElement('input');
    inp.type = 'search';
    inp.className = 'msid-search';
    inp.placeholder = '搜索真名、网名或平台…';
    inp.setAttribute('aria-label', '搜索已登记身份');
    inp.value = searchQuery;
    inp.addEventListener('input', function () {
      searchQuery = inp.value.trim().toLowerCase();
      renderListOnly();
    });
    wrap.appendChild(inp);
    host.appendChild(wrap);
  }

  function groupEntries() {
    const groups = [];
    const index = {};
    entries.forEach(function (e, idx) {
      let g = index[e.real];
      if (!g) {
        g = index[e.real] = { real: e.real, items: [] };
        groups.push(g);
      }
      g.items.push({ idx: idx, entry: e });
    });
    return groups;
  }

  function buildAliasRow(idx, e, isPrimary) {
    const row = h('div', 'msid-alias');
    row.title = e.real + ' · @' + e.net + (isPrimary ? '（主网名）' : '');
    row.appendChild(avatarBox(e.net || e.real, e.avatar));

    const main = h('div', 'msid-main');
    const netLine = h('div', 'msid-net-line');
    netLine.appendChild(h('span', 'msid-net', '@' + e.net));
    if (isPrimary) netLine.appendChild(h('span', 'msid-tag is-primary', '主'));
    if (e.avatar) netLine.appendChild(h('span', 'msid-tag is-sub', '头像'));
    main.appendChild(netLine);

    if (e.platforms.length) {
      const chips = h('div', 'msid-chips');
      e.platforms.forEach(function (p) { chips.appendChild(h('span', 'msid-chip', p)); });
      main.appendChild(chips);
    }
    row.appendChild(main);

    const ops = h('div', 'msid-ops');
    const edit = h('button', 'msid-mini', '编辑');
    edit.type = 'button';
    edit.setAttribute('aria-label', '编辑网名 ' + e.net);
    edit.addEventListener('click', function () { editEntry(idx); });
    ops.appendChild(edit);

    if (!isPrimary) {
      const pin = h('button', 'msid-mini', '设为主');
      pin.type = 'button';
      pin.setAttribute('aria-label', '把 ' + e.net + ' 设为 ' + e.real + ' 的主网名');
      pin.addEventListener('click', function () { setPrimary(idx); });
      ops.appendChild(pin);
    }

    const del = h('button', 'msid-mini is-danger', '删除');
    del.type = 'button';
    del.setAttribute('aria-label', '删除网名 ' + e.net);
    del.addEventListener('click', function () { requestDelete(idx, del); });
    ops.appendChild(del);
    row.appendChild(ops);
    return row;
  }

  function renderListOnly() {
    if (!panel) return;
    const list = panel.querySelector('.msid-list');
    if (!list) return;
    list.textContent = '';
    updateCountBadges();

    if (!entries.length) {
      const empty = h('div', 'msid-empty');
      empty.appendChild(h('b', '', '还没有登记身份'));
      empty.appendChild(D.createElement('br'));
      empty.appendChild(D.createTextNode('点击右下角「新建身份」填写真名、网名与头像。同一个真名可以再「＋ 网名」添加不同平台的小号，各自设头像。'));
      list.appendChild(empty);
      return;
    }

    const q = searchQuery;
    let shownGroups = 0;
    const wrap = h('div', 'msid-groups');

    groupEntries().forEach(function (g) {
      const hits = g.items.filter(function (it) {
        if (!q) return true;
        const e = it.entry;
        return (e.real + ' ' + e.net + ' ' + e.platforms.join(' ')).toLowerCase().indexOf(q) >= 0;
      });
      if (!hits.length) return;
      shownGroups++;

      const box = h('div', 'msid-group');
      const hdr = h('div', 'msid-group-hdr');
      hdr.appendChild(h('span', 'msid-group-name', g.real));
      hdr.appendChild(h('span', 'msid-group-count', g.items.length > 1 ? (g.items.length + ' 个网名') : '单网名'));
      const addAlias = h('button', 'msid-group-add', '＋ 网名');
      addAlias.type = 'button';
      addAlias.setAttribute('aria-label', '为 ' + g.real + ' 添加网名');
      addAlias.addEventListener('click', function () { newEntry(g.real); });
      hdr.appendChild(addAlias);
      box.appendChild(hdr);

      hits.forEach(function (it) {
        box.appendChild(buildAliasRow(it.idx, it.entry, it.idx === g.items[0].idx));
      });
      wrap.appendChild(box);
    });

    list.appendChild(wrap);

    if (!shownGroups) {
      const noHit = h('div', 'msid-empty', '没有匹配「' + searchQuery + '」的身份');
      list.appendChild(noHit);
    }
  }

  function setPrimary(idx) {
    const target = entries[idx];
    if (!target) return;
    const first = entries.findIndex(function (x) { return x.real === target.real; });
    if (first < 0 || first === idx) return;
    if (editing >= 0) { editing = -1; clearForm(); }
    entries.splice(idx, 1);
    entries.splice(first, 0, target);
    persist().then(function (ok) {
      if (!ok) { toast('写入失败，请检查酒馆助手变量接口'); return; }
      renderList();
      toast('已把「@' + target.net + '」设为 ' + target.real + ' 的主网名');
    });
  }

  function renderList() {
    renderSearchBox();
    renderListOnly();
  }

  function requestDelete(idx, btn) {
    if (btn.getAttribute('data-confirm') === '1') {
      const gone = entries[idx];
      const removed = gone ? (gone.real + ' / @' + gone.net) : '';
      entries.splice(idx, 1);
      if (editing === idx) { editing = -1; clearForm(); }
      else if (editing > idx) editing -= 1;
      persist().then(function (ok) {
        if (!ok) { toast('写入失败，请检查酒馆助手变量接口'); return; }
        renderList();
        toast('已删除「' + removed + '」');
      });
      return;
    }
    btn.setAttribute('data-confirm', '1');
    btn.classList.add('is-confirm');
    btn.textContent = '确认删？';
    W.setTimeout(function () {
      if (btn.isConnected) {
        btn.removeAttribute('data-confirm');
        btn.classList.remove('is-confirm');
        btn.textContent = '删除';
      }
    }, 2800);
  }

  function newEntry(realPrefill) {
    editing = -1;
    draft = { real: String(realPrefill || ''), net: '', platforms: [], avatar: '' };
    renderForm();
  }

  function editEntry(idx) {
    const e = entries[idx];
    if (!e) return;
    editing = idx;
    draft = { real: e.real, net: e.net, platforms: e.platforms.slice(), avatar: e.avatar || '' };
    renderForm();
  }

  function clearForm() {
    if (!panel) return;
    const host = panel.querySelector('.msid-form-host');
    if (host) host.textContent = '';
  }

  function renderForm() {
    if (!panel) return;
    const host = panel.querySelector('.msid-form-host');
    if (!host) return;
    host.textContent = '';

    const form = h('div', 'msid-form');
    form.appendChild(h('div', 'msid-form-title', editing >= 0 ? '编辑网名' : '新建网名'));

    const f1 = h('div', 'msid-field');
    const l1 = h('label', '', '真名（正文与旁白使用，可重复登记）');
    l1.setAttribute('for', 'msid-in-real');
    f1.appendChild(l1);
    const inReal = D.createElement('input');
    inReal.id = 'msid-in-real';
    inReal.type = 'text';
    inReal.placeholder = '例如：沈辞';
    inReal.value = draft.real;
    inReal.setAttribute('list', 'msid-chars');
    inReal.addEventListener('input', function () { draft.real = inReal.value; });
    f1.appendChild(inReal);
    const dl = D.createElement('datalist');
    dl.id = 'msid-chars';
    characterNames().forEach(function (n) {
      const opt = D.createElement('option');
      opt.value = n;
      dl.appendChild(opt);
    });
    f1.appendChild(dl);
    form.appendChild(f1);

    const f2 = h('div', 'msid-field');
    const l2 = h('label', '', '网名（该真名在这个平台的署名，不带 @）');
    l2.setAttribute('for', 'msid-in-net');
    f2.appendChild(l2);
    const inNet = D.createElement('input');
    inNet.id = 'msid-in-net';
    inNet.type = 'text';
    inNet.placeholder = '例如：辞辞不吃香菜';
    inNet.value = draft.net;
    inNet.addEventListener('input', function () { draft.net = inNet.value; });
    f2.appendChild(inNet);
    f2.appendChild(h('div', 'msid-hint', '同一个真名可以保存多条网名（不同平台 / 多开小号），每条网名各自拥有头像。渲染时按卡片平台自动挑网名；同平台多个小号请在正文直接写网名。'));
    form.appendChild(f2);

    const f3 = h('div', 'msid-field');
    f3.appendChild(h('label', '', '常用平台'));
    PLATFORM_GROUPS.forEach(function (grp) {
      const gw = h('div', 'msid-plat-group');
      gw.appendChild(h('div', 'msid-plat-glabel', grp.label));
      const plats = h('div', 'msid-plats');
      grp.items.forEach(function (p) {
        const active = draft.platforms.indexOf(p) >= 0;
        const chip = h('button', 'msid-plat' + (active ? ' is-on' : ''), p);
        chip.type = 'button';
        chip.setAttribute('aria-pressed', active ? 'true' : 'false');
        chip.addEventListener('click', function () {
          const i = draft.platforms.indexOf(p);
          if (i >= 0) draft.platforms.splice(i, 1);
          else draft.platforms.push(p);
          const on = i < 0;
          chip.classList.toggle('is-on', on);
          chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        plats.appendChild(chip);
      });
      gw.appendChild(plats);
      f3.appendChild(gw);
    });
    form.appendChild(f3);

    const ar = h('div', 'msid-ava-row');
    let preview = avatarBox(draft.net || draft.real || '?', draft.avatar, 'big');
    preview.title = '可将本地图片直接拖入此处';
    ar.appendChild(preview);

    const actions = h('div', 'msid-ava-actions');
    const up = h('button', 'msid-btn', '上传图片');
    up.type = 'button';
    const file = D.createElement('input');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/webp,image/gif,image/avif';
    file.style.display = 'none';
    up.addEventListener('click', function () { file.click(); });
    actions.appendChild(up);
    actions.appendChild(file);

    const fromChar = h('button', 'msid-btn', '用角色卡头像');
    fromChar.type = 'button';
    fromChar.addEventListener('click', function () {
      const name = (inReal.value || draft.real || '').trim();
      if (!name) { toast('先填真名'); return; }
      const url = charAvatar(name);
      if (!url) { toast('没找到「' + name + '」的角色卡头像'); return; }
      setDraftAvatar(url);
      toast('已取用角色卡头像');
    });
    actions.appendChild(fromChar);

    const clearAva = h('button', 'msid-btn ghost', '清除头像');
    clearAva.type = 'button';
    clearAva.addEventListener('click', function () {
      setDraftAvatar('');
      const u = actions.querySelector('.msid-url');
      if (u) u.value = '';
      status('已清除头像，保存后生效');
    });
    actions.appendChild(clearAva);

    const urlInput = D.createElement('input');
    urlInput.type = 'text';
    urlInput.className = 'msid-url';
    urlInput.placeholder = '或粘贴图片 URL（https://…）';
    urlInput.setAttribute('aria-label', '粘贴图片链接');
    urlInput.value = /^https?:/i.test(draft.avatar) ? draft.avatar : '';
    urlInput.addEventListener('change', function () {
      const v = urlInput.value.trim();
      if (!v) return;
      if (!isSafeAvatarUrl(v)) { toast('仅支持 http(s) 图片链接或 PNG/JPG/WebP/GIF'); return; }
      setDraftAvatar(v);
    });
    actions.appendChild(urlInput);
    ar.appendChild(actions);
    form.appendChild(ar);

    function setDraftAvatar(url) {
      draft.avatar = url && isSafeAvatarUrl(url) ? url : '';
      const next = avatarBox(draft.net || draft.real || '?', draft.avatar, 'big');
      next.title = '可将本地图片直接拖入此处';
      preview.replaceWith(next);
      preview = next;
      preview.addEventListener('dragover', onDragOver);
      preview.addEventListener('dragleave', onDragLeave);
      preview.addEventListener('drop', onDrop);
    }

    function onDragOver(ev) {
      ev.preventDefault();
      preview.classList.add('is-drop');
    }
    function onDragLeave() {
      preview.classList.remove('is-drop');
    }
    function onDrop(ev) {
      ev.preventDefault();
      preview.classList.remove('is-drop');
      const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (!f) return;
      doCompress(f);
    }
    preview.addEventListener('dragover', onDragOver);
    preview.addEventListener('dragleave', onDragLeave);
    preview.addEventListener('drop', onDrop);

    function doCompress(f) {
      status('正在压缩头像…');
      compressFile(f).then(function (url) {
        setDraftAvatar(url);
        const fmt = /^data:image\/webp/i.test(url) ? 'WebP' : 'JPEG';
        status('头像已压缩（' + fmt + ' · ' + Math.max(1, Math.round(url.length / 1024)) + ' KB）');
      }).catch(function (err) {
        toast(err && err.message ? err.message : '头像处理失败');
      });
    }

    file.addEventListener('change', function () {
      const f = file.files && file.files[0];
      if (f) doCompress(f);
    });

    const ops = h('div', 'msid-form-ops');
    const save = h('button', 'msid-btn primary', editing >= 0 ? '保存修改' : '保存网名');
    save.type = 'button';
    save.addEventListener('click', function () { saveForm(inReal, inNet); });
    ops.appendChild(save);
    const cancel = h('button', 'msid-btn ghost', '取消');
    cancel.type = 'button';
    cancel.addEventListener('click', function () {
      editing = -1;
      draft = { real: '', net: '', platforms: [], avatar: '' };
      clearForm();
    });
    ops.appendChild(cancel);
    form.appendChild(ops);

    host.appendChild(form);
    try { inReal.focus(); } catch (e) {}
  }

  function saveForm(inReal, inNet) {
    syncIfStale();
    const real = String(inReal.value || '').trim();
    const net = String(inNet.value || '').trim().replace(/^@/, '');

    if (!real) { toast('请填真名'); try { inReal.focus(); } catch (e) {} return; }
    if (!net) { toast('请填网名'); try { inNet.focus(); } catch (e) {} return; }
    if (/[｜|\n\r{}]/.test(real) || /[｜|\n\r{}]/.test(net)) { toast('真名和网名里不能有竖线、换行或花括号'); return; }

    for (let i = 0; i < entries.length; i++) {
      if (i === editing) continue;
      if (entries[i].net === net) { toast('网名「' + net + '」已被「' + entries[i].real + '」使用'); return; }
    }

    const rec = {
      real: real,
      net: net,
      platforms: draft.platforms.slice(),
      avatar: draft.avatar && isSafeAvatarUrl(draft.avatar) ? draft.avatar : ''
    };

    if (editing >= 0 && editing < entries.length) entries[editing] = rec;
    else entries.push(rec);

    status('正在写入聊天变量…');
    persist().then(function (ok) {
      if (!ok) { toast('写入失败：未找到聊天变量接口'); return; }
      editing = -1;
      draft = { real: '', net: '', platforms: [], avatar: '' };
      clearForm();
      renderList();
      toast('已保存「' + real + ' / @' + net + '」');
    });
  }

  /* ============================================================
     打开 / 关闭 / 同步
     ============================================================ */
  function startPoll() {
    stopPoll();
    pollTimer = W.setInterval(function () {
      if (destroyed || !openState) return;
      const v = readVars();
      const sig = v.ids + '\u0001' + v.avatars;
      if (sig === lastVarSig) return;
      loadEntries();
      renderList();
      status('已同步外部变量变更');
    }, 2000);
  }

  function stopPoll() {
    if (pollTimer) {
      try { W.clearInterval(pollTimer); } catch (e) {}
      try { clearInterval(pollTimer); } catch (e) {}
      pollTimer = 0;
    }
  }

  function open() {
    if (destroyed) return;
    buildPanel();
    applyTheme();
    loadEntries();
    renderList();
    editing = -1;
    clearForm();
    panel.classList.add('is-open');
    openState = true;
    if (launcher) launcher.setAttribute('aria-expanded', 'true');
    status('当前聊天 · ' + groupEntries().length + ' 个真名 / ' + entries.length + ' 个网名');
    startPoll();
    try {
      const closeBtn = panel.querySelector('.msid-x');
      if (closeBtn) closeBtn.focus();
    } catch (e) {}
  }

  function close() {
    if (!panel) return;
    const wasOpen = openState;
    panel.classList.remove('is-open');
    openState = false;
    if (launcher) launcher.setAttribute('aria-expanded', 'false');
    stopPoll();
    if (editing >= 0) {
      editing = -1;
      draft = { real: '', net: '', platforms: [], avatar: '' };
      clearForm();
    }
    if (wasOpen && launcher && launcher.isConnected) {
      try { launcher.focus(); } catch (e) {}
    }
  }

  function toggle() {
    if (openState) close();
    else open();
  }

  /* ============================================================
     启动与事件绑定
     ============================================================ */
  function onChatChanged() {
    editing = -1;
    draft = { real: '', net: '', platforms: [], avatar: '' };
    searchQuery = '';
    clearForm();
    loadEntries();
    if (openState) {
      renderList();
      status('已切换到新聊天');
    }
  }

  function bindEvents() {
    const evOn = getApi('eventOn');
    if (evOn) {
      const hook = function (name, fn) {
        try {
          const ret = evOn(name, fn);
          if (ret && typeof ret.stop === 'function') eventDisposers.push(function () { ret.stop(); });
          else if (typeof ret === 'function') eventDisposers.push(ret);
        } catch (e) {}
      };
      hook('chat_id_changed', onChatChanged);
      hook('chat_changed', onChatChanged);

      const btn = getApi('getButtonEvent');
      if (btn) {
        try { hook(btn('网络身份'), function () { toggle(); }); } catch (e) {}
      }
    }

    keydownHandler = function (ev) {
      if (ev && ev.key === 'Escape' && openState) close();
    };
    try { D.addEventListener('keydown', keydownHandler); } catch (e) {}

    viewportHandler = function () { clampLauncherPosition(); };
    try { W.addEventListener('resize', viewportHandler); } catch (e) {}
    try {
      if (W.visualViewport) {
        W.visualViewport.addEventListener('resize', viewportHandler);
        W.visualViewport.addEventListener('scroll', viewportHandler);
      }
    } catch (e) {}

    pagehideHandler = function () { publicApi.destroy(); };
    try { W.addEventListener('pagehide', pagehideHandler); } catch (e) {}
  }

  function boot() {
    if (destroyed) return;
    ensureStyle();
    buildLauncher();
    buildPanel();
    loadEntries();
    bindEvents();
    applyTheme();
    try {
      themeObs = new W.MutationObserver(function () {
        if (!destroyed) applyTheme();
      });
      if (D.body) themeObs.observe(D.body, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
      if (D.documentElement) themeObs.observe(D.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
    } catch (e) {}
    console.log('[网络身份] 已加载 v' + VERSION + '（聊天变量：' + VAR_IDS + ' / ' + VAR_AVATARS + '）');
  }

  const publicApi = {
    version: VERSION,
    open: open,
    close: close,
    toggle: toggle,
    getEntries: function () {
      syncIfStale();
      return entries.map(function (e) {
        return { real: e.real, net: e.net, platforms: e.platforms.slice(), avatar: e.avatar };
      });
    },
    setEntries: function (list) {
      entries = (Array.isArray(list) ? list : []).map(function (e) {
        const av = String(e.avatar || '');
        return {
          real: String(e.real || '').trim(),
          net: String(e.net || '').replace(/^@/, '').trim(),
          platforms: Array.isArray(e.platforms) ? e.platforms.slice() : [],
          avatar: isSafeAvatarUrl(av) ? av : ''
        };
      }).filter(function (e) { return e.real && e.net; });
      return persist().then(function (ok) {
        if (ok && openState) { renderList(); status('已更新 ' + entries.length + ' 条网名'); }
        return ok;
      });
    },
    addEntry: function (rec) {
      syncIfStale();
      const av = String(rec && rec.avatar || '');
      entries.push({
        real: String(rec && rec.real || '').trim(),
        net: String(rec && rec.net || '').replace(/^@/, '').trim(),
        platforms: Array.isArray(rec && rec.platforms) ? rec.platforms.slice() : [],
        avatar: isSafeAvatarUrl(av) ? av : ''
      });
      return persist().then(function (ok) {
        const last = entries[entries.length - 1];
        if (ok && openState) { renderList(); status('已新增「' + (last ? (last.real + ' / @' + last.net) : '') + '」'); }
        return ok;
      });
    },
    removeEntry: function (real) {
      syncIfStale();
      entries = entries.filter(function (e) { return e.real !== real; });
      return persist().then(function (ok) {
        if (ok && openState) { renderList(); status('已删除「' + real + '」的全部网名'); }
        return ok;
      });
    },
    removeAlias: function (real, net) {
      syncIfStale();
      const r = String(real || '').trim();
      const n = String(net || '').replace(/^@/, '').trim();
      entries = entries.filter(function (e) { return !(e.real === r && e.net === n); });
      return persist().then(function (ok) {
        if (ok && openState) { renderList(); status('已删除「' + r + ' / @' + n + '」'); }
        return ok;
      });
    },
    compress: compressFile,
    refresh: function () { loadEntries(); renderList(); },
    destroy: function () {
      if (destroyed) return;
      destroyed = true;
      stopPoll();
      try { if (themeObs) themeObs.disconnect(); } catch (e) {}
      while (eventDisposers.length) {
        try { eventDisposers.pop()(); } catch (e) {}
      }
      try { if (keydownHandler) D.removeEventListener('keydown', keydownHandler); } catch (e) {}
      try { if (viewportHandler) W.removeEventListener('resize', viewportHandler); } catch (e) {}
      try {
        if (viewportHandler && W.visualViewport) {
          W.visualViewport.removeEventListener('resize', viewportHandler);
          W.visualViewport.removeEventListener('scroll', viewportHandler);
        }
      } catch (e) {}
      try { if (pagehideHandler) W.removeEventListener('pagehide', pagehideHandler); } catch (e) {}
      try { if (panel) panel.remove(); } catch (e) {}
      try { if (launcher) launcher.remove(); } catch (e) {}
      try {
        const st = D.getElementById(STYLE_ID);
        if (st) st.remove();
      } catch (e) {}
      panel = null;
      launcher = null;
      openState = false;
      try { if (W[MOUNT_KEY] === publicApi) delete W[MOUNT_KEY]; } catch (e) {}
      try { if (window[MOUNT_KEY] === publicApi) delete window[MOUNT_KEY]; } catch (e) {}
    }
  };

  try { W[MOUNT_KEY] = publicApi; } catch (e) {}
  try { window[MOUNT_KEY] = publicApi; } catch (e) {}

  if (D.readyState === 'loading') {
    D.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
