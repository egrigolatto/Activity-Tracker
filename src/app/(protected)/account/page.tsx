import { Suspense } from "react";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { AccountContent } from "./account-content";

export const metadata: Metadata = { title: "Mi cuenta — Activity Tracker" };

// cacheComponents: la lectura de sesión debe ir tras un límite <Suspense>
// (auth() lee cookies en request-time). El shell es estático; solo el bloque
// de sesión se resuelve por request. Guía: authentication-with-cache-components.
export default function AccountPage() {
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-4 py-10 sm:py-16"
    >
      <BackLink href="/">Volver al inicio</BackLink>
      <div className="space-y-6 rounded-2xl border border-black/[0.08] bg-white/85 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_24px_48px_-32px_rgba(0,0,0,0.22)] backdrop-blur-sm sm:p-8 dark:border-white/10 dark:bg-zinc-900/70 dark:shadow-none">
        <h1 className="text-2xl font-semibold tracking-tight">Mi cuenta</h1>
        <Suspense fallback={<p className="text-sm text-zinc-500">Cargando…</p>}>
          <AccountContent />
        </Suspense>
      </div>
    </main>
  );
}
