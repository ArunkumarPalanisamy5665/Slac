"use client";

import React, { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { apiClient } from "../../lib/api-client";
import { useAuth } from "../../context/AuthContext";
import { Shield, Check, ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";

function AcceptInviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const token = searchParams.get("token") || "";
  const workspaceId = searchParams.get("workspaceId") || "";

  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleAccept = async () => {
    if (!token || !workspaceId) {
      setError("Invalid invitation link. Missing token or workspace parameter.");
      return;
    }

    setAccepting(true);
    setError(null);
    try {
      await apiClient.acceptInvitation(token, workspaceId);
      setSuccess(true);
      setTimeout(() => {
        window.location.href = `/${workspaceId}`;
      }, 1000);
    } catch (err: any) {
      setError(err.message || "Failed to accept invitation");
    } finally {
      setAccepting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-950">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
      </div>
    );
  }

  if (!user) {
    const returnParams = new URLSearchParams();
    if (token) returnParams.set("token", token);
    if (workspaceId) returnParams.set("workspaceId", workspaceId);
    const returnPath = encodeURIComponent(`/accept-invite?${returnParams.toString()}`);

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-4">
            <Shield className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-slate-100">
            Sign In to Accept Invitation
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
            Please log in or create an account with your invited email address to join this workspace.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Link
              href={`/login?redirect=${returnPath}`}
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors"
            >
              Sign In
            </Link>
            <Link
              href={`/register?redirect=${returnPath}`}
              className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 transition-colors"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl p-8 max-w-md w-full text-center">
        <div className="w-16 h-16 rounded-2xl bg-purple-50 dark:bg-purple-950/40 text-[#4F46E5] dark:text-purple-400 flex items-center justify-center mx-auto mb-4">
          <Shield className="w-8 h-8" />
        </div>

        <h2 className="text-xl font-black text-slate-900 dark:text-slate-100">
          Workspace Invitation
        </h2>

        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
          You have been invited to collaborate in this workspace as{" "}
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {user.email}
          </span>
          .
        </p>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-medium">
            {error}
          </div>
        )}

        {success ? (
          <div className="mt-6 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>Welcome! Redirecting you to workspace...</span>
          </div>
        ) : (
          <button
            onClick={handleAccept}
            disabled={accepting || !token || !workspaceId}
            className="mt-6 w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {accepting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Joining Workspace...</span>
              </>
            ) : (
              <>
                <span>Accept & Join Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-950">
          <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
        </div>
      }
    >
      <AcceptInviteContent />
    </Suspense>
  );
}
