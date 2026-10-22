import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL =
  process.env.INTERNAL_BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://localhost:3000";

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
