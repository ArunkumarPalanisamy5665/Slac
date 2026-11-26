"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

export default function ReceivedInvitationsRedirect() {
  const params = useParams();
  const router = useRouter();
  const workspaceId = params?.workspaceId as string;

  useEffect(() => {
    router.replace(`/${workspaceId}/invitations?tab=received`);
  }, [workspaceId, router]);

  return null;
}
