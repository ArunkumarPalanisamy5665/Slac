import { NextRequest, NextResponse } from "next/server";
import { shouldSetSecureCookie } from "../../../../lib/auth-cookies";

const BACKEND_URL =
  process.env.INTERNAL_BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://localhost:3000";

async function handleProxy(
  req: NextRequest,
  params: Promise<{ path: string[] }>,
) {
  const { path } = await params;
  const endpoint = path.join("/");
  const url = new URL(req.url);
  const targetUrl = `${BACKEND_URL}/api/v1/${endpoint}${url.search}`;

  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  let accessToken = req.cookies.get("slac_access_token")?.value;
  const refreshToken = req.cookies.get("slac_refresh_token")?.value;

  const contentType = req.headers.get("content-type");
  let bodyData: any = undefined;

  if (["POST", "PUT", "PATCH"].includes(req.method)) {
    try {
      bodyData = await req.text();
    } catch {
      bodyData = undefined;
    }
  }

  async function executeRequest(token?: string) {
    return fetch(targetUrl, {
      method: req.method,
      headers: {
        ...(contentType && { "Content-Type": contentType }),
        ...(token && { Authorization: `Bearer ${token}` }),
        "x-request-id": requestId,
      },
      body: bodyData,
    });
  }

  let backendRes = await executeRequest(accessToken);

  // If 401 unauthorized and refresh token is available, try refreshing token
  if (backendRes.status === 401 && refreshToken) {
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

        // Retry the original request with the new access token
        backendRes = await executeRequest(accessToken);

        const data = await backendRes.json();
        const response = NextResponse.json(data, {
          status: backendRes.status,
        });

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
      // Refresh failed, proceed to return original 401
    }
  }

  let data;
  try {
    data = await backendRes.json();
  } catch {
    data = { success: backendRes.ok, message: backendRes.statusText };
  }

  return NextResponse.json(data, { status: backendRes.status });
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return handleProxy(req, params);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return handleProxy(req, params);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return handleProxy(req, params);
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return handleProxy(req, params);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return handleProxy(req, params);
}
