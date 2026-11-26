import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "../context/AuthContext";
import { SocketProvider } from "../context/SocketContext";
import { WorkspaceProvider } from "../context/WorkspaceContext";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Slac — Real-Time Collaboration & Messaging",
  description:
    "A fast, modern Slack-like collaboration platform built with Next.js, NestJS, PostgreSQL, and Socket.IO.",
};

import { Suspense } from "react";
import { HuddleProvider } from "../context/HuddleContext";
import { ClientErrorGuard } from "../components/common/ClientErrorGuard";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-full w-full overflow-hidden bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        <Suspense fallback={null}>
          <ClientErrorGuard />
          <AuthProvider>
            <SocketProvider>
              <WorkspaceProvider>
                <HuddleProvider>{children}</HuddleProvider>
              </WorkspaceProvider>
            </SocketProvider>
          </AuthProvider>
        </Suspense>
      </body>
    </html>
  );
}
