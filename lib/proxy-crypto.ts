// ============================================================================
// yzproxy 加密与安全鉴权模块
// 提供：
// 1. URL 动态流式对称加密（RC4 + 随机盐 + Base64url），防止链路中间人与审查设备嗅探目标域名
// 2. 免密长效安全会话签名（基于 Web Crypto HMAC-SHA256，有效期 30 天）
// 3. 客户端注入运行时加解密脚本生成器（纯原生 JS，零外部依赖，极速同步执行）
// ============================================================================

const SESSION_SALT = "yz-proxy-protection-salt-v1";
const SESSION_EXPIRY = 30 * 24 * 60 * 60 * 1000; // 30 天有效期

// RC4 对称流式转换核心（加解密完全对称）
function rc4Transform(key: string, data: Uint8Array): Uint8Array {
  const s = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    s[i] = i;
  }
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key.charCodeAt(i % key.length)) & 255;
    const tmp = s[i];
    s[i] = s[j];
    s[j] = tmp;
  }
  let i = 0;
  j = 0;
  const out = new Uint8Array(data.length);
  for (let k = 0; k < data.length; k++) {
    i = (i + 1) & 255;
    j = (j + s[i]) & 255;
    const tmp = s[i];
    s[i] = s[j];
    s[j] = tmp;
    out[k] = data[k] ^ s[(s[i] + s[j]) & 255];
  }
  return out;
}

// 服务端 Base64Url 编解码
function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4 !== 0) {
      base64 += "=";
    }
    return new Uint8Array(Buffer.from(base64, "base64"));
  } catch {
    return null;
  }
}

// 产生随机 4 字符盐，保证相同 URL 每次加密出的密文均完全不同
function generateRandomSalt(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let salt = "";
  for (let i = 0; i < 4; i++) {
    salt += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return salt;
}

/**
 * 加密目标 URL 为安全混淆密文
 * 格式: e_<4位随机盐>_<base64url密文>
 */
export function encryptProxyUrl(targetUrl: string, secretKey: string): string {
  if (!targetUrl || typeof targetUrl !== "string") return targetUrl;
  const trimmed = targetUrl.trim();
  const salt = generateRandomSalt();
  const streamKey = `${salt}::${secretKey}`;
  const textBytes = new TextEncoder().encode(`~yz~${trimmed}`);
  const cipherBytes = rc4Transform(streamKey, textBytes);
  return `e_${salt}_${toBase64Url(cipherBytes)}`;
}

/**
 * 解密密文为原始目标 URL
 * 若密码不正确或数据被篡改，返回 null
 */
export function decryptProxyUrl(token: string, secretKey: string): string | null {
  if (!token || typeof token !== "string" || !token.startsWith("e_")) {
    return null;
  }
  const parts = token.slice(2).split("_");
  if (parts.length < 2) {
    return null;
  }
  const salt = parts[0];
  const b64Cipher = parts.slice(1).join("_");
  const cipherBytes = fromBase64Url(b64Cipher);
  if (!cipherBytes || cipherBytes.length === 0) {
    return null;
  }
  const streamKey = `${salt}::${secretKey}`;
  const plainBytes = rc4Transform(streamKey, cipherBytes);
  const plainText = new TextDecoder().decode(plainBytes);
  if (plainText.startsWith("~yz~")) {
    return plainText.slice(4);
  }
  return null;
}

// Web Crypto HMAC-SHA256 签名生成
async function hmacSign(password: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(`${SESSION_SALT}:${password}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * 创建用于 HttpOnly Cookie 的安全会话令牌
 */
export async function createProxyAuthToken(password: string): Promise<string> {
  const timestamp = Date.now().toString();
  const signature = await hmacSign(password, timestamp);
  return `${timestamp}.${signature}`;
}

/**
 * 校验 HttpOnly Cookie 中的会话令牌
 */
export async function verifyProxyAuthToken(
  token: string,
  password: string,
): Promise<boolean> {
  if (!token || !password) return false;
  const dotIndex = token.indexOf(".");
  if (dotIndex === -1) return false;

  const timestamp = token.slice(0, dotIndex);
  const signature = token.slice(dotIndex + 1);
  if (!timestamp || !signature) return false;

  const age = Date.now() - Number(timestamp);
  if (Number.isNaN(age) || age < 0 || age > SESSION_EXPIRY) {
    return false;
  }

  const expected = await hmacSign(password, timestamp);
  if (signature.length !== expected.length) return false;

  // 常量时间比较防止时序攻击
  let diff = 0;
  for (let i = 0; i < signature.length; i++) {
    diff |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * 生成注入到客户端 HTML / Web 控制台中的原生运行时 JS 代码
 */
export function getClientCryptoJs(secretKey: string): string {
  const safeKey = JSON.stringify(secretKey);
  return `
  var __YZ_SECRET__ = ${safeKey};

  function __rc4(key, data) {
    var s = new Uint8Array(256);
    for (var i = 0; i < 256; i++) s[i] = i;
    var j = 0;
    for (var i = 0; i < 256; i++) {
      j = (j + s[i] + key.charCodeAt(i % key.length)) & 255;
      var tmp = s[i]; s[i] = s[j]; s[j] = tmp;
    }
    var i = 0, j = 0;
    var out = new Uint8Array(data.length);
    for (var k = 0; k < data.length; k++) {
      i = (i + 1) & 255;
      j = (j + s[i]) & 255;
      var tmp = s[i]; s[i] = s[j]; s[j] = tmp;
      out[k] = data[k] ^ s[(s[i] + s[j]) & 255];
    }
    return out;
  }

  function __toB64Url(bytes) {
    var binary = '';
    for (var i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
  }

  function __genSalt() {
    var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var res = '';
    for (var i = 0; i < 4; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return res;
  }

  function encryptProxyUrl(url) {
    if (!url || typeof url !== 'string') return url;
    url = url.trim();
    var salt = __genSalt();
    var streamKey = salt + '::' + __YZ_SECRET__;
    var utf8Bytes = new TextEncoder().encode('~yz~' + url);
    var cipher = __rc4(streamKey, utf8Bytes);
    return 'e_' + salt + '_' + __toB64Url(cipher);
  }
`;
}
