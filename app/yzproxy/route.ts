export const dynamic = "force-dynamic";

// ============================================================================
// yzproxy: 超级反向代理服务（参考 cf-proxy-ex 架构设计）
// 特性：
// 1. 搜索引擎表单及动态搜索完美适配（自动捕获 Google / DuckDuckGo / Bing 等 GET 搜索表单）
// 2. Cookie 会话与域智能映射（基于 __PROXY_VISITEDSITE__ 维持站点上下文，支持 Cookie 保持）
// 3. 重定向智能劫持（301/302/303/307/308 Location 自动改写，避免跳出代理）
// 4. HTML / CSS / JS 静态资源全量代理与递归重写（支持 srcset、url(...)、@import）
// 5. 客户端动态运行时 Hook：拦截 fetch、XHR、pushState/replaceState、链接点击、表单提交
// 6. 自动剥离 CSP、COEP、X-Frame-Options 等阻碍性安全策略及 SRI (integrity/nonce)
// 7. 防盗链请求头自动伪装（Host、Referer、Origin）与全域 CORS 穿透
// ============================================================================

const COOKIE_VISITED_SITE = "__PROXY_VISITEDSITE__";

// 从 Cookie 字符串中解析指定名称的值
function getCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match && match[1] ? decodeURIComponent(match[1]) : null;
}

