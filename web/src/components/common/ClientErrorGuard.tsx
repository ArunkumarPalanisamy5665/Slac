"use client";

import { useEffect } from "react";

export function ClientErrorGuard() {
  useEffect(() => {
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const isAbort =
        reason?.name === "AbortError" ||
        reason?.code === 20 ||
        reason?.message?.includes("aborted") ||
        reason?.message?.includes("The operation was aborted");

      if (isAbort) {
        // Prevent Turbopack development overlay from capturing standard media/network aborts
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    const handleError = (event: ErrorEvent) => {
      const err = event.error;
      const msg = event.message || "";
      const isAbort =
        err?.name === "AbortError" ||
        err?.code === 20 ||
        msg.includes("aborted") ||
        msg.includes("The operation was aborted");

      if (isAbort) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    // Use capture phase (true) so this handler runs before Turbopack dev overlay listeners
    window.addEventListener("unhandledrejection", handleUnhandledRejection, true);
    window.addEventListener("error", handleError, true);

    return () => {
      window.removeEventListener("unhandledrejection", handleUnhandledRejection, true);
      window.removeEventListener("error", handleError, true);
    };
  }, []);

  return null;
}
