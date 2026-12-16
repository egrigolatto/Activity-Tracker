import Link from "next/link";
import { BackLink } from "@/components/back-link";

// 404 propio (RNF-14/UX): recurso inexistente o ajeno (RF-05: mismo trato).
export default function NotFound() {
  return (
    <main
      id="main"
      className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-20 text-center"
    >
      <p className="text-sm font-medium text-zinc-500">404</p>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
        Página no encontrada
      </h1>
      <p className="max-w-sm text-sm text-zinc-600 dark:text-zinc-400">
        El recurso no existe o no tenés acceso.
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/activities"
          className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Ir a mis actividades
        </Link>
        <BackLink href="/">Volver al inicio</BackLink>
      </div>
    </main>
  );
}
