"use client";

import React, { useEffect } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useRouter, useParams } from "next/navigation";
import { MainShell } from "../../components/layout/MainShell";
import { Hash } from "lucide-react";

export default function WorkspaceIndexPage() {
  const { channels, loadingChannels } = useWorkspace();
  const router = useRouter();
  const params = useParams();
  const workspaceId = params?.workspaceId as string;

  useEffect(() => {
    if (!loadingChannels && channels.length > 0) {
      const general = channels.find((c) => c.name === "general") || channels[0];
      router.push(`/${workspaceId}/channels/${general.id}`);
    }
  }, [channels, loadingChannels, workspaceId, router]);

  return (
    <MainShell>
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500">
        {loadingChannels ? (
          <div className="flex flex-col items-center gap-2">
            <div className="w-6 h-6 border-2 border-[#4F46E5] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs">Loading channels...</p>
          </div>
        ) : (
          <div>
            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mx-auto mb-3">
              <Hash className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">
              Select or create a channel
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Choose a channel from the sidebar to start collaborating.
            </p>
          </div>
        )}
      </div>
    </MainShell>
  );
}
