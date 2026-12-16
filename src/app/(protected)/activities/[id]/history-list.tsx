"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatDuration } from "@/lib/history";
import { deleteSessionAction, updateSessionCommentAction } from "./actions";

// Historial cronológico editable (RF-29..32, D-14): comentario editable in
// situ y borrado con confirmación en dos pasos (sin window.confirm). Tras
// cada mutación se refresca el server component: los derivados se recalculan
// en consulta (RNF-12).

export type HistoryItemDto = {
  id: string;
  mode: "pomodoro" | "custom";
  startedAt: number;
  endedAt: number | null;
  comment: string | null;
  totalMs: number;
  intervalCount: number;
};

const dateFmt = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function HistoryList({
  activityId,
  items,
}: {
  activityId: string;
  items: HistoryItemDto[];
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  if (items.length === 0) {
    return (
      <p
        data-testid="history-empty"
        className="rounded-2xl border border-dashed border-black/15 bg-white/50 p-8 dark:bg-white/[0.02] text-center text-sm text-zinc-600 dark:border-white/15 dark:text-zinc-400"
      >
        Todavía no hay sesiones registradas.
      </p>
    );
  }

  function startEdit(item: HistoryItemDto) {
    setError(null);
    setConfirmingId(null);
    setEditingId(item.id);
    setDraft(item.comment ?? "");
  }

  function startDelete(id: string) {
    setError(null);
    setEditingId(null);
    setConfirmingId(id);
  }

  function saveComment(sessionId: string) {
    setPendingId(sessionId);
    setError(null);
    startTransition(async () => {
      try {
        const r = await updateSessionCommentAction({
          activityId,
          sessionId,
          comment: draft,
        });
        if (!r.ok) {
          setError(r.message);
          return;
        }
        setEditingId(null);
        router.refresh();
      } catch {
        setError("No se pudo guardar el comentario. Probá de nuevo.");
      } finally {
        setPendingId(null);
      }
    });
  }

  function removeSession(sessionId: string) {
    setPendingId(sessionId);
    setError(null);
    startTransition(async () => {
      try {
        const r = await deleteSessionAction({ activityId, sessionId });
        if (!r.ok) {
          setError(r.message);
          return;
        }
        setConfirmingId(null);
        router.refresh();
      } catch {
        setError("No se pudo eliminar la sesión. Probá de nuevo.");
      } finally {
        setPendingId(null);
      }
    });
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <ul className="space-y-3" data-testid="history-list">
        {items.map((item) => {
          const busy = pendingId === item.id;
          return (
            <li
              key={item.id}
              data-testid="history-item"
              className="rounded-2xl border border-black/[0.08] bg-white p-5 shadow-sm dark:border-white/10 dark:bg-zinc-900"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p
                    className="text-sm font-medium tabular-nums"
                    data-testid="history-date"
                  >
                    {dateFmt.format(new Date(item.startedAt))}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {item.mode === "pomodoro" ? "Pomodoro" : "Personalizado"}
                    {item.intervalCount > 1
                      ? ` · ${item.intervalCount} tramos`
                      : ""}
                    {" · "}
                    <span
                      data-testid="history-duration"
                      className="tabular-nums"
                    >
                      {formatDuration(item.totalMs)}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    disabled={busy}
                    className="rounded-full border border-black/15 px-3 py-1 text-xs font-medium transition-colors hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/10"
                  >
                    Editar comentario
                  </button>
                  <button
                    type="button"
                    onClick={() => startDelete(item.id)}
                    disabled={busy}
                    className="rounded-full px-3 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    Eliminar
                  </button>
                </div>
              </div>

              {editingId === item.id ? (
                <form
                  className="mt-3 space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveComment(item.id);
                  }}
                >
                  <label
                    className="block text-xs font-medium"
                    htmlFor={`comment-${item.id}`}
                  >
                    Comentario
                  </label>
                  <textarea
                    id={`comment-${item.id}`}
                    rows={3}
                    maxLength={2000}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="¿Dónde quedaste? (opcional)"
                    className="w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-black"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-full bg-black px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                    >
                      {busy ? "Guardando…" : "Guardar comentario"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      disabled={busy}
                      className="rounded-full border border-black/15 px-4 py-1.5 text-xs font-medium hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/10"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : item.comment ? (
                <p
                  data-testid="session-comment"
                  className="mt-3 whitespace-pre-wrap text-sm text-zinc-700 dark:text-zinc-300"
                >
                  {item.comment}
                </p>
              ) : (
                <p className="mt-3 text-sm text-zinc-400 italic">
                  Sin comentario
                </p>
              )}

              {confirmingId === item.id && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-red-600 dark:text-red-400">
                  ¿Eliminar esta sesión? Se recalcularán los totales.
                  <button
                    type="button"
                    onClick={() => removeSession(item.id)}
                    disabled={busy}
                    className="rounded-full bg-red-600 px-3 py-1 font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                  >
                    {busy ? "Eliminando…" : "Sí, eliminar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingId(null)}
                    disabled={busy}
                    className="rounded-full border border-black/15 px-3 py-1 font-medium text-inherit transition-colors hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/10"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
