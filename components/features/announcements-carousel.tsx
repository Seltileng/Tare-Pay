"use client";

import * as React from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Megaphone, ArrowUpRight } from "lucide-react";
import Link from "next/link";

interface Announcement {
  id: string;
  badge: string;
  title: string;
  description: string;
  linkText: string;
  linkHref: string;
  bgGradient: string;
}

const ANNOUNCEMENTS: Announcement[] = [
  {
    id: "ann_01",
    badge: "AGM 2026",
    title: "Notice of 35th Annual General Meeting & Board Elections",
    description: "Scheduled for Saturday, 5th December 2026 at Muson Centre, Lagos. Electronic voting and proxy delegation forms now open.",
    linkText: "Register Attendance / Vote",
    linkHref: "/governance",
    bgGradient: "from-emerald-900/90 to-slate-900",
  },
  {
    id: "ann_02",
    badge: "Dividend Payout",
    title: "FY2025 Approved Dividend Distribution: ₦3.22 / Share",
    description: "The Cooperative Supervisory Board has credited ₦322M in aggregate surplus to eligible members' verified accounts.",
    linkText: "View Dividend Statement",
    linkHref: "/dividends",
    bgGradient: "from-navy-950 to-emerald-950",
  },
  {
    id: "ann_03",
    badge: "Policy Update",
    title: "Increased Maximum Loan Tenor to 24 Months",
    description: "Members with at least 12 months continuous active contributions can now access expanded 24-month capital development loans.",
    linkText: "Check Loan Eligibility",
    linkHref: "/loans",
    bgGradient: "from-slate-900 to-sky-950",
  },
];

export function AnnouncementsCarousel() {
  const [currentIndex, setCurrentIndex] = React.useState(0);

  const prev = () => {
    setCurrentIndex((prev) => (prev === 0 ? ANNOUNCEMENTS.length - 1 : prev - 1));
  };

  const next = () => {
    setCurrentIndex((prev) => (prev === ANNOUNCEMENTS.length - 1 ? 0 : prev + 1));
  };

  React.useEffect(() => {
    const timer = setInterval(() => {
      next();
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const current = ANNOUNCEMENTS[currentIndex];

  return (
    <Card className="p-5 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-accent flex items-center justify-center text-accent-foreground">
            <Megaphone className="w-3.5 h-3.5" strokeWidth={1.7} />
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-muted border border-border text-[11px] font-semibold text-foreground">
            {current.badge}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={prev}
            aria-label="Previous announcement"
            className="w-8 h-8 rounded-full border border-border bg-card flex items-center justify-center text-foreground hover:bg-muted transition-colors"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={1.6} />
          </button>
          <span className="text-[11px] text-muted-foreground px-1.5 font-mono tabular-nums">
            {currentIndex + 1}/{ANNOUNCEMENTS.length}
          </span>
          <button
            onClick={next}
            aria-label="Next announcement"
            className="w-8 h-8 rounded-full border border-border bg-card flex items-center justify-center text-foreground hover:bg-muted transition-colors"
          >
            <ChevronRight className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <h4 className="text-[15px] font-semibold tracking-tight text-foreground leading-snug">
          {current.title}
        </h4>
        <p className="text-xs text-muted-foreground line-clamp-2 max-w-2xl leading-relaxed">
          {current.description}
        </p>
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-border/70">
        <Link
          href={current.linkHref}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground dark:bg-accent dark:text-accent-foreground px-3.5 py-1.5 text-xs font-semibold hover:opacity-90 transition-opacity"
        >
          {current.linkText}
          <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.7} />
        </Link>

        {/* Carousel indicators */}
        <div className="flex items-center gap-1.5">
          {ANNOUNCEMENTS.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrentIndex(i)}
              aria-label={`Jump to announcement ${i + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                currentIndex === i ? "w-6 bg-accent ring-1 ring-foreground/15" : "w-1.5 bg-border"
              }`}
            />
          ))}
        </div>
      </div>
    </Card>
  );
}
