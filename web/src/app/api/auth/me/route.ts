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
      {
        success: false,
        message: "Unauthenticated",
        error: { code: "UNAUTHORIZED" },
      },
      { status: 401 },
    );
  }

  // Helper function to fetch profile with a given access token
  async function fetchProfile(token: string) {
    return fetch(`${BACKEND_URL}/api/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  }

  let res: Response | null = null;

  if (accessToken) {
    res = await fetchProfile(accessToken);
  }

  // If accessToken missing or expired (401), try refresh
  if ((!res || res.status === 401) && refreshToken) {
    try {
      const refreshRes = await fetch(`${BACKEND_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken, isMobile: true }),
      });

      const refreshData = await refreshRes.json();

      if (refreshRes.ok && refreshData.success) {
        accessToken = refreshData.data.accessToken;
        const newRefreshToken = refreshData.data.refreshToken;

        // Retry profile fetch with new token
        res = await fetchProfile(accessToken!);
        const profileData = await res.json();

        const response = NextResponse.json(profileData, { status: res.status });

        const isSecure = shouldSetSecureCookie(req);

        response.cookies.set("slac_access_token", accessToken!, {
          httpOnly: true,
          secure: isSecure,
          sameSite: "lax",
          path: "/",
          maxAge: 15 * 60,
        });

        if (newRefreshToken) {
          response.cookies.set("slac_refresh_token", newRefreshToken, {
            httpOnly: true,
            secure: isSecure,
            sameSite: "lax",
            path: "/",
            maxAge: 7 * 24 * 60 * 60,
          });
        }

        return response;
      }
    } catch {
      // Refresh failed
    }
  }

  if (!res || !res.ok) {
    const errorResponse = NextResponse.json(
      {
        success: false,
        message: "Session expired or invalid",
        error: { code: "UNAUTHORIZED" },
      },
      { status: 401 },
    );
    errorResponse.cookies.delete("slac_access_token");
    errorResponse.cookies.delete("slac_refresh_token");
    return errorResponse;
  }

  const data = await res.json();
  return NextResponse.json(data);
}
