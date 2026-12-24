import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import { MotionProvider } from "@/components/MotionProvider";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Twiggy Genie — Order Food by Talking",
  description:
    "Discover restaurants, check diet and allergen guardrails, and order food in English or Hinglish with Genie.",
  icons: {
    icon: [
      { url: "/branding/twiggy-genie-logo.gif", type: "image/gif" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/branding/twiggy-genie-logo.gif",
    apple: "/branding/twiggy-genie-logo.gif",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#FBF8F3] text-[#2C1810] flex flex-col">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
