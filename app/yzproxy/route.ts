export const dynamic = "force-dynamic";

// ============================================================================
// yzproxy: 高性能反向代理服务
// 支持：
// 1. HTML 全量资源（JS、CSS、图片、音视频、链接、表单）自动重写代理
// 2. CSS 文件内部 url(...) 与 @import 资源递归重写代理
// 3. 客户端 Fetch / XHR / 动态链接点击实时拦截转发 Hook
// 4. 防盗链伪装（自动适配 Host、Origin、Referer）与全域 CORS 穿透
// 5. 自动剥离 CSP 与跨域限制头，解决跨域与安全策略导致的资源加载失败
// ============================================================================

// 从请求 URL 中稳健提取目标 url 参数
function extractTargetUrl(requestUrl: string): string | null {
  const urlObj = new URL(requestUrl);
  const paramUrl = urlObj.searchParams.get("url");
  if (!paramUrl) {
    return null;
  }

  // 提取原始查询串中 url= 后面的全部内容，防止目标 URL 自身含有的 & 符号被截断
  const queryMatch = requestUrl.match(/[?&]url=(.+)$/);
  if (queryMatch && queryMatch[1]) {
    const raw = queryMatch[1];
    try {
      const decoded = decodeURIComponent(raw);
      if (
        decoded.startsWith("http://") ||
        decoded.startsWith("https://") ||
        decoded.includes(".")
      ) {
        return decoded.trim();
      }
    } catch {
      // 解码失败时回退使用 raw
    }
    return raw.trim();
  }

  return paramUrl.trim();
}

