"use client";

// Temporizador (T5.4b). La verdad temporal vive en el SERVIDOR (session-time);
// este componente solo: (1) dispara eventos en las transiciones, (2) muestra
// un countdown con setInterval, (3) conserva un snapshot en localStorage como
// acelerador del display entre recargas (RNF-15: nunca es fuente de verdad).

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ActionOutcome, SessionDto } from "./actions";
import {
  finishTimerAction,
  keepAliveTimerAction,
  pauseTimerAction,
  reconcileTimerAction,
  resolveInterruptedAction,
  resumeTimerAction,
  startTimerAction,
} from "./actions";
import type { PomodoroConfig } from "@/lib/pomodoro-config";
import {
  formatClock,
  nextPhase,
  phaseDurationMs,
  remainingMs,
  type Phase,
} from "@/lib/pomodoro-machine";
import { POMODORO_DEFAULTS } from "@/lib/pomodoro-config";

const SNAPSHOT_KEY = "at:timer";

type UiState = {
  sessionId: string;
  mode: "pomodoro" | "custom";
  config: PomodoroConfig & { customMin?: number };
  phase: Phase;
  cycle: number;
  deadlineAt: number | null;
  paused: boolean;
  pausedRemaining: number;
};

type Snapshot = UiState & { savedAt: number };

function deriveFromServer(s: SessionDto): UiState {
  const config = s.pomodoroConfig ?? { ...POMODORO_DEFAULTS };
  const open = s.intervals.find((i) => i.endedAt === null);
  const lastClosed = [...s.intervals].reverse().find((i) => i.endedAt);
  const phase: Phase = "focus";
  const deadlineAt = open
    ? open.startedAt + phaseDurationMs("focus", config)
    : null;
  const pausedRemaining =
    !open && lastClosed?.endedAt
      ? phaseDurationMs("focus", config) // sin señal de pausa: se muestra congelado
      : phaseDurationMs("focus", config);
  return {
    sessionId: s.id,
    mode: s.mode,
    config,
    phase,
    cycle: 1,
    deadlineAt,
    paused: !open,
    pausedRemaining,
  };
}

