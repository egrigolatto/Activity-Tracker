"use client";

import { useState, useTransition } from "react";
import { deleteActivityAction } from "./actions";

// Borrado con confirmación en dos pasos (D-08/RF-10): sin window.confirm, el
// segundo clic es explícito. El texto menciona las sesiones (el service ya
// provee sessionCount para cuando exista la tabla, Fase 5).
export function DeleteButton({
  id,
  name,
  sessionCount,
}: {
  id: string;
  name: string;
  sessionCount: number;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="rounded-full px-3 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
      >
        Eliminar
      </button>
    );
  }

  return (
    <form action={deleteActivityAction} className="contents">
      <input type="hidden" name="id" value={id} />
      <span className="flex flex-wrap items-center gap-2 text-xs text-red-600 dark:text-red-400">
        ¿Eliminar «{name}»
        {sessionCount > 0
          ? ` y sus ${sessionCount} sesiones`
          : " (sin sesiones todavía)"}
        ?
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-red-600 px-3 py-1 font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
        >
          {pending ? "Eliminando…" : "Sí, eliminar"}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="rounded-full border border-black/15 px-3 py-1 font-medium text-inherit transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
        >
          Cancelar
        </button>
      </span>
    </form>
  );
}
