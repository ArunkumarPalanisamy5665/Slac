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

    // 1. Register with backend
    const regRes = await fetch(`${BACKEND_URL}/api/v1/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-request-id": requestId,
      },
      body: JSON.stringify({
        email: body.email,
        password: body.password,
        displayName: body.displayName,
      }),
    });

    const regData = await regRes.json();

    if (!regRes.ok || !regData.success) {
      return NextResponse.json(regData, { status: regRes.status });
    }

    // 2. Automatically log in to establish session
    const loginRes = await fetch(`${BACKEND_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-request-id": requestId,
      },
      body: JSON.stringify({
        email: body.email,
        password: body.password,
        isMobile: true,
      }),
    });

    const loginData = await loginRes.json();

    if (!loginRes.ok || !loginData.success) {
      return NextResponse.json(regData, { status: 201 });
    }

    const { user, accessToken, refreshToken } = loginData.data;

    const response = NextResponse.json({
      success: true,
      message: "Account registered successfully",
      data: { user },
      meta: { requestId },
    });

    const isSecure = shouldSetSecureCookie(req);

    response.cookies.set("slac_access_token", accessToken, {
      httpOnly: true,
      secure: isSecure,
      sameSite: "lax",
      path: "/",
      maxAge: 15 * 60,
    });

    if (refreshToken) {
      response.cookies.set("slac_refresh_token", refreshToken, {
        httpOnly: true,
        secure: isSecure,
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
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
