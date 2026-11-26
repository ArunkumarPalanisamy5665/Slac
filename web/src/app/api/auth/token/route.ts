import { NextRequest, NextResponse } from "next/server";
import { shouldSetSecureCookie } from "../../../../lib/auth-cookies";

const BACKEND_URL =
  process.env.INTERNAL_BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://localhost:3000";

export async function GET(req: NextRequest) {
  let accessToken = req.cookies.get("slac_access_token")?.value;
  const refreshToken = req.cookies.get("slac_refresh_token")?.value;

  if (!accessToken && !refreshToken) {
    return NextResponse.json(
      { success: false, error: "Unauthenticated" },
      { status: 401 },
    );
  }

  if (!accessToken && refreshToken) {
    // Attempt refresh
    try {
      const refreshRes = await fetch(`${BACKEND_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken, isMobile: true }),
      });
      const refreshData = await refreshRes.json();
      if (refreshRes.ok && refreshData.success) {
        accessToken = refreshData.data.accessToken;
        const res = NextResponse.json({
          success: true,
          token: accessToken,
        });
        const isSecure = shouldSetSecureCookie(req);
        res.cookies.set("slac_access_token", accessToken!, {
          httpOnly: true,
          secure: isSecure,
          sameSite: "lax",
          path: "/",
          maxAge: 15 * 60,
        });
        if (refreshData.data.refreshToken) {
          res.cookies.set(
            "slac_refresh_token",
            refreshData.data.refreshToken,
            {
              httpOnly: true,
              secure: isSecure,
              sameSite: "lax",
              path: "/",
              maxAge: 7 * 24 * 60 * 60,
            },
          );
        }
        return res;
      }
    } catch {
      return NextResponse.json(
        { success: false, error: "Token refresh failed" },
        { status: 401 },
      );
    }
  }

  return NextResponse.json({
    success: true,
    token: accessToken,
  });
}
