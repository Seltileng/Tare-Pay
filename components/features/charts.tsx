"use client";

import * as React from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { formatNaira } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";

// Data sets for Savings Growth Range Tabs
const SAVINGS_DATA_3M = [
  { month: "Sep", savings: 4350000, shares: 1000000 },
  { month: "Oct", savings: 4600000, shares: 1125000 },
  { month: "Nov", savings: 4850000, shares: 1125000 },
];

const SAVINGS_DATA_6M = [
  { month: "Jun", savings: 3600000, shares: 800000 },
  { month: "Jul", savings: 3900000, shares: 900000 },
  { month: "Aug", savings: 4100000, shares: 950000 },
  { month: "Sep", savings: 4350000, shares: 1000000 },
  { month: "Oct", savings: 4600000, shares: 1125000 },
  { month: "Nov", savings: 4850000, shares: 1125000 },
];

const SAVINGS_DATA_1Y = [
  { month: "Dec '25", savings: 2400000, shares: 600000 },
  { month: "Feb '26", savings: 2850000, shares: 700000 },
  { month: "Apr '26", savings: 3200000, shares: 750000 },
  { month: "Jun '26", savings: 3600000, shares: 800000 },
  { month: "Aug '26", savings: 4100000, shares: 950000 },
  { month: "Oct '26", savings: 4600000, shares: 1125000 },
  { month: "Nov '26", savings: 4850000, shares: 1125000 },
];

const CONTRIBUTIONS_FLOW_DATA = [
  { month: "Jul", contributions: 120000, withdrawals: 0 },
  { month: "Aug", contributions: 250000, withdrawals: 50000 },
  { month: "Sep", contributions: 250000, withdrawals: 350000 },
  { month: "Oct", contributions: 175000, withdrawals: 0 },
  { month: "Nov", contributions: 50000, withdrawals: 0 },
];

const LOAN_REPAYMENT_DATA = [
  { name: "Principal Repaid", value: 399375, color: "#059669" }, // Emerald
  { name: "Outstanding Principal", value: 1100625, color: "#0F172A" }, // Navy
  { name: "Remaining Interest", value: 97500, color: "#F59E0B" }, // Amber
];

const DELINQUENCY_DATA = [
  { range: "Current (On Track)", count: 428, amount: 142000000, color: "#10B981" },
  { range: "1 - 30 Days Late", count: 18, amount: 6450000, color: "#FBBF24" },
  { range: "31 - 60 Days Late", count: 7, amount: 2800000, color: "#F97316" },
  { range: "90+ Days Critical", count: 3, amount: 1250000, color: "#F43F5E" },
];

function DarkPillTooltip({ active, payload, label }: any) {
  if (!active || !payload || !payload.length) return null;
  const value = payload[0]?.value as number;
  return (
    <div className="relative rounded-full bg-[#111315] text-white px-3.5 py-1.5 text-xs font-semibold tabular-nums shadow-modal">
      <span>{formatNaira(value)}</span>
      {label && <span className="ml-1.5 font-normal text-white/60">{label}</span>}
    </div>
  );
}

