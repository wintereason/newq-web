import { useEffect, useState } from "react";
import { desktop, type WorkBudgetSnapshot } from "../desktop";

export function useWorkBudget() {
  const [budget, setBudget] = useState<WorkBudgetSnapshot | null>(null);
  useEffect(() => {
    if (!desktop) return;
    const bridge = desktop;
    let current = true;
    let revision = 0;
    const stop = bridge.onWorkBudget((next) => { revision++; setBudget(next); });
    const refresh = () => {
      if (document.hidden) return;
      const requested = revision;
      void bridge.workBudget().then((next) => {
        if (current && revision === requested) setBudget(next);
      }).catch(() => {});
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 1000);
    return () => {
      current = false;
      stop();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return budget;
}

function duration(ms: number, countdown = false) {
  const rawMinutes = Math.max(0, ms) / 60_000;
  const minutes = countdown ? Math.ceil(rawMinutes) : Math.floor(rawMinutes);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function workLimitMessage(budget: WorkBudgetSnapshot | null | undefined) {
  if (budget?.status === "unavailable") return "NewQ couldn't read or save the work meter.";
  if (budget?.status === "daily") return budget.retryAfterMs === null
    ? "Daily limit reached. Reset time is unavailable."
    : `Daily limit reached. Ready in ${duration(budget.retryAfterMs, true)}.`;
  if (budget?.status === "recharging") return `Recharging. Ready in ${duration(budget.retryAfterMs ?? 0, true)}.`;
  return "";
}

export function workBudgetText(budget: WorkBudgetSnapshot) {
  const state = workLimitMessage(budget) || (budget.status === "working" ? "Working." : "Ready.");
  const over = budget.usedMs - budget.dailyMs;
  return `${state} ${duration(budget.chargeMs)} of charge · ${duration(Math.min(budget.usedMs, budget.dailyMs))} of 10h used today${over > 0 ? ` · ${Math.ceil(over / 1000)}s cleanup` : ""}`;
}
