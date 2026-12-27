import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { CommandPalette } from "@/components/ui/command-palette";
import { SessionTimeoutModal } from "@/components/features/session-timeout-modal";
import { BiometricLockModal } from "@/components/features/biometric-lock-modal";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Tare-pay — Calm, Fintech-Grade Cooperative Banking",
  description:
    "Next-generation cooperative finance platform for modern Nigerian professionals and organizations. Savings, collateral-free credit, dividends, and automated governance.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={plusJakartaSans.variable}>
      <body className="min-h-screen bg-page font-sans antialiased text-foreground">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          {children}
          {/* Global Dialogs & Accessibility Tools */}
          <CommandPalette />
          <SessionTimeoutModal />
          <BiometricLockModal />
        </ThemeProvider>
      </body>
    </html>
  );
}
