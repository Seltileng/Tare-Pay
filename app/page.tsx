"use client";

import * as React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  TrendingUp,
  Percent,
  Coins,
  ArrowRight,
  CheckCircle2,
  Lock,
  ChevronDown,
  Building,
  Users2,
  FileCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/layout/theme-toggle";

const FAQS = [
  {
    q: "Is Tare-pay a licensed bank or cooperative society?",
    a: "Tare-pay is operated under the regulatory framework of registered Cooperative Societies in Nigeria, partnering directly with CBN-licensed commercial and merchant banks (such as Providus Bank, GTBank, and Wema Bank) for custody of funds and settlement rails.",
  },
  {
    q: "How does the loan qualification and guarantor system work?",
    a: "Members can access credit up to 3x their combined savings and share capital. Loans are approved collaboratively: two verified members sign electronically as guarantors directly inside the Tare-pay app with no paper collateral required.",
  },
  {
    q: "How are dividends calculated and paid?",
    a: "At the conclusion of each financial year, the cooperative audited surplus is distributed to members in proportion to their share capital holdings, ratified during our Annual General Meeting (AGM) and credited directly to members.",
  },
  {
    q: "How secure is my BVN, NIN and financial data?",
    a: "We adhere strictly to the Nigeria Data Protection Regulation (NDPR). All biometric, BVN, and financial records are encrypted in transit with TLS 1.3 and at rest with AES-256.",
  },
];

