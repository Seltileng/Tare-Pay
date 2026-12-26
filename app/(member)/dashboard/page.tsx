"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Coins,
  HandCoins,
  Landmark,
  Receipt,
  RefreshCw,
  Search,
  Wallet,
} from "lucide-react";
import { useAuthStore } from "@/stores/useAuthStore";
import { mockApi } from "@/mocks/api";
import { Balances, Transaction } from "@/types";
import { formatDate, formatNaira, getTimeOfDayGreeting } from "@/lib/utils";
import { HeroBalanceCard } from "@/components/features/hero-balance-card";
import { CashflowBarChart, SavingsGrowthChart } from "@/components/features/charts";
import { FinancialHealthWidget } from "@/components/features/financial-health-widget";
import { ObligationsTimeline } from "@/components/features/obligations-timeline";
import { AnnouncementsCarousel } from "@/components/features/announcements-carousel";
import { TransactionDrawer } from "@/components/features/transaction-drawer";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton, StatCardSkeleton } from "@/components/ui/skeleton";

const TX_FILTERS = [
  { key: "all", label: "All" },
  { key: "deposit", label: "Deposits" },
  { key: "loan_repayment", label: "Loans" },
  { key: "dividend_payout", label: "Dividends" },
  { key: "share_purchase", label: "Shares" },
] as const;

