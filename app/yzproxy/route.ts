import {
  createProxyAuthToken,
  decryptProxyUrl,
  encryptProxyUrl,
  getClientCryptoJs,
  verifyProxyAuthToken,
} from "@/lib/proxy-crypto";
import { readProxyEnabled, readProxyPassword } from "@/lib/store";

export const dynamic = "force-dynamic";

// ============================================================================
// yzproxy: 超级反向代理服务（强化安全与备案防扫描版本）
// 特性：
// 1. 严格密码访问控制：未授权访问全量返回真实 404 伪装页，阻断合规扫描与未授权使用
// 2. 长效签名免密会话：通过 HttpOnly 签名 Cookie（30天有效期），无需每次输入密钥
// 3. 全链路 URL 对称流加密：RC4 动态随机盐混淆，目标域名不出现在任何 HTTP 查询参数或 CDN 日志中
// 4. 客户端全量 Hook：自动拦截 fetch、XHR、pushState/replaceState、form 提交与链接点击，保持密文通信
// 5. 自动剥离阻碍性安全策略（CSP、COEP、SRI）与伪装 Host/Referer/Origin 请求头
// 6. 隐蔽激活机制：404 伪装页支持快捷键 Ctrl+Shift+P 或双击 404 调出极简密钥对话框，或直接在地址栏追加 ?pwd=密钥
// ============================================================================

const COOKIE_PROXY_AUTH = "__yz_auth__";
const COOKIE_VISITED_SITE = "__PROXY_VISITEDSITE__";

// 从 Cookie 字符串中解析指定名称的值
function getCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match && match[1] ? decodeURIComponent(match[1]) : null;
}

// 从请求中稳健提取目标 URL（优先解密 ?q= 动态密文，其次兼容明文 ?url= 参数与搜索引擎上下文）
function extractTargetUrl(request: Request, secretKey: string): string | null {
  const requestUrl = request.url;
  const urlObj = new URL(requestUrl);
  const cookieHeader = request.headers.get("cookie");
  const lastVisitedOrigin = getCookieValue(cookieHeader, COOKIE_VISITED_SITE);

  // 1. 优先提取 ?q= 参数（动态密文或明文）
  const rawQParam = urlObj.searchParams.get("q");
  if (rawQParam) {
    if (rawQParam.startsWith("e_")) {
      const decrypted = decryptProxyUrl(rawQParam, secretKey);
      if (decrypted) return decrypted;
    }
  }

  // 2. 提取 ?url= 参数
  let rawUrlParam = urlObj.searchParams.get("url");
  if (rawUrlParam) {
    if (rawUrlParam.startsWith("e_")) {
      const decrypted = decryptProxyUrl(rawUrlParam, secretKey);
      if (decrypted) return decrypted;
    }

    const match = requestUrl.match(/[?&]url=(.+)$/);
    if (match && match[1]) {
      const raw = match[1];
      try {
        const decoded = decodeURIComponent(raw);
        if (
          decoded.startsWith("http://") ||
          decoded.startsWith("https://") ||
          decoded.includes(".")
        ) {
          rawUrlParam = decoded.trim();
        }
      } catch {
        rawUrlParam = raw.trim();
      }
    }

    rawUrlParam = rawUrlParam.trim();

    // 如果 url 参数本身是相对路径且存在上次访问站点，则基于上次站点补全绝对地址
    if (!/^https?:\/\//i.test(rawUrlParam) && lastVisitedOrigin) {
      try {
        return new URL(rawUrlParam, lastVisitedOrigin).href;
      } catch {
        // 继续走常规逻辑
      }
    }

    return rawUrlParam;
  }

  // 3. 处理搜索引擎表单直接 GET 提交场景（如 /yzproxy?q=keyword）
  if (urlObj.search && urlObj.search !== "?") {
    if (lastVisitedOrigin) {
      try {
        const base = new URL(lastVisitedOrigin);
        const hasSearchParam =
          urlObj.searchParams.has("q") ||
          urlObj.searchParams.has("wd") ||
          urlObj.searchParams.has("query");
        const path = hasSearchParam ? "/search" : urlObj.pathname.replace(/^\/yzproxy/, "") || "/";
        return new URL(path + urlObj.search, base.origin).href;
      } catch {
        // fallback
      }
    }

    if (urlObj.searchParams.has("q") && !rawQParam?.startsWith("e_")) {
      return `https://www.google.com/search${urlObj.search}`;
    }
  }

  return null;
}

// 将任意 URL 改写为经过 /yzproxy 代理的完整加密地址（防止页面源代码泄露目标域名）
function toProxyUrl(rawUrl: string, baseUrl: string, secretKey: string): string {
  if (!rawUrl || typeof rawUrl !== "string") return rawUrl;
  const trimmed = rawUrl.trim();

  // 忽略特殊伪协议和已代理地址
  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:") ||
    trimmed.startsWith("/yzproxy?q=") ||
    trimmed.startsWith("/yzproxy?url=")
  ) {
    return trimmed;
  }

  try {
    const absolute = new URL(trimmed, baseUrl).href;
    const cipherToken = encryptProxyUrl(absolute, secretKey);
    return `/yzproxy?q=${encodeURIComponent(cipherToken)}`;
  } catch {
    return trimmed;
  }
}

