/**
 * Centralized backend URL resolution for Next.js server routes & client socket.
 */
export function getBackendUrl(): string {
  return (
    process.env.INTERNAL_BACKEND_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
}

export function getSocketUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SOCKET_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
}
