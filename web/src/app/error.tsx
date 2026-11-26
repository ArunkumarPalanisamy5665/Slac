"use client";

import React, { useEffect } from "react";
import { Button } from "../components/ui/Button";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application error:", error);
  }, [error]);

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <div className="max-w-md w-full p-8 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-200 dark:border-amber-800">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div>
          <h2 className="text-xl font-bold tracking-tight">Something went wrong</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {error?.message || "An unexpected error occurred while loading this page."}
          </p>
        </div>

        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            onClick={() => reset()}
            className="flex items-center gap-2 bg-[#4A154B] hover:bg-[#3F0E40] text-white"
          >
            <RefreshCw className="w-4 h-4" />
            Try again
          </Button>

          <Link href="/login">
            <Button variant="outline" className="flex items-center gap-2">
              <Home className="w-4 h-4" />
              Go to Login
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