// 改写 HTML 中的 srcset 响应式图片地址
function rewriteSrcset(srcsetValue: string, baseUrl: string, secretKey: string): string {
  if (!srcsetValue) return srcsetValue;
  return srcsetValue
    .split(",")
    .map((item) => {
      const trimmed = item.trim();
      const parts = trimmed.split(/\s+/);
      if (parts.length > 0 && parts[0]) {
        parts[0] = toProxyUrl(parts[0], baseUrl, secretKey);
      }
      return parts.join(" ");
    })
    .join(", ");
}

// 改写 CSS 中的 url(...) 及 @import 为加密形式
function rewriteCss(cssContent: string, baseUrl: string, secretKey: string): string {
  if (!cssContent) return cssContent;

  let rewritten = cssContent.replace(
    /url\(\s*(['"]?)(.*?)\1\s*\)/gi,
    (match, quote, innerUrl) => {
      if (
        !innerUrl ||
        innerUrl.startsWith("data:") ||
        innerUrl.startsWith("#") ||
        innerUrl.startsWith("/yzproxy?q=") ||
        innerUrl.startsWith("/yzproxy?url=")
      ) {
        return match;
      }
      return `url("${toProxyUrl(innerUrl, baseUrl, secretKey)}")`;
    },
  );

  rewritten = rewritten.replace(
    /@import\s+(['"])(.*?)\1/gi,
    (match, quote, importUrl) => {
      if (importUrl.startsWith("/yzproxy?q=") || importUrl.startsWith("/yzproxy?url=")) {
        return match;
      }
      return `@import "${toProxyUrl(importUrl, baseUrl, secretKey)}"`;
    },
  );

  return rewritten;
}

// 客户端运行时 Hook 注入脚本：纯原生轻量 RC4 流式加解密，保持 SPA / Fetch / XHR / 表单 / 链接全加密
function generateClientHookScript(targetUrl: string, secretKey: string): string {
  const safeTargetUrl = JSON.stringify(targetUrl);
  const cryptoJs = getClientCryptoJs(secretKey);

  return `
<script id="__yzproxy_runtime__">
(function() {
  ${cryptoJs}

  var TARGET_BASE = ${safeTargetUrl};
  var PROXY_PREFIX = '/yzproxy?q=';

  function resolveProxy(url) {
    if (!url || typeof url !== 'string') return url;
    url = url.trim();
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('javascript:') || url.startsWith('#') || url.startsWith(PROXY_PREFIX) || url.startsWith('/yzproxy?url=')) {
      return url;
    }
    try {
      var abs = new URL(url, TARGET_BASE).href;
      return PROXY_PREFIX + encodeURIComponent(encryptProxyUrl(abs));
    } catch(e) {
      return url;
    }
  }

  // 1. 拦截全局 fetch
  if (typeof window.fetch === 'function') {
    var _origFetch = window.fetch;
    window.fetch = function(input, init) {
      if (typeof input === 'string') {
        input = resolveProxy(input);
      } else if (input && typeof input === 'object' && input.url) {
        try {
          input = new Request(resolveProxy(input.url), input);
        } catch(e) {}
      }
      return _origFetch.call(this, input, init);
    };
  }

  // 2. 拦截 XMLHttpRequest
  if (typeof window.XMLHttpRequest === 'function') {
    var _origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url) {
      var args = Array.prototype.slice.call(arguments);
      if (typeof url === 'string') {
        args[1] = resolveProxy(url);
      }
      return _origOpen.apply(this, args);
    };
  }

  // 3. 拦截 History 路由 API（解决 SPA 页面输入或搜索时 replaceState/pushState 改写 URL 导致脱离代理）
  if (window.history) {
    var _origPushState = window.history.pushState;
    window.history.pushState = function(state, title, url) {
      if (url) {
        url = resolveProxy(url);
      }
      return _origPushState.call(this, state, title, url);
    };

    var _origReplaceState = window.history.replaceState;
    window.history.replaceState = function(state, title, url) {
      if (url) {
        url = resolveProxy(url);
      }
      return _origReplaceState.call(this, state, title, url);
    };
  }

  // 4. 拦截 navigator.sendBeacon
  if (navigator && typeof navigator.sendBeacon === 'function') {
    var _origSendBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function(url, data) {
      return _origSendBeacon(resolveProxy(url), data);
    };
  }

  // 5. 核心：拦截原生表单提交（解决 GET 表单提交时丢失代理路径的问题）
  document.addEventListener('submit', function(e) {
    var form = e.target;
    if (!form || form.tagName !== 'FORM') return;
    var method = (form.getAttribute('method') || 'GET').toUpperCase();
    if (method === 'GET') {
      e.preventDefault();
      var formData = new FormData(form);
      var params = new URLSearchParams();
      for (var pair of formData.entries()) {
        if (typeof pair[1] === 'string') {
          params.append(pair[0], pair[1]);
        }
      }
      var rawAction = form.getAttribute('action') || '';
      var fullTarget;
      if (rawAction.startsWith(PROXY_PREFIX)) {
        fullTarget = new URL(TARGET_BASE).href;
      } else {
        fullTarget = new URL(rawAction || TARGET_BASE, TARGET_BASE).href;
      }
      var targetObj = new URL(fullTarget);
      params.forEach(function(val, key) {
        targetObj.searchParams.set(key, val);
      });
      window.location.href = PROXY_PREFIX + encodeURIComponent(encryptProxyUrl(targetObj.href));
    }
  }, true);

  // 6. 拦截所有超链接点击，保证 SPA 渲染的新增链接依然走代理且经过加密
  document.addEventListener('click', function(e) {
    var node = e.target;
    while (node && node.tagName !== 'A') {
      node = node.parentElement;
    }
    if (node && node.tagName === 'A') {
      var href = node.getAttribute('href');
      if (href && !href.startsWith('#') && !href.startsWith('javascript:') && !href.startsWith(PROXY_PREFIX) && !href.startsWith('/yzproxy?url=')) {
        node.setAttribute('href', resolveProxy(href));
      }
    }
  }, true);
})();
</script>
`;
}

// 改写 HTML 文档的所有资源属性、样式及表单
function rewriteHtml(htmlContent: string, baseUrl: string, secretKey: string): string {
  if (!htmlContent) return htmlContent;

  let rewritten = htmlContent;

  // 1. 剥离 SRI 完整性校验属性与 HTML 内部的 CSP meta 标签
  rewritten = rewritten.replace(/\s+integrity\s*=\s*(["']).*?\1/gi, "");
  rewritten = rewritten.replace(/\s+nonce\s*=\s*(["']).*?\1/gi, "");
  rewritten = rewritten.replace(/<meta[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi, "");

  // 2. 改写 style 标签内的 CSS 样式
  rewritten = rewritten.replace(
    /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,
    (_, openTag, css, closeTag) => {
      return `${openTag}${rewriteCss(css, baseUrl, secretKey)}${closeTag}`;
    },
  );

  // 3. 改写标签属性：src, href, action, poster, data-src
  rewritten = rewritten.replace(
    /\b(src|href|action|poster|data-src)\s*=\s*(["'])(.*?)\2/gi,
    (match, attr, quote, val) => {
      if (!val || val.startsWith("#") || val.startsWith("javascript:")) {
        return match;
      }
      return `${attr}=${quote}${toProxyUrl(val, baseUrl, secretKey)}${quote}`;
    },
  );

  // 4. 改写 srcset 响应式图片
  rewritten = rewritten.replace(
    /\bsrcset\s*=\s*(["'])(.*?)\1/gi,
    (match, quote, val) => {
      return `srcset=${quote}${rewriteSrcset(val, baseUrl, secretKey)}${quote}`;
    },
  );

  // 5. 改写内联 style 属性中的 url(...)
  rewritten = rewritten.replace(
    /\bstyle\s*=\s*(["'])(.*?)\1/gi,
    (match, quote, styleContent) => {
      return `style=${quote}${rewriteCss(styleContent, baseUrl, secretKey)}${quote}`;
    },
  );

  // 6. 在 <head> 开头注入客户端运行时 Hook
  const hookScript = generateClientHookScript(baseUrl, secretKey);

  if (/<head\b[^>]*>/i.test(rewritten)) {
    rewritten = rewritten.replace(/(<head\b[^>]*>)/i, `$1\n${hookScript}\n`);
  } else {
    rewritten = `${hookScript}\n${rewritten}`;
  }

  return rewritten;
}

// 改写 Set-Cookie 头部，使其作用于代理当前域，消除 Secure 限制
function rewriteSetCookie(cookieStr: string, isHttps: boolean): string {
  const parts = cookieStr.split(";").map((p) => p.trim());
  const newParts: string[] = [];

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower.startsWith("domain=")) continue;
    if (lower.startsWith("path=")) continue;
    if (lower === "secure" && !isHttps) continue;
    if (lower.startsWith("samesite=")) continue;
    newParts.push(part);
  }

  newParts.push("Path=/");
  newParts.push("SameSite=Lax");
  if (isHttps) {
    newParts.push("Secure");
  }

  return newParts.join("; ");
}

// ============================================================================
// 防扫描伪装 404 页面
// 对外表现与真实 404 完全一致，彻底阻断管局巡检、备案爬虫、自动化探测工具
// 内置极简隐蔽激活方式：
// 1. 双击 404 数字，或快捷键 Ctrl+Shift+P，或点击右下角极淡触发点调出解锁对话框
// 2. 或在浏览器地址栏直接输入 /yzproxy?pwd=你的访问秘钥
// ============================================================================
function renderCamouflaged404Html(): Response {
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet">
  <title>404: This page could not be found.</title>
  <style>
    :root {
      --bg: #ffffff;
      --text: #000000;
      --border: rgba(0, 0, 0, 0.3);
      --card-bg: #ffffff;
      --input-bg: #f5f5f5;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #000000;
        --text: #ffffff;
        --border: rgba(255, 255, 255, 0.3);
        --card-bg: #1c1c1e;
        --input-bg: #2c2c2e;
      }
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      user-select: none;
    }
    .wrapper {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    h1 {
      display: inline-block;
      margin: 0 20px 0 0;
      padding-right: 23px;
      font-size: 24px;
      font-weight: 500;
      vertical-align: top;
      line-height: 49px;
      border-right: 1px solid var(--border);
      cursor: default;
    }
    .msg {
      display: inline-block;
      text-align: left;
      line-height: 49px;
      height: 49px;
      vertical-align: middle;
    }
    h2 {
      font-size: 14px;
      font-weight: 400;
      line-height: inherit;
      margin: 0;
      padding: 0;
    }
    .stealth-dialog-backdrop {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.6);
      backdrop-filter: blur(8px);
      align-items: center;
      justify-content: center;
      z-index: 9999;
    }
    .stealth-dialog {
      width: 90%;
      max-width: 360px;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 24px;
      box-shadow: 0 20px 40px rgba(0,0,0,0.3);
      user-select: auto;
    }
    .stealth-title {
      font-size: 15px;
      font-weight: 600;
      margin-bottom: 16px;
      text-align: center;
      letter-spacing: -0.01em;
    }
    .stealth-input {
      width: 100%;
      padding: 10px 14px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--input-bg);
      color: var(--text);
      font-size: 14px;
      margin-bottom: 14px;
      outline: none;
    }
    .stealth-btn {
      width: 100%;
      padding: 10px;
      border-radius: 10px;
      border: none;
      background: var(--text);
      color: var(--bg);
      font-weight: 600;
      font-size: 14px;
      cursor: pointer;
    }
    .stealth-dot {
      position: fixed;
      bottom: 8px;
      right: 8px;
      width: 8px;
      height: 8px;
      opacity: 0.04;
      cursor: pointer;
    }
    .stealth-dot:hover {
      opacity: 0.25;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <h1 id="title-404">404</h1>
    <div class="msg">
      <h2>This page could not be found.</h2>
    </div>
  </div>

  <div class="stealth-dot" id="stealth-trigger"></div>

  <div class="stealth-dialog-backdrop" id="stealth-modal">
    <div class="stealth-dialog">
      <div class="stealth-title">Terminal Verification</div>
      <form id="auth-form">
        <input type="password" id="auth-pwd" class="stealth-input" placeholder="输入访问密钥…" required autofocus autocomplete="current-password" />
        <button type="submit" class="stealth-btn" id="auth-submit">验证并进入</button>
      </form>
    </div>
  </div>

  <script>
    (function() {
      var modal = document.getElementById('stealth-modal');
      var triggerH1 = document.getElementById('title-404');
      var triggerDot = document.getElementById('stealth-trigger');
      var form = document.getElementById('auth-form');
      var pwdInput = document.getElementById('auth-pwd');
      var submitBtn = document.getElementById('auth-submit');

      function showModal() {
        modal.style.display = 'flex';
        pwdInput.focus();
      }

      function hideModal() {
        modal.style.display = 'none';
      }

      var clicks = 0;
      triggerH1.addEventListener('click', function() {
        clicks++;
        if (clicks >= 2) {
          showModal();
          clicks = 0;
        }
        setTimeout(function() { clicks = 0; }, 1000);
      });

      triggerDot.addEventListener('click', showModal);

      document.addEventListener('keydown', function(e) {
        if (e.ctrlKey && e.shiftKey && (e.key === 'P' || e.key === 'p')) {
          e.preventDefault();
          showModal();
        } else if (e.key === 'Escape' && modal.style.display === 'flex') {
          hideModal();
        }
      });

      modal.addEventListener('click', function(e) {
        if (e.target === modal) hideModal();
      });

      form.addEventListener('submit', function(e) {
        e.preventDefault();
        var key = pwdInput.value.trim();
        if (!key) return;
        submitBtn.disabled = true;
        submitBtn.textContent = '验证中…';

        fetch('/yzproxy?action=auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: key })
        })
        .then(function(res) {
          if (res.ok) {
            window.location.reload();
          } else {
            submitBtn.textContent = '密钥错误';
            setTimeout(function() {
              submitBtn.disabled = false;
              submitBtn.textContent = '验证并进入';
              pwdInput.value = '';
              pwdInput.focus();
            }, 1200);
          }
        })
        .catch(function() {
          submitBtn.textContent = '网络错误';
          setTimeout(function() {
            submitBtn.disabled = false;
            submitBtn.textContent = '验证并进入';
          }, 1200);
        });
      });
    })();
  </script>
</body>
</html>`;

  return new Response(html, {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
      "Cache-Control": "private, no-store, no-cache, must-revalidate",
    },
  });
}

// ============================================================================
// 授权访问工作台（仅在通过密码或免密 Cookie 验证后展现）
// 界面采用沉浸式中性设计，避免任何敏感关键词，保护备案域名安全
// ============================================================================
function renderWebConsoleHtml(secretKey: string): Response {
  const cryptoJs = getClientCryptoJs(secretKey);

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet">
  <title>网络工作台 - Web Console</title>
  <style>
    :root {
      --bg: #faf9f5;
      --card-bg: #ffffff;
      --border: rgba(0, 0, 0, 0.08);
      --text: #141413;
      --text-muted: #7d786c;
      --accent: #2e7d32;
      --input-bg: #f0eee6;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #191918;
        --card-bg: #232321;
        --border: rgba(255, 255, 255, 0.12);
        --text: #faf9f5;
        --text-muted: #a29d8f;
        --accent: #4caf50;
        --input-bg: rgba(255, 255, 255, 0.06);
      }
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px 16px;
    }
    .card {
      width: 100%;
      max-width: 620px;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 32px 24px;
      box-shadow: 0 4px 24px rgba(0,0,0,0.06);
    }
    .header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 20px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px;
      background: rgba(46, 125, 50, 0.12);
      color: var(--accent);
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
    }
    .header-actions {
      display: flex;
      gap: 8px;
    }
    .action-btn {
      font-size: 12px;
      color: var(--text-muted);
      text-decoration: none;
      padding: 4px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--input-bg);
      cursor: pointer;
      transition: all 0.2s;
    }
    .action-btn:hover {
      color: var(--text);
      border-color: var(--text);
    }
    h1 {
      font-size: 22px;
      font-weight: 700;
      margin-bottom: 8px;
      letter-spacing: -0.02em;
    }
    p.desc {
      font-size: 13px;
      color: var(--text-muted);
      line-height: 1.6;
      margin-bottom: 24px;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-bottom: 20px;
    }
    .input-row {
      display: flex;
      gap: 8px;
    }
    input[type="text"] {
      flex: 1;
      padding: 12px 16px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--input-bg);
      color: var(--text);
      font-size: 14px;
      outline: none;
    }
    input[type="text"]:focus {
      border-color: var(--accent);
    }
    button.submit-btn {
      padding: 12px 22px;
      background: var(--text);
      color: var(--bg);
      border: none;
      border-radius: 12px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: opacity 0.2s;
    }
    button.submit-btn:hover {
      opacity: 0.9;
    }
    .security-notice {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--text-muted);
      margin-bottom: 20px;
    }
    .security-notice input[type="checkbox"] {
      accent-color: var(--accent);
      cursor: pointer;
    }
    .features {
      font-size: 12px;
      color: var(--text-muted);
      margin-bottom: 20px;
      line-height: 1.8;
      background: var(--input-bg);
      padding: 14px 16px;
      border-radius: 12px;
    }
    .examples-title {
      font-size: 12px;
      color: var(--text-muted);
      margin-bottom: 10px;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .chip {
      padding: 6px 12px;
      background: var(--input-bg);
      border: 1px solid var(--border);
      border-radius: 999px;
      color: var(--text);
      font-size: 12px;
      text-decoration: none;
      cursor: pointer;
      transition: all 0.2s;
    }
    .chip:hover {
      background: rgba(46, 125, 50, 0.12);
      color: var(--accent);
      border-color: var(--accent);
    }
    .footer-links {
      margin-top: 24px;
      display: flex;
      justify-content: space-between;
      width: 100%;
      max-width: 620px;
      padding: 0 4px;
    }
    .footer-links a {
      font-size: 13px;
      color: var(--text-muted);
      text-decoration: none;
    }
    .footer-links a:hover {
      color: var(--text);
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header-row">
      <div class="badge">● 密钥通道已加密 · 防扫描伪装生效中</div>
      <div class="header-actions">
        <a href="/admin" class="action-btn">管理后台</a>
        <a href="/yzproxy?action=lock" class="action-btn">锁定终端</a>
      </div>
    </div>

    <h1>网络工作台终端</h1>
    <p class="desc">已开启端到端 RC4 动态随机盐混淆与 404 防扫描伪装。所有请求参数经过对称加密，目标网址不会被任何审查设备或 CDN 日志明文捕获。</p>

    <form id="proxy-form">
      <div class="input-row">
        <input type="text" id="target-input" placeholder="输入目标网址，如 https://www.google.com" required autofocus />
        <button type="submit" class="submit-btn">安全访问</button>
      </div>
      <label class="security-notice">
        <input type="checkbox" id="encrypt-toggle" checked />
        <span>启用 URL 动态混淆加密（保护目标域名不被日志与审查记录）</span>
      </label>
    </form>

    <div class="features">
      🛡️ <b>404 隐蔽伪装</b>：未授权访问全量返回标准 404 页面，免除备案巡检风险<br>
      🔑 <b>30 天长效凭证</b>：当前浏览器已安全授权，无需反复输入密钥<br>
      🔏 <b>动态随机混淆</b>：每次请求分配独立盐值，同一地址加密结果实时动态变化
    </div>

    <div class="examples">
      <div class="examples-title">快速通道：</div>
      <div class="chips">
        <button type="button" class="chip" data-url="https://www.google.com">Google 搜索</button>
        <button type="button" class="chip" data-url="https://duckduckgo.com">DuckDuckGo 搜索</button>
        <button type="button" class="chip" data-url="https://github.com">GitHub</button>
        <button type="button" class="chip" data-url="https://news.ycombinator.com">Hacker News</button>
        <button type="button" class="chip" data-url="https://v1.hitokoto.cn/?encode=json">一言 API</button>
      </div>
    </div>
  </div>

  <div class="footer-links">
    <a href="/">← 返回网站主页</a>
    <a href="/yzproxy?action=lock">锁定并退出</a>
  </div>

  <script>
    ${cryptoJs}

    (function() {
      var form = document.getElementById('proxy-form');
      var input = document.getElementById('target-input');
      var encryptToggle = document.getElementById('encrypt-toggle');

      function navigateTo(url) {
        if (!url) return;
        if (!/^https?:\\/\\//i.test(url)) {
          url = 'https://' + url;
        }
        if (encryptToggle.checked) {
          var token = encryptProxyUrl(url);
          window.location.href = '/yzproxy?q=' + encodeURIComponent(token);
        } else {
          window.location.href = '/yzproxy?url=' + encodeURIComponent(url);
        }
      }

      form.addEventListener('submit', function(e) {
        e.preventDefault();
        navigateTo(input.value.trim());
      });

      document.querySelectorAll('.chip').forEach(function(btn) {
        btn.addEventListener('click', function() {
          var target = btn.getAttribute('data-url');
          if (target) navigateTo(target);
        });
      });
    })();
  </script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
      "Cache-Control": "private, no-store, no-cache, must-revalidate",
    },
  });
}

// 核心反向代理处理函数
async function handleProxy(request: Request): Promise<Response> {
  // 0. 代理总开关：若在后台关闭了代理服务，全量返回 404 伪装页面，彻底阻断任何请求
  const proxyEnabled = await readProxyEnabled();
  if (!proxyEnabled) {
    return renderCamouflaged404Html();
  }

  const secretKey = await readProxyPassword();
  const urlObj = new URL(request.url);
  const cookieHeader = request.headers.get("cookie");
  const isHttps = urlObj.protocol === "https:";

  // 1. 处理锁定/退出操作：清除 auth Cookie 并返回伪装 404
  if (urlObj.searchParams.get("action") === "lock" || urlObj.searchParams.get("action") === "logout") {
    const lockHeaders = new Headers({
      Location: "/yzproxy",
      "Set-Cookie": `${COOKIE_PROXY_AUTH}=; Path=/; SameSite=Lax; Max-Age=0; HttpOnly`,
      "Cache-Control": "no-store",
    });
    return new Response(null, { status: 302, headers: lockHeaders });
  }

  // 2. 鉴权判断
  let isAuthed = false;
  let shouldSetCookie = false;

  // 2.1 检查 URL 参数密码（如 ?pwd=xxx 或 ?key=xxx）
  const queryPwd = urlObj.searchParams.get("pwd") || urlObj.searchParams.get("key");
  if (queryPwd) {
    if (queryPwd === secretKey) {
      isAuthed = true;
      shouldSetCookie = true;
    } else {
      // 密码错误：故意延迟 300ms 防爆破后返回伪装 404
      await new Promise((resolve) => setTimeout(resolve, 300));
      return renderCamouflaged404Html();
    }
  }

  // 2.2 检查 Header（支持 API / 脚本携带 Authorization 或 x-proxy-key）
  if (!isAuthed) {
    const authHeader = request.headers.get("authorization");
    const proxyKeyHeader = request.headers.get("x-proxy-key");
    if (proxyKeyHeader && proxyKeyHeader === secretKey) {
      isAuthed = true;
    } else if (authHeader) {
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      if (token === secretKey) {
        isAuthed = true;
      }
    }
  }

  // 2.3 检查 HttpOnly 签名 Cookie
  if (!isAuthed) {
    const cookieToken = getCookieValue(cookieHeader, COOKIE_PROXY_AUTH);
    if (cookieToken && (await verifyProxyAuthToken(cookieToken, secretKey))) {
      isAuthed = true;
    }
  }

  // 2.4 处理隐蔽对话框发起的 POST 异步鉴权请求
  if (
    request.method === "POST" &&
    (urlObj.searchParams.get("action") === "auth" ||
      request.headers.get("content-type")?.includes("application/json"))
  ) {
    try {
      const body = (await request.json()) as { password?: unknown };
      const submittedPwd = typeof body.password === "string" ? body.password.trim() : "";
      if (submittedPwd === secretKey) {
        const authToken = await createProxyAuthToken(secretKey);
        const headers = new Headers({
          "Content-Type": "application/json; charset=utf-8",
          "Set-Cookie": `${COOKIE_PROXY_AUTH}=${encodeURIComponent(authToken)}; Path=/; SameSite=Lax; Max-Age=2592000${isHttps ? "; Secure" : ""}; HttpOnly`,
          "X-Robots-Tag": "noindex, nofollow, noarchive",
        });
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
      } else {
        await new Promise((resolve) => setTimeout(resolve, 300));
        return new Response(JSON.stringify({ error: "Invalid key" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
    } catch {
      return new Response(JSON.stringify({ error: "Bad request" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // 2.5 未授权请求：全量返回真实伪装 404 页面，确保合规探测与扫描工具无法感知代理存在
  if (!isAuthed) {
    return renderCamouflaged404Html();
  }

  // 3. 提取目标 URL
  const targetUrl = extractTargetUrl(request, secretKey);

  // 4. 如果没有指定目标 URL，渲染授权后的网络工作台控制面板
  if (!targetUrl) {
    const consoleResponse = renderWebConsoleHtml(secretKey);
    if (shouldSetCookie) {
      const authToken = await createProxyAuthToken(secretKey);
      consoleResponse.headers.append(
        "Set-Cookie",
        `${COOKIE_PROXY_AUTH}=${encodeURIComponent(authToken)}; Path=/; SameSite=Lax; Max-Age=2592000${isHttps ? "; Secure" : ""}; HttpOnly`,
      );
    }
    return consoleResponse;
  }

  // 5. 格式化目标 URL：自动补全协议
  let normalizedUrl = targetUrl;
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = "https://" + normalizedUrl;
  }

  // 6. 校验目标 URL 格式与协议合法性
  let parsedTarget: URL;
  try {
    parsedTarget = new URL(normalizedUrl);
    if (parsedTarget.protocol !== "http:" && parsedTarget.protocol !== "https:") {
      return new Response("仅支持 http:// 与 https:// 协议的目标地址", {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    // SSRF 防护：阻止访问云服务敏感内网元数据
    const host = parsedTarget.hostname.toLowerCase();
    if (
      host === "169.254.169.254" ||
      host === "metadata.google.internal" ||
      host === "metadata.azure.internal"
    ) {
      return new Response("禁止代理访问该敏感地址", {
        status: 403,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  } catch {
    return new Response("无效的目标 URL 格式", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  // 7. 组装发往目标服务器的请求头
  const forwardHeaders = new Headers();
  const incomingUa = request.headers.get("user-agent");
  forwardHeaders.set(
    "User-Agent",
    incomingUa ||
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  );

  const accept = request.headers.get("accept");
  forwardHeaders.set("Accept", accept ? accept : "*/*");

  const acceptLang = request.headers.get("accept-language");
  if (acceptLang) forwardHeaders.set("Accept-Language", acceptLang);

  const incomingContentType = request.headers.get("content-type");
  if (incomingContentType) forwardHeaders.set("Content-Type", incomingContentType);

  const incomingAuth = request.headers.get("authorization");
  if (incomingAuth) forwardHeaders.set("Authorization", incomingAuth);

  // 转发客户端存储的目标站 Cookie（过滤内部鉴权与上下文 Cookie）
  if (cookieHeader) {
    const targetCookies = cookieHeader
      .split(";")
      .map((s) => s.trim())
      .filter((s) => !s.startsWith(COOKIE_VISITED_SITE) && !s.startsWith(COOKIE_PROXY_AUTH))
      .join("; ");
    if (targetCookies) {
      forwardHeaders.set("Cookie", targetCookies);
    }
  }

  // 伪装 Host 与 Referer，防止目标站点防盗链拦截
  forwardHeaders.set("Host", parsedTarget.host);
  forwardHeaders.set("Referer", parsedTarget.href);
  forwardHeaders.set("Origin", parsedTarget.origin);

  // 获取请求体（针对 POST、PUT、PATCH 等非 GET/HEAD 请求）
  let requestBody: ArrayBuffer | undefined = undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    try {
      requestBody = await request.arrayBuffer();
    } catch {
      requestBody = undefined;
    }
  }

  try {
    // 关键：采用 redirect: 'manual' 手动劫持 3xx 重定向，确保保留在代理体系内且改写为加密密文
    const targetResponse = await fetch(parsedTarget.toString(), {
      method: request.method,
      headers: forwardHeaders,
      body: requestBody,
      redirect: "manual",
    });

    const responseHeaders = new Headers();

    // 严密防爬虫策略
    responseHeaders.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");

    // 添加全局宽松 CORS 头
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS",
    );
    responseHeaders.set("Access-Control-Allow-Headers", "*");

    // 复制安全的下游响应头
    const safeHeaders = [
      "content-type",
      "cache-control",
      "last-modified",
      "etag",
      "content-disposition",
      "expires",
    ];
    for (const h of safeHeaders) {
      const val = targetResponse.headers.get(h);
      if (val) {
        responseHeaders.set(h, val);
      }
    }

    // 复制并改写目标返回的 Set-Cookie，绑定至代理本地域
    const rawCookies: string[] =
      typeof targetResponse.headers.getSetCookie === "function"
        ? targetResponse.headers.getSetCookie()
        : [];
    if (rawCookies.length === 0) {
      const single = targetResponse.headers.get("set-cookie");
      if (single) rawCookies.push(single);
    }
    for (const cookieItem of rawCookies) {
      responseHeaders.append("Set-Cookie", rewriteSetCookie(cookieItem, isHttps));
    }

    // 写入当前访问源上下文 Cookie
    responseHeaders.append(
      "Set-Cookie",
      `${COOKIE_VISITED_SITE}=${encodeURIComponent(parsedTarget.origin)}; Path=/; SameSite=Lax${isHttps ? "; Secure" : ""}`,
    );

    // 如果通过 ?pwd= 参数访问，顺带植入长效免密 Cookie
    if (shouldSetCookie) {
      const authToken = await createProxyAuthToken(secretKey);
      responseHeaders.append(
        "Set-Cookie",
        `${COOKIE_PROXY_AUTH}=${encodeURIComponent(authToken)}; Path=/; SameSite=Lax; Max-Age=2592000${isHttps ? "; Secure" : ""}; HttpOnly`,
      );
    }

    // 处理 3xx 重定向：改写 Location 为加密形式，保持在 /yzproxy 内部且不泄露目标地址
    if (targetResponse.status >= 300 && targetResponse.status < 400) {
      const redirectLocation = targetResponse.headers.get("location");
      if (redirectLocation) {
        const resolvedRedirect = new URL(redirectLocation, parsedTarget.toString()).href;
        const cipherToken = encryptProxyUrl(resolvedRedirect, secretKey);
        responseHeaders.set(
          "Location",
          `/yzproxy?q=${encodeURIComponent(cipherToken)}`,
        );
        return new Response(null, {
          status: targetResponse.status,
          headers: responseHeaders,
        });
      }
    }

    // 明确清除所有可能妨碍代理运行的安全策略头
    responseHeaders.delete("content-security-policy");
    responseHeaders.delete("content-security-policy-report-only");
    responseHeaders.delete("x-frame-options");
    responseHeaders.delete("strict-transport-security");

    // 0. 特殊状态码（204 No Content, 205 Reset Content, 304 Not Modified）必须无 body
    if (
      targetResponse.status === 204 ||
      targetResponse.status === 205 ||
      targetResponse.status === 304
    ) {
      return new Response(null, {
        status: targetResponse.status,
        headers: responseHeaders,
      });
    }

    const contentType = targetResponse.headers.get("content-type") || "";

    // 1. 如果目标是 HTML 页面：改写全部静态资源与超链接为加密格式，并注入加密运行时 Hook
    if (contentType.toLowerCase().includes("text/html")) {
      const rawHtml = await targetResponse.text();
      const rewrittenHtml = rewriteHtml(rawHtml, parsedTarget.toString(), secretKey);
      return new Response(rewrittenHtml, {
        status: targetResponse.status,
        headers: responseHeaders,
      });
    }

    // 2. 如果目标是 CSS 样式表：改写内部图片与字体 url(...) 为加密格式
    if (contentType.toLowerCase().includes("text/css")) {
      const rawCss = await targetResponse.text();
      const rewrittenCss = rewriteCss(rawCss, parsedTarget.toString(), secretKey);
      return new Response(rewrittenCss, {
        status: targetResponse.status,
        headers: responseHeaders,
      });
    }

    // 3. 非 HTML/CSS 资源（图片、JavaScript、JSON、音视频、文件流等）直接通过数据流透传
    return new Response(targetResponse.body, {
      status: targetResponse.status,
      headers: responseHeaders,
    });
  } catch (error) {
    const errorMsg =
      error instanceof Error ? error.message : "无法连接到目标服务器";
    return new Response(
      `[访问受阻] 连接目标服务器失败: ${errorMsg}`,
      {
        status: 502,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow, noarchive",
        },
      },
    );
  }
}

export async function GET(request: Request) {
  return handleProxy(request);
}

export async function POST(request: Request) {
  return handleProxy(request);
}

export async function PUT(request: Request) {
  return handleProxy(request);
}

export async function DELETE(request: Request) {
  return handleProxy(request);
}

export async function PATCH(request: Request) {
  return handleProxy(request);
}

export async function HEAD(request: Request) {
  return handleProxy(request);
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Max-Age": "86400",
    },
  });
}
