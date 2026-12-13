import Link from "next/link";

export default function HomePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-8 text-center">
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          Activity Tracker
        </h1>
        <p className="max-w-md text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          Tus proyectos, cursos y aprendizajes en un solo lugar. Descubrí qué
          hace tiempo no tocás, retomá donde lo dejaste y medí tu tiempo real de
          concentración.
        </p>
      </div>
      <div className="flex gap-3">
        <Link
          href="/register"
          className="rounded-full bg-black px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          Crear cuenta
        </Link>
        <Link
          href="/login"
          className="rounded-full border border-black/15 px-5 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
        >
          Iniciar sesión
        </Link>
      </div>
    </main>
  );
}
