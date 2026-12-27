"use client";

import * as React from "react";
import { Card } from "./card";
import { formatNaira, cn } from "@/lib/utils";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";

interface StatCardProps {
  label: string;
  amount: number;
  currency?: boolean;
  change?: number; // percentage
  trendLabel?: string;
  icon?: React.ReactNode;
  subtitle?: string;
  className?: string;
}

export function StatCard({
  label,
  amount,
  currency = true,
  change,
  trendLabel = "vs last month",
  icon,
  subtitle,
  className,
}: StatCardProps) {
  const [displayValue, setDisplayValue] = React.useState(0);

  // Animated count-up effect
  React.useEffect(() => {
    let start = 0;
    const end = amount;
    const duration = 800; // ms
    const startTime = performance.now();

    const updateCounter = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const ease = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.floor(start + (end - start) * ease));

      if (progress < 1) {
        requestAnimationFrame(updateCounter);
      } else {
        setDisplayValue(end);
      }
    };

    requestAnimationFrame(updateCounter);
  }, [amount]);

  return (
    <Card className={cn("p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-foreground/20", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <div className="w-8 h-8 rounded-full bg-muted text-foreground flex items-center justify-center shrink-0">
              {icon}
            </div>
          )}
          <span className="text-xs font-medium text-muted-foreground truncate">{label}</span>
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <div className="text-xl sm:text-[22px] font-bold tracking-tight text-foreground tabular-nums leading-none">
            {currency ? formatNaira(displayValue) : displayValue.toLocaleString("en-NG")}
          </div>

          {typeof change !== "undefined" && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none",
                change >= 0
                  ? "bg-accent-soft text-accent-700 dark:bg-accent/15 dark:text-accent"
                  : "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400"
              )}
            >
              {change >= 0 ? (
                <ArrowUpRight className="w-3 h-3 stroke-[2]" />
              ) : (
                <ArrowDownRight className="w-3 h-3 stroke-[2]" />
              )}
              {Math.abs(change)}%
            </span>
          )}
        </div>

        {(subtitle || typeof change !== "undefined") && (
          <p className="text-[11px] text-muted-foreground">
            {subtitle || trendLabel}
          </p>
        )}
      </div>
    </Card>
  );
}
