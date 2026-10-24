"use client";

import { useEffect, useState } from "react";

const DAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function getGreeting(hour: number) {
  if (hour < 5) return "夜深了";
  if (hour < 11) return "早上好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

export function Clock() {
  const [clock, setClock] = useState("--:--:--");
  const [dateGreeting, setDateGreeting] = useState("");

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();

      setClock(now.toLocaleTimeString("zh-CN", { hour12: false }));
      setDateGreeting(
        `${now.getMonth() + 1}月${now.getDate()}日 ${DAYS[now.getDay()]} · ${getGreeting(now.getHours())}`,
      );
    };

    updateClock();
    const clockTimer = window.setInterval(updateClock, 1000);

    return () => {
      window.clearInterval(clockTimer);
    };
  }, []);

  return (
    <div className="flex flex-col gap-0.5 sm:gap-1">
      <span className="font-mono text-xl font-semibold leading-none tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50 sm:text-[1.75rem]">
        {clock}
      </span>
      <span className="text-[0.6875rem] font-medium text-zinc-500 dark:text-zinc-400 sm:text-[0.8125rem]">
        {dateGreeting}
      </span>
    </div>
  );
}
