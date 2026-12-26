"use client";

import * as React from "react";
import { Eye, EyeOff, Plus, ArrowUpRight, ShieldCheck, ArrowDownLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNaira } from "@/lib/utils";
import { Balances, Member } from "@/types";

interface HeroBalanceCardProps {
  balances: Balances;
  member: Member;
  onDeposit?: () => void;
  onWithdraw?: () => void;
  onRequestLoan?: () => void;
}

export function HeroBalanceCard({
  balances,
  member,
  onDeposit,
  onWithdraw,
  onRequestLoan,
}: HeroBalanceCardProps) {
  const [showBalance, setShowBalance] = React.useState(true);
  const [displayValue, setDisplayValue] = React.useState(0);

  // Animated count-up
  React.useEffect(() => {
    let start = 0;
    const end = balances.totalSavings;
    const duration = 850;
    const startTime = performance.now();

    const updateCounter = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.floor(start + (end - start) * ease));

      if (progress < 1) {
        requestAnimationFrame(updateCounter);
      } else {
        setDisplayValue(end);
      }
    };

    requestAnimationFrame(updateCounter);
  }, [balances.totalSavings]);

  return (
    <div className="rounded-[14px] bg-card text-foreground p-5 sm:p-6 border border-border">
      <div className="flex flex-col justify-between h-full space-y-5">
        {/* Card Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-accent-soft dark:bg-accent/15 text-accent-700 dark:text-accent flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" strokeWidth={1.7} />
            </div>
            <span className="text-sm font-medium text-muted-foreground">
              Verified Total Balance
            </span>
            <button
              onClick={() => setShowBalance(!showBalance)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={showBalance ? "Hide balance" : "Show balance"}
            >
              {showBalance ? <EyeOff className="w-4 h-4" strokeWidth={1.6} /> : <Eye className="w-4 h-4" strokeWidth={1.6} />}
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-muted border border-border text-xs font-medium text-foreground">
            <span className="w-2 h-2 rounded-full bg-accent" />
            {member.tier} Tier · {member.memberNo}
          </div>
        </div>

        {/* Main Balance Display */}
        <div className="space-y-2">
          <div className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-foreground leading-none">
            {showBalance ? formatNaira(displayValue) : "₦ ••••••••••"}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              Share Capital:{" "}
              <strong className="text-foreground font-semibold tabular-nums">
                {showBalance ? formatNaira(balances.shareCapital) : "•••••"}
              </strong>
            </span>
            <span className="hidden sm:inline text-border">•</span>
            <span>
              Available Loan Limit:{" "}
              <strong className="text-foreground font-semibold tabular-nums">
                {showBalance ? formatNaira(balances.availableLoanLimit) : "•••••"}
              </strong>
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Button
            onClick={onDeposit}
            size="md"
            variant="accent"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            Deposit Funds
          </Button>

          <Button
            onClick={onRequestLoan}
            size="md"
            variant="outline"
          >
            <ArrowUpRight className="w-4 h-4" strokeWidth={1.7} />
            Request Loan
          </Button>

          <Button
            onClick={onWithdraw}
            size="md"
            variant="secondary"
          >
            <ArrowDownLeft className="w-4 h-4" strokeWidth={1.7} />
            Withdraw
          </Button>
        </div>
      </div>
    </div>
  );
}
