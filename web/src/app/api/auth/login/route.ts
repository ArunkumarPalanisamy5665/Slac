import { NextRequest, NextResponse } from "next/server";
import { shouldSetSecureCookie } from "../../../../lib/auth-cookies";

const BACKEND_URL =
  process.env.INTERNAL_BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://localhost:3000";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const requestId = req.headers.get("x-request-id") || crypto.randomUUID();

    const backendRes = await fetch(`${BACKEND_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-request-id": requestId,
      },
      body: JSON.stringify({
        email: body.email,
        password: body.password,
        isMobile: true, // receive both tokens in payload
      }),
    });

    const data = await backendRes.json();

    if (!backendRes.ok || !data.success) {
      return NextResponse.json(data, { status: backendRes.status });
    }

    const { user, accessToken, refreshToken } = data.data;

    const response = NextResponse.json({
      success: true,
      message: "Login successful",
      data: { user },
      meta: { requestId },
    });

    const isSecure = shouldSetSecureCookie(req);

    // Set secure HTTP-only cookies
    response.cookies.set("slac_access_token", accessToken, {
      httpOnly: true,
      secure: isSecure,
      sameSite: "lax",
      path: "/",
      maxAge: 15 * 60, // 15 minutes
    });

    if (refreshToken) {
      response.cookies.set("slac_refresh_token", refreshToken, {
        httpOnly: true,
        secure: isSecure,
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60, // 7 days
      });
    }

    return response;
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        message: "Failed to connect to authentication service",
        error: { code: "NETWORK_ERROR", details: error.message },
      },
      { status: 502 },
    );
  }
}
