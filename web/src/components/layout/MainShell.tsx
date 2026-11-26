"use client";

import React, { useState, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { WorkspaceSidebar } from "./WorkspaceSidebar";
import { ChannelsSidebar } from "./ChannelsSidebar";
import { MobileSidebar } from "./MobileSidebar";
import { CreateChannelModal } from "../modals/CreateChannelModal";
import { CreateWorkspaceModal } from "../modals/CreateWorkspaceModal";
import { NewDirectMessageModal } from "../modals/NewDirectMessageModal";
import { IncomingCallModal } from "../chat/IncomingCallModal";
import { CallModal } from "../chat/CallModal";
import { FloatingHuddleBar } from "../chat/FloatingHuddleBar";
import { HuddleModal } from "../chat/HuddleModal";
import { IncomingCallData } from "../../context/SocketContext";
import { useRouter, useParams } from "next/navigation";

interface MainShellProps {
  children: React.ReactNode;
}

export const MainShell: React.FC<MainShellProps> = ({ children }) => {
  const { user, loading } = useAuth();
  const { isMobileNavOpen, setIsMobileNavOpen } = useWorkspace();
  const router = useRouter();
  const params = useParams();

  const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false);
  const [isCreateWorkspaceOpen, setIsCreateWorkspaceOpen] = useState(false);
  const [isNewDMOpen, setIsNewDMOpen] = useState(false);
  const [activeIncomingCall, setActiveIncomingCall] = useState<IncomingCallData | null>(null);

  const isChatActive = Boolean(params?.channelId || params?.conversationId);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#3F0E40] text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-white/30 border-t-white rounded-full animate-spin" />
          <p className="text-sm font-bold tracking-wide">Launching Slac...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-white dark:bg-slate-900">
      {/* 1. Desktop Sidebars (Always visible on md: screens and above) */}
      <div className="hidden md:flex flex-shrink-0 h-full">
        <WorkspaceSidebar
          onOpenCreateWorkspace={() => setIsCreateWorkspaceOpen(true)}
        />
        <ChannelsSidebar
          onOpenCreateChannel={() => setIsCreateChannelOpen(true)}
          onOpenNewDM={() => setIsNewDMOpen(true)}
          onOpenCreateWorkspace={() => setIsCreateWorkspaceOpen(true)}
        />
      </div>

      {/* 2. Mobile Slide-Over Navigation Drawer (Unified single-column mobile UI) */}
      {isMobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex animate-in fade-in duration-200">
          {/* Dark Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileNavOpen(false)}
          />

          {/* Drawer Content: Single unified MobileSidebar */}
          <div className="relative flex h-full shadow-2xl z-10 animate-in slide-in-from-left duration-200 flex-shrink-0">
            <MobileSidebar
              isDrawer={true}
              className="w-[310px] max-w-[85vw]"
              onOpenCreateChannel={() => {
                setIsMobileNavOpen(false);
                setIsCreateChannelOpen(true);
              }}
              onOpenNewDM={() => {
                setIsMobileNavOpen(false);
                setIsNewDMOpen(true);
              }}
              onOpenCreateWorkspace={() => {
                setIsMobileNavOpen(false);
                setIsCreateWorkspaceOpen(true);
              }}
            />
          </div>
        </div>
      )}

      {/* 3. Mobile Root Workspace View (When no channel/DM is currently open) */}
      {!isChatActive && (
        <div className="flex md:hidden flex-1 h-full w-full overflow-hidden bg-[#350d36]">
          <MobileSidebar
            isDrawer={false}
            className="w-full max-w-full border-r-0"
            onOpenCreateChannel={() => setIsCreateChannelOpen(true)}
            onOpenNewDM={() => setIsNewDMOpen(true)}
            onOpenCreateWorkspace={() => setIsCreateWorkspaceOpen(true)}
          />
        </div>
      )}

      {/* 4. Main Center Content Pane (Full width on mobile when chat is active) */}
      <main
        className={`flex-1 flex flex-col min-w-0 bg-white dark:bg-slate-900 relative ${
          !isChatActive ? "hidden md:flex" : "flex"
        }`}
      >
        {children}
      </main>

      {/* Modals */}
      <CreateChannelModal
        isOpen={isCreateChannelOpen}
        onClose={() => setIsCreateChannelOpen(false)}
      />
      <CreateWorkspaceModal
        isOpen={isCreateWorkspaceOpen}
        onClose={() => setIsCreateWorkspaceOpen(false)}
      />
      <NewDirectMessageModal
        isOpen={isNewDMOpen}
        onClose={() => setIsNewDMOpen(false)}
      />

      {/* Global Incoming Call Banner & Ring Tone */}
      <IncomingCallModal onAccept={(call) => setActiveIncomingCall(call)} />

      {/* Global In-App Video & Audio Call Modal for Answered Calls */}
      {activeIncomingCall && (
        <CallModal
          isOpen={Boolean(activeIncomingCall)}
          onClose={() => setActiveIncomingCall(null)}
          targetUserId={activeIncomingCall.callerId}
          partnerName={activeIncomingCall.callerName || "Teammate"}
          partnerAvatar={activeIncomingCall.callerAvatar}
          conversationId={activeIncomingCall.conversationId}
          isVideoDefault={activeIncomingCall.isVideo}
          callId={activeIncomingCall.callId}
          channelName={activeIncomingCall.channelName}
          incomingOffer={activeIncomingCall.offer}
        />
      )}

      {/* Slack-style Persistent Floating Huddle Bar across channels */}
      <FloatingHuddleBar />

      {/* Expanded Multi-Participant Video Conference & Screen Sharing Modal */}
      <HuddleModal />
    </div>
  );
};
