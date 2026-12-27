"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  PiggyBank,
  HandCoins,
  Receipt,
  Vote,
  User,
  HelpCircle,
  Menu,
  X,
  Search,
  Lock,
  ShieldCheck,
  MoreHorizontal,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { RoleSwitcher } from "./role-switcher";
import { ThemeToggle } from "./theme-toggle";
import { NotificationPopover } from "@/components/features/notification-popover";
import { Avatar } from "@/components/ui/avatar";
import { useAuthStore } from "@/stores/useAuthStore";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Savings", href: "/savings", icon: PiggyBank },
  { name: "Loans", href: "/loans", icon: HandCoins },
  { name: "Dividends", href: "/dividends", icon: Receipt },
  { name: "Governance", href: "/governance", icon: Vote },
  { name: "Profile & Bank", href: "/profile", icon: User },
  { name: "Support", href: "/support", icon: HelpCircle },
];

const MOBILE_BOTTOM_TABS = [
  { name: "Home", href: "/dashboard", icon: LayoutDashboard },
  { name: "Savings", href: "/savings", icon: PiggyBank },
  { name: "Loans", href: "/loans", icon: HandCoins },
  { name: "More", href: "#more", icon: MoreHorizontal, isAction: true },
];

export function MemberShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, lockApp, logout, triggerSessionWarning } = useAuthStore();
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-page text-foreground lg:p-3">
      <div className="min-h-screen lg:min-h-[calc(100vh-1.5rem)] bg-background lg:rounded-[20px] lg:border lg:border-border flex overflow-x-clip">
        {/* Skip to main content for WCAG accessibility */}
        <a href="#main-content" className="skip-to-content">
          Skip to main content
        </a>

        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col sticky top-3 h-[calc(100vh-1.5rem)] bg-card border-r border-border lg:rounded-l-[20px]">
          {/* Logo */}
          <div className="h-16 flex items-center px-5 border-b border-border/70">
            <Link href="/dashboard" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center text-accent-foreground group-hover:scale-105 transition-transform">
                <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <span className="text-lg font-extrabold tracking-tight text-foreground">
                  Tare-pay
                </span>
                <span className="block text-[10px] text-muted-foreground -mt-1 font-medium tracking-wide">
                  COOPERATIVE FINTECH
                </span>
              </div>
            </Link>
          </div>

          {/* Navigation Links */}
          <div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            <p className="px-3 text-[11px] font-semibold uppercase text-muted-foreground tracking-wider mb-2">
              Main Menu
            </p>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3.5 py-2.5 rounded-full text-sm font-medium transition-colors group",
                    isActive
                      ? "bg-primary text-primary-foreground dark:bg-accent dark:text-accent-foreground font-semibold"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon
                    className={cn(
                      "w-[18px] h-[18px] transition-colors shrink-0",
                      isActive
                        ? "text-accent dark:text-accent-foreground"
                        : "text-muted-foreground group-hover:text-foreground"
                    )}
                    strokeWidth={1.6}
                  />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </div>

          {/* Sidebar Footer with Demo Tools */}
          <div className="p-4 border-t border-border/70 space-y-3">
            <div className="p-3 rounded-[14px] bg-background border border-border space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">Demo Controls</span>
                <button
                  onClick={triggerSessionWarning}
                  className="text-[11px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline font-medium"
                  title="Test 60s Session Timeout modal"
                >
                  Test Timeout
                </button>
              </div>
              <button
                onClick={lockApp}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-full border border-border bg-card text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <Lock className="w-3.5 h-3.5" strokeWidth={1.6} />
                Lock Screen Demo
              </button>
            </div>

            {/* User profile capsule */}
            <div className="flex items-center gap-3 pt-0.5 px-1">
              <Avatar name={user.fullName} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground truncate">{user.fullName}</p>
                <p className="text-[10px] text-muted-foreground truncate">{user.memberNo}</p>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Container */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Sticky Header */}
          <header className="glass-header lg:rounded-tr-[20px] h-16 flex items-center justify-between gap-3 px-4 sm:px-6 border-b border-border/70">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden w-10 h-10 rounded-full border border-border bg-card flex items-center justify-center text-foreground hover:bg-muted transition-colors"
                aria-label="Open menu"
              >
                <Menu className="w-[18px] h-[18px]" strokeWidth={1.6} />
              </button>

              <Link href="/dashboard" className="flex lg:hidden items-center gap-2 shrink-0">
                <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center text-accent-foreground">
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.8} />
                </div>
                <span className="text-base font-extrabold tracking-tight text-foreground">
                  Tare-pay
                </span>
              </Link>

              {/* Rounded Search / Command Palette Trigger */}
              <button
                onClick={() => {
                  const event = new KeyboardEvent("keydown", { key: "k", metaKey: true });
                  window.dispatchEvent(event);
                }}
                className="hidden sm:flex items-center gap-2.5 h-10 w-60 md:w-72 px-4 rounded-full border border-border bg-card hover:border-foreground/25 text-xs text-muted-foreground transition-colors"
              >
                <Search className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                <span className="flex-1 text-left truncate">Search or jump to...</span>
                <kbd className="px-1.5 py-0.5 rounded-full bg-muted border border-border font-mono text-[10px] text-muted-foreground">
                  ⌘K
                </kbd>
              </button>
            </div>

            {/* Header Right utilities */}
            <div className="flex items-center gap-2">
              <RoleSwitcher />
              <NotificationPopover />
              <ThemeToggle />
              <Link
                href="/profile"
                className="hidden sm:block rounded-full ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Avatar name={user.fullName} size="sm" />
              </Link>
            </div>
          </header>

          {/* Main Content Area */}
          <main id="main-content" className="flex-1 p-4 sm:p-5 lg:p-6 max-w-[1440px] w-full mx-auto pb-24 sm:pb-8">
            {children}
          </main>
        </div>

        {/* Mobile Drawer (More menu) */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-primary-950/50 backdrop-blur-sm"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div className="relative w-72 max-w-[82vw] bg-card h-full p-5 flex flex-col justify-between border-r border-border z-10">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-border/70">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-accent flex items-center justify-center text-accent-foreground">
                      <ShieldCheck className="w-4 h-4" strokeWidth={1.8} />
                    </div>
                    <span className="font-bold text-foreground">Tare-pay Menu</span>
                  </div>
                  <button
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Close menu"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted"
                  >
                    <X className="w-5 h-5" strokeWidth={1.6} />
                  </button>
                </div>

                <div className="py-4 space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileDrawerOpen(false)}
                        className={cn(
                          "flex items-center justify-between px-3.5 py-2.5 rounded-full text-sm font-medium transition-colors",
                          isActive
                            ? "bg-primary text-primary-foreground dark:bg-accent dark:text-accent-foreground font-semibold"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <Icon
                            className={cn(
                              "w-4 h-4",
                              isActive && "text-accent dark:text-accent-foreground"
                            )}
                            strokeWidth={1.6}
                          />
                          <span>{item.name}</span>
                        </div>
                        <ChevronRight className="w-4 h-4 opacity-50" strokeWidth={1.6} />
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-border/70 space-y-2">
                <button
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    lockApp();
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-full bg-muted border border-border text-xs font-semibold text-foreground"
                >
                  <Lock className="w-4 h-4" strokeWidth={1.6} />
                  Lock Screen
                </button>
                <button
                  onClick={logout}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-full text-xs font-semibold text-danger hover:bg-danger/10"
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.6} />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Bottom Tab Bar (Home, Savings, Loans, More) */}
        <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur-md border-t border-border flex items-center justify-around h-16 px-2">
          {MOBILE_BOTTOM_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = pathname === tab.href;

            if (tab.isAction) {
              return (
                <button
                  key={tab.name}
                  onClick={() => setMobileDrawerOpen(true)}
                  className="flex flex-col items-center justify-center flex-1 h-full text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Icon className="w-5 h-5" strokeWidth={1.6} />
                  <span className="text-[10px] mt-1 font-medium">{tab.name}</span>
                </button>
              );
            }

            return (
              <Link
                key={tab.name}
                href={tab.href}
                className={cn(
                  "flex flex-col items-center justify-center flex-1 h-full transition-colors",
                  isActive ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "px-3 py-1 rounded-full flex items-center justify-center transition-colors",
                    isActive && "bg-accent text-accent-foreground"
                  )}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 1.9 : 1.6} />
                </span>
                <span className="text-[10px] mt-0.5 font-medium">{tab.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
