"use client";

import * as React from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { formatNaira, formatDate } from "@/lib/utils";
import { Calendar, AlertCircle, CheckCircle2, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

interface Obligation {
  id: string;
  title: string;
  category: "loan" | "contribution" | "agm";
  dueDate: string;
  amount?: number;
  status: "urgent" | "upcoming" | "scheduled";
  actionText: string;
  actionHref: string;
}

const MOCK_OBLIGATIONS: Obligation[] = [
  {
    id: "ob_01",
    title: "SME Loan Instalment #5 Due",
    category: "loan",
    dueDate: "2026-11-28",
    amount: 133125,
    status: "urgent",
    actionText: "Pay Now",
    actionHref: "/loans",
  },
  {
    id: "ob_02",
    title: "December Monthly Regular Contribution",
    category: "contribution",
    dueDate: "2026-12-01",
    amount: 50000,
    status: "upcoming",
    actionText: "Manage Debit",
    actionHref: "/savings",
  },
  {
    id: "ob_03",
    title: "35th Annual General Meeting (AGM)",
    category: "agm",
    dueDate: "2026-12-05",
    status: "scheduled",
    actionText: "View Agenda",
    actionHref: "/governance",
  },
];

export function ObligationsTimeline() {
  return (
    <Card className="h-full">
      <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-[15px] font-semibold flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center">
            <Calendar className="w-3.5 h-3.5 text-foreground" strokeWidth={1.7} />
          </div>
          Upcoming Obligations
        </CardTitle>
        <Badge variant="neutral" size="sm">
          {MOCK_OBLIGATIONS.length} Scheduled
        </Badge>
      </CardHeader>

      <CardContent>
        <div className="relative pl-5 space-y-3 before:absolute before:left-[6px] before:top-3 before:bottom-3 before:w-px before:bg-border">
          {MOCK_OBLIGATIONS.map((ob) => {
            const isUrgent = ob.status === "urgent";
            return (
              <div key={ob.id} className="relative">
                {/* Node dot */}
                <div
                  className={`absolute -left-[20px] top-4 w-3 h-3 rounded-full border-2 border-card ${
                    isUrgent ? "bg-accent ring-1 ring-foreground/20" : "bg-primary dark:bg-muted-foreground"
                  }`}
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-[12px] border border-border bg-background/70 hover:bg-muted/70 transition-colors">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{ob.title}</span>
                      {isUrgent && (
                        <Badge variant="warning" size="sm" className="gap-1">
                          <AlertCircle className="w-3 h-3" strokeWidth={1.7} />
                          Due Soon
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
                      <span>Due: {formatDate(ob.dueDate)}</span>
                      {ob.amount && (
                        <>
                          <span className="text-border">•</span>
                          <span className="font-semibold text-foreground tabular-nums">
                            {formatNaira(ob.amount)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <Link
                    href={ob.actionHref}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors self-start sm:self-center shrink-0 ${
                      isUrgent
                        ? "bg-accent text-accent-foreground hover:bg-accent-hover"
                        : "bg-card border border-border text-foreground hover:bg-muted"
                    }`}
                  >
                    {ob.actionText}
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
