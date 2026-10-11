"use client";

import { useEffect } from "react";

export function StandbyTitle() {
  useEffect(() => {
    const defaultTitle = document.title;

    const handleVisibilityChange = () => {
      document.title = document.hidden ? "待机中 · Youzai" : defaultTitle;
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.title = defaultTitle;
    };
  }, []);

  return null;
}
