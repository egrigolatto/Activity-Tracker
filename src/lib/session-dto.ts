import type { PomodoroConfig } from "@/lib/pomodoro-config";
import type { SessionTimerState } from "@/lib/session-timer-state";
import type { SessionView } from "@/server/session-service";

// DTO serializable de sesión (fechas epoch) para el puente server↔client del
// temporizador. Módulo aparte: los archivos "use server" solo exportan async.
export type SessionDto = {
  id: string;
  activityId: string;
  mode: "pomodoro" | "custom";
  status: "running" | "interrupted" | "completed";
  startedAt: number;
  endedAt: number | null;
  comment: string | null;
  pomodoroConfig: PomodoroConfig | null;
  timerState: SessionTimerState | null;
  intervals: { startedAt: number; endedAt: number | null }[];
  totalMs: number;
};

export function toSessionDto(v: SessionView): SessionDto {
  return {
    id: v.id,
    activityId: v.activityId,
    mode: v.mode,
    status: v.status,
    startedAt: v.startedAt.getTime(),
    endedAt: v.endedAt?.getTime() ?? null,
    comment: v.comment,
    pomodoroConfig: v.pomodoroConfig,
    timerState: v.timerState,
    intervals: v.intervals.map((i) => ({
      startedAt: i.startedAt.getTime(),
      endedAt: i.endedAt?.getTime() ?? null,
    })),
    totalMs: v.totalMs,
  };
}