export function SavingsGrowthChart() {
  const [range, setRange] = React.useState<"3M" | "6M" | "1Y">("6M");
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const data =
    range === "3M" ? SAVINGS_DATA_3M : range === "6M" ? SAVINGS_DATA_6M : SAVINGS_DATA_1Y;

  const latestSavings = data[data.length - 1]?.savings ?? 0;

  if (!mounted) {
    return (
      <Card className="p-5">
        <Skeleton className="h-5 w-48 mb-3 rounded-full" />
        <Skeleton className="h-56 w-full" />
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-5">
        <div className="space-y-1">
          <CardTitle className="text-[15px] font-semibold">Wealth & Savings Accumulation</CardTitle>
          <p className="text-xs text-muted-foreground">
            Combined trajectory of regular savings & cooperative equity
          </p>
          <p className="text-2xl font-bold tracking-tight tabular-nums text-foreground pt-1">
            {formatNaira(latestSavings)}
          </p>
        </div>

        {/* Range Pill Tabs */}
        <div className="inline-flex rounded-full bg-muted p-1 border border-border text-xs self-start">
          {(["3M", "6M", "1Y"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setRange(tab)}
              className={`px-3.5 py-1 rounded-full font-semibold transition-colors ${
                range === tab
                  ? "bg-card text-foreground border border-border"
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="savingsGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#B5FF3D" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#B5FF3D" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis
              dataKey="month"
              stroke="hsl(var(--muted-foreground))"
              fontSize={12}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              stroke="hsl(var(--muted-foreground))"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `₦${(v / 1000000).toFixed(1)}M`}
              width={54}
            />
            <Tooltip content={<DarkPillTooltip />} cursor={{ stroke: "#111315", strokeOpacity: 0.15 }} />
            <Area
              type="monotone"
              dataKey="savings"
              stroke="#111315"
              strokeWidth={2.2}
              fillOpacity={1}
              fill="url(#savingsGradient)"
              activeDot={{ r: 5, fill: "#B5FF3D", stroke: "#111315", strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function CashflowBarChart() {
  const [mounted, setMounted] = React.useState(false);
  const [activeMetric, setActiveMetric] = React.useState<"contributions" | "withdrawals">("contributions");
  const [selectedMonth, setSelectedMonth] = React.useState<string>("Aug");

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const totalMetric = CONTRIBUTIONS_FLOW_DATA.reduce(
    (sum, item) => sum + item[activeMetric],
    0
  );

  if (!mounted) {
    return (
      <Card className="p-5">
        <Skeleton className="h-5 w-48 mb-3 rounded-full" />
        <Skeleton className="h-56 w-full" />
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
        <div className="space-y-1">
          <CardTitle className="text-[15px] font-semibold">Contributions vs. Withdrawals</CardTitle>
          <p className="text-xs text-muted-foreground">Monthly cash liquidity comparison</p>
          <p className="text-2xl font-bold tracking-tight tabular-nums text-foreground pt-1">
            {formatNaira(totalMetric)}
          </p>
        </div>

        {/* Pill Metric Tabs */}
        <div className="inline-flex rounded-full bg-muted p-1 border border-border text-xs self-start">
          {(
            [
              { key: "contributions", label: "Contributions" },
              { key: "withdrawals", label: "Withdrawals" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveMetric(tab.key)}
              className={`px-3.5 py-1 rounded-full font-semibold transition-colors ${
                activeMetric === tab.key
                  ? "bg-card text-foreground border border-border"
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Selected month summary pill (always visible for keyboard & touch clarity) */}
      <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-2">
        <span>Click or hover a bar to inspect monthly amount</span>
        {(() => {
          const activeItem = CONTRIBUTIONS_FLOW_DATA.find((d) => d.month === selectedMonth);
          if (!activeItem) return null;
          return (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111315] text-white px-2.5 py-1 font-semibold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-[#B5FF3D]" />
              {activeItem.month}: {formatNaira(activeItem[activeMetric])}
            </span>
          );
        })()}
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={CONTRIBUTIONS_FLOW_DATA}
            margin={{ top: 18, right: 8, left: 0, bottom: 0 }}
            barCategoryGap="22%"
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis
              dataKey="month"
              stroke="hsl(var(--muted-foreground))"
              fontSize={12}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              stroke="hsl(var(--muted-foreground))"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `₦${(v / 1000).toFixed(0)}k`}
              width={48}
            />
            <Tooltip
              content={<DarkPillTooltip />}
              cursor={{ fill: "transparent" }}
            />
            <Bar
              dataKey={activeMetric}
              radius={[10, 10, 6, 6]}
              maxBarSize={48}
              onClick={(entry) => {
                if (entry?.month) setSelectedMonth(String(entry.month));
              }}
              onMouseEnter={(entry) => {
                if (entry?.month) setSelectedMonth(String(entry.month));
              }}
              className="cursor-pointer"
            >
              {CONTRIBUTIONS_FLOW_DATA.map((entry) => {
                const isSelected = entry.month === selectedMonth;
                return (
                  <Cell
                    key={`bar-${entry.month}`}
                    fill={isSelected ? "#B5FF3D" : "hsl(var(--chart-bar))"}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function LoanRepaymentDonut() {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <Card className="p-6">
        <Skeleton className="h-6 w-48 mb-4" />
        <Skeleton className="h-56 w-full" />
      </Card>
    );
  }

  return (
    <Card className="p-6 flex flex-col justify-between">
      <div>
        <CardTitle className="text-base font-semibold">Loan Amortization Breakdown</CardTitle>
        <p className="text-xs text-muted-foreground mt-0.5">Asset Finance Loan LN-2026-0442</p>
      </div>

      <div className="h-56 w-full flex items-center justify-center relative">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={LOAN_REPAYMENT_DATA}
              innerRadius={58}
              outerRadius={80}
              paddingAngle={4}
              dataKey="value"
            >
              {LOAN_REPAYMENT_DATA.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number) => [formatNaira(value)]}
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                borderColor: "hsl(var(--border))",
                borderRadius: "0.75rem",
                fontSize: "12px",
              }}
            />
          </PieChart>
        </ResponsiveContainer>

        <div className="absolute flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-xs text-muted-foreground">Paid Off</span>
          <span className="text-lg font-bold text-foreground">26.6%</span>
        </div>
      </div>

      <div className="space-y-1.5 pt-2 border-t border-border/60 text-xs">
        {LOAN_REPAYMENT_DATA.map((item, i) => (
          <div key={i} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
              <span className="text-muted-foreground">{item.name}</span>
            </div>
            <span className="font-semibold text-foreground tabular-nums">{formatNaira(item.value)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function DelinquencyAgingChart() {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <Card className="p-6">
        <Skeleton className="h-6 w-48 mb-4" />
        <Skeleton className="h-64 w-full" />
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <div className="mb-4">
        <CardTitle className="text-base font-semibold">Loan Portfolio Aging & Delinquency</CardTitle>
        <p className="text-xs text-muted-foreground mt-0.5">
          Risk classification across 456 active cooperative credit facilities
        </p>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={DELINQUENCY_DATA} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.15} />
            <XAxis type="number" tickFormatter={(v) => `₦${(v / 1000000).toFixed(0)}M`} fontSize={11} stroke="#888" />
            <YAxis dataKey="range" type="category" fontSize={11} width={130} stroke="#888" />
            <Tooltip
              formatter={(value: number) => [formatNaira(value), "Exposure Amount"]}
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                borderColor: "hsl(var(--border))",
                borderRadius: "0.75rem",
                fontSize: "12px",
              }}
            />
            <Bar dataKey="amount" radius={[0, 6, 6, 0]}>
              {DELINQUENCY_DATA.map((entry, index) => (
                <Cell key={`delinq-${index}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
