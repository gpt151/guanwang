"use client";

import { useEffect, useState } from "react";

// 页面加载时递增一次访问计数，并在底部展示当前总访问人数。
export function VisitCounter() {
  const [visits, setVisits] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/visits", { method: "POST" })
      .then((res) => res.json())
      .then((data: { visits?: number }) => {
        if (!cancelled) {
          setVisits(data.visits ?? null);
        }
      })
      .catch(() => {
        /* 忽略失败 */
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <span className="text-xs text-zinc-400 dark:text-zinc-500">
      {visits !== null ? `总访问 ${visits.toLocaleString()} 次` : "记录访问中…"}
    </span>
  );
}