export default function LandingPage() {
  const [openFaq, setOpenFaq] = React.useState<number | null>(null);

  return (
    <div className="min-h-screen bg-page text-foreground flex flex-col lg:p-3">
      <div className="flex-1 flex flex-col bg-background lg:rounded-[20px] lg:border lg:border-border overflow-x-clip">
        {/* Navigation */}
        <header className="glass-header lg:rounded-t-[20px] h-16 px-4 sm:px-8 flex items-center justify-between border-b border-border/70">
          <div className="max-w-7xl w-full mx-auto flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center text-accent-foreground">
                <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <span className="text-xl font-extrabold tracking-tight text-foreground">
                  Tare-pay
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2 sm:gap-3">
              <ThemeToggle />
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Sign In
                </Button>
              </Link>
              <Link href="/register">
                <Button variant="accent" size="sm" className="hidden sm:inline-flex">
                  Join Cooperative
                </Button>
              </Link>
            </div>
          </div>
        </header>

        {/* Hero Section */}
        <section className="pt-12 sm:pt-20 pb-14 px-4 sm:px-8 max-w-7xl mx-auto w-full text-center">
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-border bg-card text-xs font-semibold text-foreground">
              <span className="w-2 h-2 rounded-full bg-accent" />
              Fintech-Grade Cooperative Banking for Nigeria
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-foreground leading-[1.1]">
              Build True Wealth With Calm, Transparent Cooperative Finance.
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Target high-yield collective savings, access up to 3x non-collateralized loans with peer
              guarantors, and earn annual surplus dividends — all in one modern, trustworthy interface.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
              <Link href="/register">
                <Button size="lg" variant="accent">
                  Start Cooperative Membership
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                </Button>
              </Link>
              <Link href="/dashboard">
                <Button size="lg" variant="outline">
                  Explore Live Demo
                </Button>
              </Link>
            </div>

            {/* Trust Badges */}
            <div className="pt-8 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground font-medium">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-card border border-border">
                <Building className="w-3.5 h-3.5 text-foreground" strokeWidth={1.6} />
                <span>CBN-Licensed Partner Banks</span>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-card border border-border">
                <Lock className="w-3.5 h-3.5 text-foreground" strokeWidth={1.6} />
                <span>NDPR Data Privacy Compliant</span>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-card border border-border">
                <ShieldCheck className="w-3.5 h-3.5 text-foreground" strokeWidth={1.6} />
                <span>Regulated Cooperative Society</span>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="py-12 px-4 sm:px-8 max-w-7xl mx-auto w-full border-t border-border/70">
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Built for Modern Cooperatives & Ambitious Professionals
            </h2>
            <p className="text-sm text-muted-foreground">
              Eliminating bureaucratic delays with automated contributions, instant ledger updates, and
              democratized governance.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-6 rounded-[14px] border border-border bg-card space-y-3">
              <div className="w-10 h-10 rounded-full bg-accent text-accent-foreground flex items-center justify-center">
                <Coins className="w-5 h-5" strokeWidth={1.6} />
              </div>
              <h3 className="text-base font-semibold text-foreground">Disciplined Savings & Targets</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Automate monthly contributions via NIBSS direct debits. Lock funds for specific projects
                and watch your loan eligibility multiply.
              </p>
            </div>

            <div className="p-6 rounded-[14px] border border-border bg-card space-y-3">
              <div className="w-10 h-10 rounded-full bg-muted border border-border text-foreground flex items-center justify-center">
                <Percent className="w-5 h-5" strokeWidth={1.6} />
              </div>
              <h3 className="text-base font-semibold text-foreground">Fair 5-7% Cooperative Loans</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                No predatory loan sharks. Borrow at single-digit cooperative rates with flexible repayment
                schedules up to 24 months.
              </p>
            </div>

            <div className="p-6 rounded-[14px] border border-border bg-card space-y-3">
              <div className="w-10 h-10 rounded-full bg-muted border border-border text-foreground flex items-center justify-center">
                <TrendingUp className="w-5 h-5" strokeWidth={1.6} />
              </div>
              <h3 className="text-base font-semibold text-foreground">Annual Surplus Dividends</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Every member is an equity owner. 100% of operational profits after reserves are paid back
                annually to active share capital accounts.
              </p>
            </div>
          </div>
        </section>

        {/* How It Works Steps */}
        <section className="py-12 px-4 sm:px-8 max-w-7xl mx-auto w-full">
          <div className="rounded-[14px] border border-border bg-card p-6 sm:p-10">
            <div className="text-center max-w-xl mx-auto mb-10 space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                How Tare-pay Works
              </h2>
              <p className="text-sm text-muted-foreground">
                A frictionless 4-step journey to financial independence and community leverage.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { step: "01", title: "Join & Verify", desc: "Instant onboarding with phone, BVN verification, and digital KYC in under 3 minutes." },
                { step: "02", title: "Acquire Shares", desc: "Purchase qualifying cooperative shares to lock your ownership stake and voting rights." },
                { step: "03", title: "Contribute Monthly", desc: "Automate steady contributions directly into your personal interest-bearing savings ledger." },
                { step: "04", title: "Borrow & Prosper", desc: "Access up to 3x loans endorsed by fellow members and receive annual cash dividends." },
              ].map((item) => (
                <div key={item.step} className="p-5 rounded-[14px] bg-background border border-border space-y-2.5">
                  <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-accent text-accent-foreground text-xs font-bold font-mono tabular-nums">
                    {item.step}
                  </span>
                  <h4 className="text-sm font-semibold text-foreground">{item.title}</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section className="py-12 px-4 sm:px-8 max-w-3xl mx-auto w-full">
          <div className="text-center mb-8 space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Frequently Asked Questions
            </h2>
            <p className="text-sm text-muted-foreground">
              Clear answers to how your money and data are managed.
            </p>
          </div>

          <div className="space-y-3">
            {FAQS.map((faq, index) => {
              const isOpen = openFaq === index;
              return (
                <div
                  key={index}
                  className="rounded-[14px] border border-border bg-card overflow-hidden"
                >
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : index)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 text-sm font-semibold text-foreground hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      strokeWidth={1.6}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-2 text-xs text-muted-foreground leading-relaxed border-t border-border/60">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-auto border-t border-border py-8 px-4 sm:px-8 bg-card lg:rounded-b-[20px]">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span className="font-bold text-foreground">Tare-pay</span>
              <span className="text-border">•</span>
              <span>Calm, Fintech-Grade Cooperative Banking</span>
            </div>
            <p>© 2026 Tare Cooperative Society Ltd. Regulated under Nigerian Cooperative Laws.</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
