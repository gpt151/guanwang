"use client";

import { useToast } from "./toast";

const QQ_NUMBER = "1218545105";

export function CopyQQButton() {
  const notify = useToast();

  const copyQQ = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(QQ_NUMBER);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = QQ_NUMBER;
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }

      notify("已复制 QQ 号");
    } catch {
      notify("复制失败，请手动长按");
    }
  };

  return (
    <button
      type="button"
      onClick={() => void copyQQ()}
      className="group flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-zinc-950 transition-colors hover:bg-black/[.03] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-500 dark:text-zinc-50 dark:hover:bg-white/[.04]"
    >
      <span>QQ：{QQ_NUMBER}</span>
      <svg
        className="h-4 w-4 text-zinc-400 transition-transform group-hover:translate-x-0.5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <polyline points="9 18 15 12 9 6" />
      </svg>
    </button>
  );
}
