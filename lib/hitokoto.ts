import dns from "node:dns";

// 上游 CDN 的 IPv6 路由在此类网络下极慢（>5s），强制 Node 服务端 fetch 优先走 IPv4。
// 本模块只被服务端代码引用，不会进入客户端包。
dns.setDefaultResultOrder("ipv4first");

export const FALLBACK_QUOTE = "保持热爱，奔赴山海。";

export type HitokotoResponse = {
  hitokoto?: string;
};

export async function fetchHitokoto(
  options?: { revalidate?: number },
): Promise<string> {
  const revalidate = options?.revalidate;

  try {
    const response = await fetch("https://v1.hitokoto.cn?c=i&c=d", {
      ...(revalidate
        ? { next: { revalidate } }
        : { cache: "no-store" }),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return FALLBACK_QUOTE;
    }

    const data: HitokotoResponse = await response.json();
    return data.hitokoto?.trim() || FALLBACK_QUOTE;
  } catch {
    return FALLBACK_QUOTE;
  }
}