const CREDIT_TYPES = new Set<Transaction["type"]>([
  "deposit",
  "dividend_payout",
  "loan_disbursement",
]);

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuthStore();

  const [greeting, setGreeting] = React.useState("Welcome back");
  const [balances, setBalances] = React.useState<Balances | null>(null);
  const [transactions, setTransactions] = React.useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [txFilter, setTxFilter] = React.useState<string>("all");
  const [txQuery, setTxQuery] = React.useState("");
  const [selectedTx, setSelectedTx] = React.useState<Transaction | null>(null);

  const loadDashboard = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [balData, txData] = await Promise.all([
        mockApi.getBalances(),
        mockApi.getTransactions(),
      ]);
      setBalances(balData);
      setTransactions(txData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your dashboard right now."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    setGreeting(getTimeOfDayGreeting());
    loadDashboard();
  }, [loadDashboard]);

  const filteredTransactions = React.useMemo(() => {
    const q = txQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      const matchesType =
        txFilter === "all"
          ? true
          : txFilter === "loan_repayment"
          ? tx.type === "loan_repayment" || tx.type === "loan_disbursement"
          : tx.type === txFilter;
      if (!matchesType) return false;
      if (!q) return true;
      return (
        tx.title.toLowerCase().includes(q) ||
        tx.reference.toLowerCase().includes(q) ||
        tx.channel.toLowerCase().includes(q)
      );
    });
  }, [transactions, txFilter, txQuery]);

  const statusBadgeVariant = (status: Transaction["status"]) => {
    if (status === "successful") return "success";
    if (status === "pending") return "warning";
    return "danger";
  };

  return (
    <div className="space-y-4">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-1">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground leading-tight">
            {greeting}, {user.firstName}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Track your cooperative savings, shares, loan eligibility, and upcoming obligations.
          </p>
        </div>

        {balances && (
          <div className="inline-flex items-center gap-2 self-start sm:self-auto px-3.5 py-1.5 rounded-full bg-card border border-border text-xs text-muted-foreground">
            <Coins className="w-3.5 h-3.5 text-foreground" strokeWidth={1.6} />
            <span>Monthly due:</span>
            <strong className="text-foreground font-semibold tabular-nums">
              {formatNaira(balances.monthlyContributionDue)}
            </strong>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && !isLoading && (
        <Card className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-danger/30 bg-rose-50/50 dark:bg-rose-500/10">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">Could not load dashboard</p>
            <p className="text-xs text-muted-foreground">{error}</p>
          </div>
          <Button variant="outline" size="sm" onClick={loadDashboard}>
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.7} />
            Try Again
          </Button>
        </Card>
      )}

      {/* Row 1: Hero Balance + 2x2 KPI Grid */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          {isLoading || !balances ? (
            <Card className="p-6 space-y-5 h-full">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-44 rounded-full" />
                <Skeleton className="h-6 w-32 rounded-full" />
              </div>
              <Skeleton className="h-11 w-64 rounded-full" />
              <Skeleton className="h-4 w-72 rounded-full" />
              <div className="flex gap-2.5 pt-2">
                <Skeleton className="h-11 w-36 rounded-full" />
                <Skeleton className="h-11 w-36 rounded-full" />
                <Skeleton className="h-11 w-28 rounded-full" />
              </div>
            </Card>
          ) : (
            <HeroBalanceCard
              balances={balances}
              member={user}
              onDeposit={() => router.push("/savings?action=deposit")}
              onRequestLoan={() => router.push("/loans?action=apply")}
              onWithdraw={() => router.push("/savings?action=withdraw")}
            />
          )}
        </div>

        <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {isLoading || !balances ? (
            <>
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
            </>
          ) : (
            <>
              <StatCard
                label="Share Capital"
                amount={balances.shareCapital}
                subtitle={`${user.sharesOwned.toLocaleString("en-NG")} units owned`}
                icon={<Landmark className="w-4 h-4" strokeWidth={1.6} />}
              />
              <StatCard
                label="Loan Balance"
                amount={balances.loanBalance}
                subtitle="Active credit facility"
                icon={<HandCoins className="w-4 h-4" strokeWidth={1.6} />}
              />
              <StatCard
                label="Available Loan Limit"
                amount={balances.availableLoanLimit}
                subtitle="Up to 3x savings & shares"
                icon={<Wallet className="w-4 h-4" strokeWidth={1.6} />}
              />
              <StatCard
                label="Dividends Earned"
                amount={balances.totalDividendsEarned}
                subtitle="Cumulative payouts"
                icon={<Receipt className="w-4 h-4" strokeWidth={1.6} />}
              />
            </>
          )}
        </div>
      </section>

      {/* Row 2: Cashflow Bar Chart + Financial Health */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          <CashflowBarChart />
        </div>
        <div className="xl:col-span-5">
          {balances ? (
            <FinancialHealthWidget
              savingsGoal={6000000}
              currentSavings={balances.totalSavings}
              loanLimit={balances.availableLoanLimit}
              usedLoan={balances.loanBalance}
            />
          ) : (
            <Card className="p-5 h-full space-y-4">
              <Skeleton className="h-5 w-44 rounded-full" />
              <div className="flex items-center gap-4">
                <Skeleton className="h-24 w-24 rounded-full shrink-0" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-3/4 rounded-full" />
                  <Skeleton className="h-3 w-full rounded-full" />
                  <Skeleton className="h-5 w-32 rounded-full" />
                </div>
              </div>
              <Skeleton className="h-3 w-full rounded-full" />
            </Card>
          )}
        </div>
      </section>

      {/* Row 3: Savings Growth Chart + Upcoming Obligations */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          <SavingsGrowthChart />
        </div>
        <div className="xl:col-span-5">
          <ObligationsTimeline />
        </div>
      </section>

      {/* Row 4: Announcements Carousel */}
      <section>
        <AnnouncementsCarousel />
      </section>

      {/* Row 5: Recent Transactions */}
      <section>
        <Card>
          <CardHeader className="pb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between space-y-0">
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Select any transaction to view and share its official receipt
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.6}
              />
              <input
                type="search"
                value={txQuery}
                onChange={(e) => setTxQuery(e.target.value)}
                placeholder="Search title or reference..."
                aria-label="Search recent transactions"
                className="w-full h-10 pl-10 pr-4 rounded-full border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
              />
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Pill filter tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {TX_FILTERS.map((filter) => (
                <button
                  key={filter.key}
                  onClick={() => setTxFilter(filter.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    txFilter === filter.key
                      ? "bg-primary text-primary-foreground dark:bg-accent dark:text-accent-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>

            {/* List / States */}
            {isLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 p-3 rounded-[12px] border border-border"
                  >
                    <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-48 rounded-full" />
                      <Skeleton className="h-3 w-32 rounded-full" />
                    </div>
                    <Skeleton className="h-4 w-24 rounded-full" />
                  </div>
                ))}
              </div>
            ) : filteredTransactions.length === 0 ? (
              <EmptyState
                type="transactions"
                title={txQuery || txFilter !== "all" ? "No matching transactions" : "No transactions yet"}
                description={
                  txQuery || txFilter !== "all"
                    ? "Try clearing your search term or switching to a different filter."
                    : "Your cooperative deposits, share purchases, and repayments will appear here."
                }
                actionLabel={txQuery || txFilter !== "all" ? "Clear Filters" : undefined}
                onAction={
                  txQuery || txFilter !== "all"
                    ? () => {
                        setTxQuery("");
                        setTxFilter("all");
                      }
                    : undefined
                }
              />
            ) : (
              <div className="divide-y divide-border/70 border border-border rounded-[12px] overflow-hidden">
                {filteredTransactions.slice(0, 6).map((tx) => {
                  const isCredit = CREDIT_TYPES.has(tx.type);
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => setSelectedTx(tx)}
                      className="w-full text-left flex items-center justify-between gap-3 px-4 py-3.5 bg-card hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                            isCredit
                              ? "bg-accent-soft text-accent-700 dark:bg-accent/15 dark:text-accent"
                              : "bg-muted text-foreground"
                          }`}
                        >
                          {isCredit ? (
                            <ArrowDownLeft className="w-4 h-4" strokeWidth={1.7} />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" strokeWidth={1.7} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {tx.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                            <span>{formatDate(tx.date)}</span>
                            <span className="text-border">•</span>
                            <span>{tx.channel}</span>
                            <span className="hidden sm:inline text-border">•</span>
                            <span className="hidden sm:inline font-mono">{tx.reference}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <Badge
                          variant={statusBadgeVariant(tx.status)}
                          size="sm"
                          className="hidden sm:inline-flex capitalize"
                        >
                          {tx.status}
                        </Badge>
                        <span
                          className={`text-sm font-bold tabular-nums ${
                            isCredit
                              ? "text-accent-700 dark:text-accent"
                              : "text-foreground"
                          }`}
                        >
                          {isCredit ? "+" : "-"}
                          {formatNaira(tx.amount)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Existing Receipt Drawer */}
      <TransactionDrawer
        transaction={selectedTx}
        isOpen={!!selectedTx}
        onClose={() => setSelectedTx(null)}
      />
    </div>
  );
}
