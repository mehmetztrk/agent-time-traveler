"use client";

import { useStreamStore } from "@/store/streamStore";
import { cn } from "@/lib/utils";

export default function StreamIndicator() {
  const { status, currentNodeName } = useStreamStore();

  if (status === "idle" || status === "done") return null;

  const isLive = status === "streaming" || status === "connecting";
  const isError = status === "error";

  return (
    <div
      className={cn(
        "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border",
        isError
          ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
          : "bg-indigo-500/10 border-indigo-500/30 text-indigo-400"
      )}
    >
      <span
        className={cn(
          "w-1.5 h-1.5 rounded-full",
          isLive ? "bg-indigo-400 animate-pulse" : "bg-rose-400"
        )}
      />
      {isError ? "Stream error" : currentNodeName ? `Running: ${currentNodeName}` : "Connecting…"}
    </div>
  );
}