export function TimerApp({
  activity,
  initialSession,
}: {
  activity: { id: string; name: string; categoryName: string };
  initialSession: SessionDto | null;
}) {
  const router = useRouter();
  const [ui, setUi] = useState<UiState | null>(() => {
    if (initialSession?.status === "running") {
      const snap = readSnapshot();
      if (snap && snap.sessionId === initialSession.id) return snap;
      return deriveFromServer(initialSession);
    }
    return null;
  });
  const [interrupted, setInterrupted] = useState<SessionDto | null>(
    initialSession?.status === "interrupted" ? initialSession : null,
  );
  const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState<"pomodoro" | "custom">("pomodoro");
  const [cfg, setCfg] = useState({ ...POMODORO_DEFAULTS, customMin: 30 });
  const [finishOpen, setFinishOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [confirmedMin, setConfirmedMin] = useState("");
  const busy = useRef(false);

  // --- snapshot (acelerador de display) ---
  useEffect(() => {
    if (ui) saveSnapshot({ ...ui, savedAt: Date.now() });
    else clearSnapshot();
  }, [ui]);

  // --- reloj de display ---
  useEffect(() => {
    if (!ui || ui.paused) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [ui, ui?.paused]);

  // --- señal de vida al servidor (~45 s): recargas no parten la corrida,
  // suspensión larga sí la marca interrupted (D-05) ---
  const activeSessionId = ui?.sessionId ?? null;
  useEffect(() => {
    if (!activeSessionId) return;
    const id = setInterval(
      () => void keepAliveTimerAction(activeSessionId),
      45_000,
    );
    return () => clearInterval(id);
  }, [activeSessionId]);

  // --- reconciliación al montar/volver a la pestaña (D-05) ---
  const uiRef = useRef<UiState | null>(ui);
  useEffect(() => {
    uiRef.current = ui;
  }, [ui]);
  const refresh = useCallback(async () => {
    const r = await reconcileTimerAction();
    if (!r.ok) return;
    if (!r.data) {
      setUi(null);
      setInterrupted(null);
      return;
    }
    if (r.data.status === "interrupted") {
      setInterrupted(r.data);
      setUi(null);
    } else if (r.data.status === "running" && !uiRef.current) {
      const snap = readSnapshot();
      setUi(snap?.sessionId === r.data.id ? snap : deriveFromServer(r.data));
    }
  }, []);

  useEffect(() => {
    // diferido: reconcile corre tras el hydration, no como setState síncrono
    // del effect de montaje (React Compiler) — cubre pestaña-cerrada (D-05)
    Promise.resolve().then(() => refresh());
    const onVis = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [refresh]);

  // --- eventos al servidor con 1 reintento ---
  const callServer = useCallback(
    async (fn: () => Promise<ActionOutcome<unknown>>): Promise<boolean> => {
      for (let i = 0; i < 2; i++) {
        const r = await fn();
        if (r.ok) return true;
        if (r.error !== "unauthenticated") {
          setMessage(mapError(r));
          return false;
        }
        await new Promise((res) => setTimeout(res, 500));
      }
      return false;
    },
    [],
  );

  // --- arranque ---
  async function handleStart() {
    if (busy.current || ui || interrupted) return;
    busy.current = true;
    const id = crypto.randomUUID(); // D-11: id de cliente, idempotencia
    const chosen =
      mode === "pomodoro"
        ? cfg
        : { ...POMODORO_DEFAULTS, focusMin: cfg.customMin };
    const r = await startTimerAction({
      id,
      activityId: activity.id,
      mode,
      config: chosen,
    });
    busy.current = false;
    if (!r.ok) {
      setMessage(mapError(r));
      return;
    }
    setInterrupted(null);
    setUi({
      sessionId: id,
      mode,
      config: chosen,
      phase: "focus",
      cycle: 1,
      deadlineAt: Date.now() + phaseDurationMs("focus", chosen),
      paused: false,
      pausedRemaining: 0,
    });
    setMessage(null);
  }

  // --- avance de fase al vencer (solo pomodoro) ---
  const advancePhase = useCallback(
    async (state: UiState) => {
      const nxt = nextPhase(
        { phase: state.phase, cycle: state.cycle },
        state.config,
      );
      const ok = await callServer(() =>
        state.phase === "focus"
          ? pauseTimerAction(state.sessionId)
          : resumeTimerAction(state.sessionId),
      );
      if (!ok) return;
      setUi({
        ...state,
        phase: nxt.phase,
        cycle: nxt.cycle,
        deadlineAt: Date.now() + phaseDurationMs(nxt.phase, state.config),
        paused: false,
        pausedRemaining: 0,
      });
    },
    [callServer],
  );

  useEffect(() => {
    if (!ui || ui.paused || ui.deadlineAt === null) return;
    if (now < ui.deadlineAt) return;
    if (ui.mode === "custom") return; // custom no auto-termina (finalización manual)
    // diferido un microtask: la transición es efecto del reloj vencido, no del
    // render en sí (evita el setState síncrono dentro del effect — React Compiler)
    Promise.resolve().then(() => advancePhase(ui));
  }, [now, ui, advancePhase]);

  // --- pausa / reanudar manuales ---
  async function handleTogglePause() {
    if (!ui) return;
    if (ui.paused) {
      if (ui.phase === "focus") {
        const ok = await callServer(() => resumeTimerAction(ui.sessionId));
        if (!ok) return;
      }
      setUi({
        ...ui,
        paused: false,
        deadlineAt: Date.now() + ui.pausedRemaining,
        pausedRemaining: 0,
      });
    } else {
      if (ui.phase === "focus") {
        const ok = await callServer(() => pauseTimerAction(ui.sessionId));
        if (!ok) return;
      }
      setUi({
        ...ui,
        paused: true,
        pausedRemaining: remainingMs(ui, Date.now(), ui.pausedRemaining),
        deadlineAt: null,
      });
    }
  }

  // --- finalizar ---
  async function handleFinish() {
    if (!ui) return;
    const r = await finishTimerAction(ui.sessionId, comment);
    if (!r.ok) {
      setMessage(mapError(r));
      return;
    }
    setFinishOpen(false);
    clearSnapshot();
    if (!r.data.saved) {
      setMessage(
        "Sin tiempo efectivo de concentración: la sesión no se registró. (D-07)",
      );
      setUi(null);
      return;
    }
    router.push("/dashboard");
  }

  // --- resolución de interrumpida (D-05/D-17) ---
  async function handleResolve(choice: "save" | "discard") {
    if (!interrupted) return;
    const r = await resolveInterruptedAction({
      sessionId: interrupted.id,
      choice,
      confirmedMinutes:
        choice === "save" && confirmedMin !== ""
          ? Number(confirmedMin)
          : undefined,
      comment: comment.trim() || undefined,
    });
    if (!r.ok) {
      setMessage(mapError(r));
      return;
    }
    setInterrupted(null);
    setComment("");
    setConfirmedMin("");
    router.refresh();
  }

  // ---------- render ----------
  const inputCls =
    "w-16 rounded border border-black/15 bg-white px-1 py-0.5 text-center text-sm dark:border-white/20 dark:bg-black";

  if (interrupted) {
    return (
      <div
        data-testid="interrupted-panel"
        className="rounded-xl border border-yellow-500/40 bg-yellow-50 p-5 dark:bg-yellow-950/30"
      >
        <h2 className="font-semibold text-yellow-900 dark:text-yellow-100">
          Sesión interrumpida en «{activity.name}»
        </h2>
        <p className="mt-1 text-sm text-yellow-800 dark:text-yellow-200">
          El navegador estuvo cerrado un rato. Se acreditaron{" "}
          {Math.round(interrupted.totalMs / 60_000)} min automáticamente;
          confirmá el tiempo real o descartá la sesión.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-1">
            Min reales
            <input
              type="number"
              min={0}
              max={1440}
              value={confirmedMin}
              onChange={(e) => setConfirmedMin(e.target.value)}
              className={inputCls}
            />
          </label>
          <input
            placeholder="Comentario (dónde quedaste)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="min-w-40 flex-1 rounded border border-black/15 bg-white px-2 py-1 text-sm dark:border-white/20 dark:bg-black"
          />
          <button
            onClick={() => void handleResolve("save")}
            className="rounded-full bg-yellow-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-yellow-800"
          >
            Guardar sesión
          </button>
          <button
            onClick={() => void handleResolve("discard")}
            className="rounded-full border border-black/20 px-4 py-1.5 text-sm font-medium hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
          >
            Descartar
          </button>
        </div>
        {message && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {message}
          </p>
        )}
      </div>
    );
  }

  if (!ui) {
    return (
      <div className="space-y-5">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {activity.name} · {activity.categoryName}
        </p>
        <fieldset className="flex gap-2">
          <legend className="sr-only">Modo</legend>
          {(["pomodoro", "custom"] as const).map((m) => (
            <label
              key={m}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-black has-[:focus-visible]:ring-offset-2 dark:has-[:focus-visible]:ring-white dark:has-[:focus-visible]:ring-offset-black ${
                mode === m
                  ? "bg-black text-white dark:bg-white dark:text-black"
                  : "border border-black/15 hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
              }`}
            >
              <input
                type="radio"
                name="timer-mode"
                value={m}
                checked={mode === m}
                onChange={() => setMode(m)}
                className="sr-only"
              />
              {m === "pomodoro" ? "Pomodoro" : "Personalizado"}
            </label>
          ))}
        </fieldset>
        {mode === "pomodoro" ? (
          <div className="flex flex-wrap gap-4 text-sm">
            {(
              [
                ["focusMin", "Concentración"],
                ["shortMin", "Pausa corta"],
                ["longMin", "Pausa larga"],
                ["cycles", "Ciclos"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                {label}
                <input
                  type="number"
                  min={key === "cycles" ? 1 : 0}
                  max={600}
                  className={inputCls}
                  value={cfg[key]}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      [key]: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </label>
            ))}
          </div>
        ) : (
          <label className="flex items-center gap-2 text-sm">
            Duración (min)
            <input
              type="number"
              min={1}
              max={600}
              className={inputCls}
              value={cfg.customMin}
              onChange={(e) =>
                setCfg({
                  ...cfg,
                  customMin: Math.max(1, Number(e.target.value) || 1),
                })
              }
            />
          </label>
        )}
        <button
          onClick={() => void handleStart()}
          className="w-full rounded-full bg-black px-5 py-3 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          ▶ Iniciar
        </button>
        {message && (
          <p role="alert" className="text-sm text-red-600">
            {message}
          </p>
        )}
      </div>
    );
  }

  const left = remainingMs(ui, now, ui.pausedRemaining);
  const label =
    ui.mode === "custom"
      ? "Sesión"
      : ui.phase === "focus"
        ? `Concentración ${ui.cycle}/${ui.config.cycles}`
        : ui.phase === "short"
          ? "Pausa corta"
          : "Pausa larga";

  return (
    <div className="space-y-5" data-testid="timer-active">
      <div className="text-center">
        <p className="text-sm uppercase tracking-wide text-zinc-500">{label}</p>
        <p
          role="timer"
          aria-label="Tiempo restante"
          className="mt-1 text-6xl font-semibold tabular-nums"
          data-testid="timer-clock"
        >
          {formatClock(left)}
        </p>
        {ui.mode === "pomodoro" && (
          <div className="mt-3 flex justify-center gap-1.5" aria-hidden="true">
            {Array.from({ length: ui.config.cycles }, (_, i) => (
              <span
                key={i}
                className={`h-2 w-2 rounded-full ${
                  i + 1 < ui.cycle ||
                  (i + 1 === ui.cycle && ui.phase !== "focus")
                    ? "bg-black dark:bg-white"
                    : i + 1 === ui.cycle
                      ? "bg-black/50 dark:bg-white/60"
                      : "bg-black/15 dark:bg-white/20"
                }`}
              />
            ))}
          </div>
        )}
      </div>
      <div className="flex justify-center gap-3">
        <button
          onClick={() => void handleTogglePause()}
          className="rounded-full border border-black/15 px-5 py-2 text-sm font-medium hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
        >
          {ui.paused ? "Reanudar" : "Pausar"}
        </button>
        <button
          onClick={() => setFinishOpen(true)}
          className="rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-700"
        >
          Finalizar
        </button>
      </div>
      {finishOpen && (
        <div className="space-y-3 rounded-2xl border border-black/[0.08] bg-white/70 p-4 dark:border-white/10 dark:bg-zinc-900/60">
          <label className="block text-sm font-medium" htmlFor="comment">
            ¿Dónde quedaste? (opcional)
          </label>
          <textarea
            id="comment"
            rows={3}
            maxLength={2000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Estuve trabajando con pgvector… me falta probar evaluación."
            className="w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-black"
          />
          <div className="flex gap-3">
            <button
              onClick={() => void handleFinish()}
              className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-black"
            >
              Guardar sesión
            </button>
            <button
              onClick={() => setFinishOpen(false)}
              className="rounded-full border border-black/15 px-4 py-2 text-sm hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
            >
              Seguir
            </button>
          </div>
        </div>
      )}
      {message && (
        <p
          role="alert"
          className="text-center text-sm text-red-600"
          data-testid="timer-message"
        >
          {message}
        </p>
      )}
    </div>
  );
}

function readSnapshot(): Snapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Snapshot;
    return typeof parsed?.sessionId === "string" ? parsed : null;
  } catch {
    return null;
  }
}

function saveSnapshot(s: Snapshot) {
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(s));
  } catch {
    /* modo privado lleno: el snapshot es opcional */
  }
}

function clearSnapshot() {
  try {
    localStorage.removeItem(SNAPSHOT_KEY);
  } catch {
    /* noop */
  }
}

function mapError(r: { error: string; message?: string }): string {
  switch (r.error) {
    case "session_open_exists":
      return "Ya tenés una sesión abierta. Resolvela antes de iniciar otra.";
    case "activity_not_active":
      return "Reactivá la actividad para poder trabajar en ella.";
    case "not_found":
      return "La sesión o la actividad ya no existe.";
    case "unauthenticated":
      return "Tu sesión expiró. Volvé a iniciar sesión.";
    default:
      return r.message ?? "Algo salió mal. Probá de nuevo.";
  }
}
