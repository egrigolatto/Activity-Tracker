import { Suspense } from "react";
import type { Metadata } from "next";
import { AccountContent } from "./account-content";

export const metadata: Metadata = { title: "Mi cuenta — Activity Tracker" };

// cacheComponents: la lectura de sesión debe ir tras un límite <Suspense>
// (auth() lee cookies en request-time). El shell es estático; solo el bloque
// de sesión se resuelve por request. Guía: authentication-with-cache-components.
export default function AccountPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Mi cuenta</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando…</p>}>
        <AccountContent />
      </Suspense>
    </main>
  );
}
