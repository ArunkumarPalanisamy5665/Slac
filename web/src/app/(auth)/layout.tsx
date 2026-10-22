import React from "react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-slate-950 via-[#2E082E] to-slate-900 text-slate-100">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
