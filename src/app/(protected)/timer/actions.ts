"use server";

// Acciones del temporizador: envoltorios de sesión sobre SessionService con
// el userId del DAL (RNF-02). Devuelven DTOs JSON (fechas como epoch ms).

import { getCurrentUser } from "@/server/authz";
import {
  finishSession,
  pauseFocusing,
  reconcileOpenSession,
  resolveInterruptedSession,
  resumeFocusing,
  startSession,
  touchLastSeen,
} from "@/server/session-service";
import { toSessionDto, type SessionDto } from "@/lib/session-dto";
import type { PomodoroConfig } from "@/lib/pomodoro-config";

export type { SessionDto } from "@/lib/session-dto";

export type ActionOutcome<T> =
  { ok: true; data: T } | { ok: false; error: string; message?: string };

async function uid(): Promise<string | null> {
  const user = await getCurrentUser();
  return user?.id ?? null;
}

function fail(r: {
  ok: false;
  error: string;
  message?: string;
}): ActionOutcome<never> {
  return { ok: false, error: r.error, message: r.message };
}

export async function startTimerAction(input: {
  id: string;
  activityId: string;
  mode: "pomodoro" | "custom";
  config?: PomodoroConfig;
}): Promise<ActionOutcome<SessionDto>> {
  const userId = await uid();
  if (!userId) return { ok: false, error: "unauthenticated" };
  const r = await startSession(userId, input);
  return r.ok ? { ok: true, data: toSessionDto(r.data) } : fail(r);
}

export async function pauseTimerAction(
  sessionId: string,
): Promise<ActionOutcome<SessionDto | null>> {
  const userId = await uid();
  if (!userId) return { ok: false, error: "unauthenticated" };
  const r = await pauseFocusing(userId, sessionId);
  return r.ok ? { ok: true, data: toSessionDto(r.data) } : fail(r);
}

export async function resumeTimerAction(
  sessionId: string,
): Promise<ActionOutcome<SessionDto | null>> {
  const userId = await uid();
  if (!userId) return { ok: false, error: "unauthenticated" };
  const r = await resumeFocusing(userId, sessionId);
  return r.ok ? { ok: true, data: toSessionDto(r.data) } : fail(r);
}

export async function finishTimerAction(
  sessionId: string,
  comment: string,
): Promise<ActionOutcome<{ saved: boolean; totalMs: number }>> {
  const userId = await uid();
  if (!userId) return { ok: false, error: "unauthenticated" };
  const r = await finishSession(userId, sessionId, comment.trim() || undefined);
  if (!r.ok) return fail(r);
  return r.saved
    ? { ok: true, data: { saved: true, totalMs: r.data.totalMs } }
    : { ok: true, data: { saved: false, totalMs: 0 } };
}

/** Señal de vida del navegador (latido ~45 s) — D-05: recargas no parten foco. */
export async function keepAliveTimerAction(
  sessionId: string,
): Promise<ActionOutcome<true>> {
  const userId = await uid();
  if (!userId) return { ok: false, error: "unauthenticated" };
  await touchLastSeen(userId, sessionId);
  return { ok: true, data: true };
}

/** Al montar/visibilizar: aplica la política de reconciliación (D-05). */
export async function reconcileTimerAction(): Promise<
  ActionOutcome<SessionDto | null>
> {
  const userId = await uid();
  if (!userId) return { ok: false, error: "unauthenticated" };
  const r = await reconcileOpenSession(userId);
  if (!r.ok) return fail(r);
  return { ok: true, data: r.data ? toSessionDto(r.data) : null };
}

export async function resolveInterruptedAction(input: {
  sessionId: string;
  choice: "save" | "discard";
  confirmedMinutes?: number;
  comment?: string;
}): Promise<ActionOutcome<SessionDto | null>> {
  const userId = await uid();
  if (!userId) return { ok: false, error: "unauthenticated" };
  const r = await resolveInterruptedSession(userId, input);
  return r.ok
    ? { ok: true, data: r.data ? toSessionDto(r.data) : null }
    : fail(r);
}
