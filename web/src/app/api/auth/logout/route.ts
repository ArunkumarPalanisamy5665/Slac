import { NextRequest, NextResponse } from "next/server";

import { getBackendUrl } from "../../../../lib/env";

const BACKEND_URL = getBackendUrl();

export async function POST(req: NextRequest) {
  const token = req.cookies.get("slac_access_token")?.value;
  const refreshToken = req.cookies.get("slac_refresh_token")?.value;

  try {
    if (token) {
      await fetch(`${BACKEND_URL}/api/v1/auth/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refreshToken }),
      });
    }
  } catch {
    // Ignore network errors on logout
  }

  const response = NextResponse.json({
    success: true,
    message: "Logged out successfully",
    data: null,
  });

  response.cookies.delete("slac_access_token");
  response.cookies.delete("slac_refresh_token");

  return response;
}