// 将任意相对或绝对 URL 转换为经过 yzproxy 代理的完整地址
function toProxyUrl(rawUrl: string, baseUrl: string): string {
  if (!rawUrl || typeof rawUrl !== "string") return rawUrl;
  const trimmed = rawUrl.trim();

  // 忽略特殊协议及已代理地址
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

// 重写 HTML 中的 srcset 属性列表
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

// 重写 CSS 代码中的 url(...) 及 @import 地址
function rewriteCss(cssContent: string, baseUrl: string): string {
  if (!cssContent) return cssContent;

  // 1. 重写 url('...') 与 url("...") 与 url(...)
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

  // 2. 重写 @import "..." 或 @import '...'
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

// 客户端运行时 Hook 脚本：拦截页面运行时的 fetch、XHR、点击及表单提交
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

  // 拦截全局 fetch 请求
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

  // 拦截 XMLHttpRequest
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

  // 拦截动态链接点击，使其在代理内部跳转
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

  // 拦截表单提交
  document.addEventListener('submit', function(e) {
    var form = e.target;
    if (form && form.tagName === 'FORM') {
      var action = form.getAttribute('action') || '';
      if (!action.startsWith(PROXY_PREFIX)) {
        form.setAttribute('action', resolveProxy(action || TARGET_BASE));
      }
    }
  }, true);
})();
</script>
`;
}

// 重写 HTML 文档内部的所有资源链接
function rewriteHtml(htmlContent: string, baseUrl: string): string {
  if (!htmlContent) return htmlContent;

  let rewritten = htmlContent;

  // 1. 重写 style 标签内的 CSS 样式
  rewritten = rewritten.replace(
    /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,
    (_, openTag, css, closeTag) => {
      return `${openTag}${rewriteCss(css, baseUrl)}${closeTag}`;
    },
  );

  // 2. 重写普通元素属性：src, href, action, poster, data-src
  rewritten = rewritten.replace(
    /\b(src|href|action|poster|data-src)\s*=\s*(["'])(.*?)\2/gi,
    (match, attr, quote, val) => {
      if (!val || val.startsWith("#") || val.startsWith("javascript:")) {
        return match;
      }
      return `${attr}=${quote}${toProxyUrl(val, baseUrl)}${quote}`;
    },
  );

  // 3. 重写 srcset 响应式图片
  rewritten = rewritten.replace(
    /\bsrcset\s*=\s*(["'])(.*?)\1/gi,
    (match, quote, val) => {
      return `srcset=${quote}${rewriteSrcset(val, baseUrl)}${quote}`;
    },
  );

  // 4. 重写内联 style 属性中的 url(...)
  rewritten = rewritten.replace(
    /\bstyle\s*=\s*(["'])(.*?)\1/gi,
    (match, quote, styleContent) => {
      return `style=${quote}${rewriteCss(styleContent, baseUrl)}${quote}`;
    },
  );

  // 5. 注入基础 <base> 与运行时 Hook 脚本
  const hookScript = generateClientHookScript(baseUrl);
  const baseTag = `\n<base href="${baseUrl}">\n`;
  const injectPayload = `${baseTag}${hookScript}`;

  if (/<head\b[^>]*>/i.test(rewritten)) {
    rewritten = rewritten.replace(/(<head\b[^>]*>)/i, `$1${injectPayload}`);
  } else {
    rewritten = injectPayload + rewritten;
  }

  return rewritten;
}

// 当直接访问 /yzproxy 未带 ?url= 参数时展示交互式引导页
function renderProxyGuideHtml(): Response {
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>yzproxy - 在线简易代理服务</title>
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
      max-width: 580px;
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
    <div class="badge">⚡ yzproxy 全资源代理服务</div>
    <h1>在线网页与接口代理</h1>
    <p class="desc">在地址栏直接输入 <code>/yzproxy?url=目标网址</code>，或在下方输入任意网址快速代理访问。已支持图片、CSS、JS、API 资源全自动代理加载。</p>

    <form method="GET" action="/yzproxy">
      <div class="input-row">
        <input type="text" name="url" placeholder="https://example.com" required autofocus />
        <button type="submit" class="submit-btn">代理访问</button>
      </div>
    </form>

    <div class="features">
      ✨ 自动重写 HTML 与 CSS 内部静态资源（图片、字体、脚本、样式表）通过代理加载<br>
      ✨ 自动拦截前端 Fetch 与 XHR 请求，解决跨域及资源缺失问题<br>
      ✨ 自动解除目标站 CSP 安全限制与防盗链拦截
    </div>

    <div class="examples">
      <div class="examples-title">快速测试示例：</div>
      <div class="chips">
        <a class="chip" href="/yzproxy?url=https://example.com">Example.com 网页</a>
        <a class="chip" href="/yzproxy?url=https://news.ycombinator.com">Hacker News</a>
        <a class="chip" href="/yzproxy?url=https://v1.hitokoto.cn/?encode=json">一言 API (JSON)</a>
        <a class="chip" href="/yzproxy?url=https://httpbin.org/get">Httpbin 调试接口</a>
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
  const targetUrl = extractTargetUrl(request.url);

  // 如果没有传入 ?url= 参数，返回交互式使用引导页面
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

  const incomingCookie = request.headers.get("cookie");
  if (incomingCookie) forwardHeaders.set("Cookie", incomingCookie);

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
    const targetResponse = await fetch(parsedTarget.toString(), {
      method: request.method,
      headers: forwardHeaders,
      body: requestBody,
      redirect: "follow",
    });

    // 最终重定向落地真实 URL 作为相对资源解析基准
    const effectiveBaseUrl = targetResponse.url || parsedTarget.toString();

    // 组装回客户端的响应头（添加全局 CORS 允许跨域 API 调用）
    const responseHeaders = new Headers();
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS",
    );
    responseHeaders.set("Access-Control-Allow-Headers", "*");

    // 复制安全的下游响应头（主动丢弃 CSP 与 Content-Encoding 以避免解码失败与资源拦截）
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

    const contentType = targetResponse.headers.get("content-type") || "";

    // 1. 如果目标是 HTML 页面：全面重写内部资源链接并注入客户端拦截脚本
    if (contentType.toLowerCase().includes("text/html")) {
      const rawHtml = await targetResponse.text();
      const rewrittenHtml = rewriteHtml(rawHtml, effectiveBaseUrl);
      return new Response(rewrittenHtml, {
        status: targetResponse.status,
        headers: responseHeaders,
      });
    }

    // 2. 如果目标是 CSS 样式表：重写其中的背景图与字体 url(...) 及 @import
    if (contentType.toLowerCase().includes("text/css")) {
      const rawCss = await targetResponse.text();
      const rewrittenCss = rewriteCss(rawCss, effectiveBaseUrl);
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
