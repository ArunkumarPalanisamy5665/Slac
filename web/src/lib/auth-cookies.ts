import { NextRequest } from "next/server";

export function shouldSetSecureCookie(req: NextRequest): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;

  const host = req.headers.get("host") || "";
  // In local development or when accessed via localhost/127.0.0.1, never mark cookie as secure.
  // Safari / WebKit strictly rejects and drops secure cookies over http://.
  if (host.includes("localhost") || host.includes("127.0.0.1")) {
    return false;
  }

  const proto = req.headers.get("x-forwarded-proto") || req.nextUrl.protocol;
  return proto.startsWith("https");
}
