"use client";

import * as React from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { formatNaira } from "@/lib/utils";
import { CheckCircle2, TrendingUp, HelpCircle } from "lucide-react";

interface FinancialHealthWidgetProps {
  savingsGoal: number;
  currentSavings: number;
  loanLimit: number;
  usedLoan: number;
}

export function FinancialHealthWidget({
  savingsGoal = 6000000,
  currentSavings = 4850000,
  loanLimit = 8500000,
  usedLoan = 1200000,
}: FinancialHealthWidgetProps) {
  const savingsPercent = Math.min(Math.round((currentSavings / savingsGoal) * 100), 100);
  const loanUtilizedPercent = Math.min(Math.round((usedLoan / loanLimit) * 100), 100);

  // SVG Circle calculation
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (savingsPercent / 100) * circumference;

  return (
    <Card className="h-full flex flex-col justify-between">
      <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-[15px] font-semibold flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center">
            <TrendingUp className="w-3.5 h-3.5 text-foreground" strokeWidth={1.7} />
          </div>
          Financial Health & Credit
        </CardTitle>
        <span className="text-[11px] text-muted-foreground font-medium">Auto-evaluated</span>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Circular Progress & Savings Metric */}
        <div className="flex items-center gap-4">
          <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 flex items-center justify-center">
            <svg className="w-20 h-20 sm:w-24 sm:h-24 -rotate-90" viewBox="0 0 96 96">
              {/* Background circle */}
              <circle
                cx="48"
                cy="48"
                r={radius}
                className="stroke-chart-bar"
                strokeWidth="8"
                fill="transparent"
              />
              {/* Animated Progress circle */}
              <circle
                cx="48"
                cy="48"
                r={radius}
                stroke="#B5FF3D"
                className="transition-all duration-1000 ease-out"
                strokeWidth="8"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="transparent"
              />
            </svg>
            <div className="absolute flex flex-col items-center justify-center text-center">
              <span className="text-lg sm:text-xl font-bold tracking-tight text-foreground tabular-nums leading-none">
                {savingsPercent}%
              </span>
              <span className="text-[10px] text-muted-foreground uppercase font-medium mt-0.5">Goal</span>
            </div>
          </div>

          <div className="space-y-1 min-w-0">
            <h4 className="text-sm font-semibold text-foreground">Annual Target Savings</h4>
            <p className="text-xs text-muted-foreground">
              {formatNaira(currentSavings)} saved toward {formatNaira(savingsGoal)} goal.
            </p>
            <div className="inline-flex items-center gap-1 rounded-full bg-accent-soft dark:bg-accent/15 px-2.5 py-0.5 text-[11px] text-accent-700 dark:text-accent font-semibold mt-1">
              <CheckCircle2 className="w-3 h-3" strokeWidth={1.8} />
              <span>On track in 3 months</span>
            </div>
          </div>
        </div>

        {/* Loan Utilization Bar */}
        <div className="space-y-2 pt-3 border-t border-border/70">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="text-muted-foreground flex items-center gap-1">
              Borrowing Capacity
              <HelpCircle className="w-3.5 h-3.5 text-muted-foreground/70" strokeWidth={1.6} />
            </span>
            <span className="font-semibold text-foreground tabular-nums">
              {formatNaira(loanLimit - usedLoan)} free of {formatNaira(loanLimit)}
            </span>
          </div>

          <div className="w-full h-2.5 bg-chart-bar rounded-full overflow-hidden">
            <div
              className="h-full bg-accent rounded-full transition-all duration-700"
              style={{ width: `${loanUtilizedPercent}%` }}
              role="progressbar"
              aria-valuenow={loanUtilizedPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            />
          </div>

          <div className="flex flex-wrap justify-between gap-1 text-[11px] text-muted-foreground">
            <span className="tabular-nums">{loanUtilizedPercent}% utilized ({formatNaira(usedLoan)})</span>
            <span className="text-accent-700 dark:text-accent font-semibold">High eligibility rating</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