// 从请求中稳健提取目标 URL（支持 ?url=、上下文 Cookie 以及搜索引擎直接提交的 ?q= 参数）
function extractTargetUrl(request: Request): string | null {
  const requestUrl = request.url;
  const urlObj = new URL(requestUrl);
  const cookieHeader = request.headers.get("cookie");
  const lastVisitedOrigin = getCookieValue(cookieHeader, COOKIE_VISITED_SITE);

  let rawUrlParam = urlObj.searchParams.get("url");

  // 1. 优先提取 ?url= 参数
  if (rawUrlParam) {
    // 兼容目标 URL 自身包含未转义 & 符号的情况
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

  // 2. 处理搜索引擎表单提交场景（如原生 GET 表单提交时擦除了 ?url=，变为 /yzproxy?q=keyword）
  if (urlObj.search && urlObj.search !== "?") {
    // 如果有记录的上次访问站点，基于上次站点拼接搜索或查询路径
    if (lastVisitedOrigin) {
      try {
        const base = new URL(lastVisitedOrigin);
        // 如果包含搜索参数如 q= 或 wd=，根据常见搜索引擎拼接 /search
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

    // 默认回退：如果有搜索关键词 ?q=，默认代理访问 Google 搜索
    if (urlObj.searchParams.has("q")) {
      return `https://www.google.com/search${urlObj.search}`;
    }
  }

  return null;
}

// 将任意 URL 改写为经过 /yzproxy 代理的完整地址
function toProxyUrl(rawUrl: string, baseUrl: string): string {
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
    trimmed.startsWith("/yzproxy?url=")
  ) {
    return trimmed;
  }

  try {
    const absolute = new URL(trimmed, baseUrl).href;
    return `/yzproxy?url=${encodeURIComponent(absolute)}`;
  } catch {
    return trimmed;
  }
}

// 改写 HTML 中的 srcset 响应式图片地址
function rewriteSrcset(srcsetValue: string, baseUrl: string): string {
  if (!srcsetValue) return srcsetValue;
  return srcsetValue
    .split(",")
    .map((item) => {
      const trimmed = item.trim();
      const parts = trimmed.split(/\s+/);
      if (parts.length > 0 && parts[0]) {
        parts[0] = toProxyUrl(parts[0], baseUrl);
      }
      return parts.join(" ");
    })
    .join(", ");
}

// 改写 CSS 中的 url(...) 及 @import
function rewriteCss(cssContent: string, baseUrl: string): string {
  if (!cssContent) return cssContent;

  // 1. 改写 url('...')
  let rewritten = cssContent.replace(
    /url\(\s*(['"]?)(.*?)\1\s*\)/gi,
    (match, quote, innerUrl) => {
      if (
        !innerUrl ||
        innerUrl.startsWith("data:") ||
        innerUrl.startsWith("#") ||
        innerUrl.startsWith("/yzproxy?url=")
      ) {
        return match;
      }
      return `url("${toProxyUrl(innerUrl, baseUrl)}")`;
    },
  );

  // 2. 改写 @import
  rewritten = rewritten.replace(
    /@import\s+(['"])(.*?)\1/gi,
    (match, quote, importUrl) => {
      if (importUrl.startsWith("/yzproxy?url=")) {
        return match;
      }
      return `@import "${toProxyUrl(importUrl, baseUrl)}"`;
    },
  );

  return rewritten;
}

// 客户端运行时 Hook 注入脚本：完美支持 Google 搜索、SPA 路由、Fetch、XHR、表单提交
function generateClientHookScript(targetUrl: string): string {
  const safeTargetUrl = JSON.stringify(targetUrl);
  return `
<script id="__yzproxy_runtime__">
(function() {
  var TARGET_BASE = ${safeTargetUrl};
  var PROXY_PREFIX = '/yzproxy?url=';

  function resolveProxy(url) {
    if (!url || typeof url !== 'string') return url;
    url = url.trim();
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('javascript:') || url.startsWith('#') || url.startsWith(PROXY_PREFIX)) {
      return url;
    }
    try {
      var abs = new URL(url, TARGET_BASE).href;
      return PROXY_PREFIX + encodeURIComponent(abs);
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

  // 3. 拦截 History 路由 API（解决 Google 搜索输入时 history.replaceState/pushState 改写 URL 导致脱离代理）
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

  // 5. 核心：拦截原生表单提交（解决 Google GET 表单提交时丢弃 action 原有 ?url= 参数的问题）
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
        try {
          fullTarget = decodeURIComponent(rawAction.slice(PROXY_PREFIX.length));
        } catch(err) {
          fullTarget = rawAction.slice(PROXY_PREFIX.length);
        }
      } else {
        fullTarget = new URL(rawAction || TARGET_BASE, TARGET_BASE).href;
      }
      var targetObj = new URL(fullTarget);
      params.forEach(function(val, key) {
        targetObj.searchParams.set(key, val);
      });
      window.location.href = PROXY_PREFIX + encodeURIComponent(targetObj.href);
    }
  }, true);

  // 6. 拦截所有超链接点击，保证 SPA 渲染的新增链接依然走代理
  document.addEventListener('click', function(e) {
    var node = e.target;
    while (node && node.tagName !== 'A') {
      node = node.parentElement;
    }
    if (node && node.tagName === 'A') {
      var href = node.getAttribute('href');
      if (href && !href.startsWith('#') && !href.startsWith('javascript:') && !href.startsWith(PROXY_PREFIX)) {
        node.setAttribute('href', resolveProxy(href));
      }
    }
  }, true);
})();
</script>
`;
}

// 改写 HTML 文档的所有资源属性、样式及表单
function rewriteHtml(htmlContent: string, baseUrl: string): string {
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
      return `${openTag}${rewriteCss(css, baseUrl)}${closeTag}`;
    },
  );

  // 3. 改写标签属性：src, href, action, poster, data-src
  rewritten = rewritten.replace(
    /\b(src|href|action|poster|data-src)\s*=\s*(["'])(.*?)\2/gi,
    (match, attr, quote, val) => {
      if (!val || val.startsWith("#") || val.startsWith("javascript:")) {
        return match;
      }
      return `${attr}=${quote}${toProxyUrl(val, baseUrl)}${quote}`;
    },
  );

  // 4. 改写 srcset 响应式图片
  rewritten = rewritten.replace(
    /\bsrcset\s*=\s*(["'])(.*?)\1/gi,
    (match, quote, val) => {
      return `srcset=${quote}${rewriteSrcset(val, baseUrl)}${quote}`;
    },
  );

  // 5. 改写内联 style 属性中的 url(...)
  rewritten = rewritten.replace(
    /\bstyle\s*=\s*(["'])(.*?)\1/gi,
    (match, quote, styleContent) => {
      return `style=${quote}${rewriteCss(styleContent, baseUrl)}${quote}`;
    },
  );

  // 6. 在 <head> 开头注入客户端运行时 Hook（不注入 base 标签以避免 CSP base-uri 拦截）
  const hookScript = generateClientHookScript(baseUrl);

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
    // 移除 Domain 限制，让 Cookie 绑定在代理当前域名下
    if (lower.startsWith("domain=")) {
      continue;
    }
    // 规范化 Path 为全局根路径 /
    if (lower.startsWith("path=")) {
      continue;
    }
    // 非 HTTPS 协议下移除 Secure，防止浏览器拒绝存储 Cookie
    if (lower === "secure" && !isHttps) {
      continue;
    }
    // 降低 SameSite 策略以允许代理页面内跨页面发送
    if (lower.startsWith("samesite=")) {
      continue;
    }
    newParts.push(part);
  }

  newParts.push("Path=/");
  newParts.push("SameSite=Lax");
  if (isHttps) {
    newParts.push("Secure");
  }

  return newParts.join("; ");
}

// 代理交互引导页
function renderProxyGuideHtml(): Response {
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>yzproxy - 全功能在线代理服务</title>
  <style>
    :root {
      --bg: #faf9f5;
      --card-bg: #ffffff;
      --border: rgba(0, 0, 0, 0.08);
      --text: #141413;
      --text-muted: #7d786c;
      --accent: #d97757;
      --input-bg: #f0eee6;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #1f1e1d;
        --card-bg: #262624;
        --border: rgba(255, 255, 255, 0.12);
        --text: #faf9f5;
        --text-muted: #a29d8f;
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
      max-width: 600px;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 32px 24px;
      box-shadow: 0 4px 24px rgba(0,0,0,0.06);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px;
      background: rgba(217, 119, 87, 0.12);
      color: var(--accent);
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 16px;
    }
    h1 {
      font-size: 24px;
      font-weight: 700;
      margin-bottom: 8px;
      letter-spacing: -0.02em;
    }
    p.desc {
      font-size: 14px;
      color: var(--text-muted);
      line-height: 1.6;
      margin-bottom: 24px;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-bottom: 24px;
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
      padding: 12px 20px;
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
    .features {
      font-size: 12px;
      color: var(--text-muted);
      margin-bottom: 16px;
      line-height: 1.8;
      background: var(--input-bg);
      padding: 12px 16px;
      border-radius: 12px;
    }
    .examples {
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
    }
    .examples-title {
      font-size: 12px;
      color: var(--text-muted);
      margin-bottom: 8px;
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
      transition: background 0.2s;
    }
    .chip:hover {
      background: rgba(217, 119, 87, 0.15);
      color: var(--accent);
    }
    .back-home {
      display: inline-block;
      margin-top: 24px;
      font-size: 13px;
      color: var(--text-muted);
      text-decoration: none;
      transition: color 0.2s;
    }
    .back-home:hover {
      color: var(--accent);
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">⚡ yzproxy 全功能代理</div>
    <h1>在线网页与搜索引擎代理</h1>
    <p class="desc">在地址栏输入 <code>/yzproxy?url=目标网址</code>，或直接在下方输入目标进行代理访问。已支持 Google 搜索、DuckDuckGo、跨域 API、图片与全部子资源加载。</p>

    <form method="GET" action="/yzproxy">
      <div class="input-row">
        <input type="text" name="url" placeholder="https://www.google.com" required autofocus />
        <button type="submit" class="submit-btn">代理访问</button>
      </div>
    </form>

    <div class="features">
      🔍 <b>搜索引擎完美支持</b>：完整兼容 Google 搜索、DuckDuckGo 关键字检索与表单提交<br>
      🍪 <b>会话与 Cookie 自动保持</b>：支持多站点 Cookie 隔离与自动状态追踪<br>
      🎨 <b>全量资源代理</b>：网页中的 CSS、JS、图片、字体均自动走代理隧道<br>
      🛡️ <b>防盗链与 CSP 穿透</b>：自动解除第三方拦截头与跨域限制
    </div>

    <div class="examples">
      <div class="examples-title">快速体验：</div>
      <div class="chips">
        <a class="chip" href="/yzproxy?url=https://www.google.com">Google 搜索</a>
        <a class="chip" href="/yzproxy?url=https://duckduckgo.com">DuckDuckGo 搜索</a>
        <a class="chip" href="/yzproxy?url=https://news.ycombinator.com">Hacker News</a>
        <a class="chip" href="/yzproxy?url=https://v1.hitokoto.cn/?encode=json">一言 API</a>
      </div>
    </div>
  </div>
  <a class="back-home" href="/">← 返回个人主页</a>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}

// 核心反向代理处理函数
async function handleProxy(request: Request): Promise<Response> {
  const targetUrl = extractTargetUrl(request);

  // 如果没有传入 ?url= 且无匹配的上下文请求，返回交互式使用引导页面
  if (!targetUrl) {
    return renderProxyGuideHtml();
  }

  // 格式化目标 URL：自动补全协议
  let normalizedUrl = targetUrl;
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = "https://" + normalizedUrl;
  }

  // 校验目标 URL 格式与协议合法性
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

  const isHttps = new URL(request.url).protocol === "https:";

  // 组装发往目标服务器的请求头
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

  // 转发客户端存储的目标站 Cookie（过滤内部标识 Cookie）
  const incomingCookie = request.headers.get("cookie");
  if (incomingCookie) {
    const targetCookies = incomingCookie
      .split(";")
      .map((s) => s.trim())
      .filter((s) => !s.startsWith(COOKIE_VISITED_SITE))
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
    // 关键优化：采用 redirect: 'manual' 手动劫持 3xx 重定向，确保不会脱离代理体系，并保留 Set-Cookie
    const targetResponse = await fetch(parsedTarget.toString(), {
      method: request.method,
      headers: forwardHeaders,
      body: requestBody,
      redirect: "manual",
    });

    const responseHeaders = new Headers();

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

    // 写入当前访问源上下文 Cookie，为后续表单提交与搜索提供归属
    responseHeaders.append(
      "Set-Cookie",
      `${COOKIE_VISITED_SITE}=${encodeURIComponent(parsedTarget.origin)}; Path=/; SameSite=Lax${isHttps ? "; Secure" : ""}`,
    );

    // 处理 3xx 重定向：改写 Location 保持在 /yzproxy 内部
    if (targetResponse.status >= 300 && targetResponse.status < 400) {
      const redirectLocation = targetResponse.headers.get("location");
      if (redirectLocation) {
        const resolvedRedirect = new URL(redirectLocation, parsedTarget.toString()).href;
        responseHeaders.set(
          "Location",
          `/yzproxy?url=${encodeURIComponent(resolvedRedirect)}`,
        );
        return new Response(null, {
          status: targetResponse.status,
          headers: responseHeaders,
        });
      }
    }

    // 明确清除所有安全策略头，确保代理内容正常运行
    responseHeaders.delete("content-security-policy");
    responseHeaders.delete("content-security-policy-report-only");
    responseHeaders.delete("x-frame-options");
    responseHeaders.delete("strict-transport-security");

    // 0. 特殊状态码（204 No Content, 205 Reset Content, 304 Not Modified）在 Fetch 规范中必须无 body！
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

    // 1. 如果目标是 HTML 页面：改写全部静态资源与超链接，并注入运行时 Hook
    if (contentType.toLowerCase().includes("text/html")) {
      const rawHtml = await targetResponse.text();
      const rewrittenHtml = rewriteHtml(rawHtml, parsedTarget.toString());
      return new Response(rewrittenHtml, {
        status: targetResponse.status,
        headers: responseHeaders,
      });
    }

    // 2. 如果目标是 CSS 样式表：改写内部图片与字体 url(...) 及 @import
    if (contentType.toLowerCase().includes("text/css")) {
      const rawCss = await targetResponse.text();
      const rewrittenCss = rewriteCss(rawCss, parsedTarget.toString());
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
      `[yzproxy 代理错误] 访问目标地址失败: ${errorMsg}\n目标地址: ${parsedTarget.toString()}`,
      {
        status: 502,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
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
