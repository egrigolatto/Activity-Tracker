// Sonido de fin de fase del temporizador (Web Audio API sintetizada, sin
// assets ni dependencias). Es una señal de PRESENTACIÓN: no toca timestamps ni
// el estado de la sesión (la verdad sigue en el servidor, D-05/RNF-15).

export type TimerSoundKind = "focus-end" | "break-end" | "custom-target";

export type SoundTone = Readonly<{
  frequency: number;
  offsetMs: number;
  durationMs: number;
}>;

// Patrones distinguibles: concentración termina descendente (invita a
// descansar), descanso termina ascendente (vuelve al foco) y el objetivo de
// Personalizado es un arpegio propio. Cada kind es un solo chime (sus notas
// se programan juntas con offsets).
export const TIMER_SOUND_PATTERNS: Readonly<
  Record<TimerSoundKind, readonly SoundTone[]>
> = {
  "focus-end": [
    { frequency: 880, offsetMs: 0, durationMs: 180 },
    { frequency: 659.25, offsetMs: 210, durationMs: 280 },
  ],
  "break-end": [
    { frequency: 659.25, offsetMs: 0, durationMs: 180 },
    { frequency: 987.77, offsetMs: 210, durationMs: 280 },
  ],
  "custom-target": [
    { frequency: 783.99, offsetMs: 0, durationMs: 160 },
    { frequency: 987.77, offsetMs: 180, durationMs: 160 },
    { frequency: 1174.66, offsetMs: 360, durationMs: 320 },
  ],
};

/**
 * Programa las notas del patrón en el contexto de audio. Función pura
 * respecto del reloj (startAt inyectable) y separada del controlador para
 * poder probarla con un AudioContext falso.
 */
export function scheduleChime(
  ctx: AudioContext,
  kind: TimerSoundKind,
  startAt = ctx.currentTime,
): void {
  for (const tone of TIMER_SOUND_PATTERNS[kind]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t0 = startAt + tone.offsetMs / 1000;
    const t1 = t0 + tone.durationMs / 1000;
    osc.type = "sine";
    osc.frequency.setValueAtTime(tone.frequency, t0);
    // Envolvente suave (exponential no admite 0): ataque 20 ms y caída hasta
    // el final de la nota; volumen moderado para un chime, no una alarma.
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t1 + 0.02);
  }
}

type AudioContextConstructor = new () => AudioContext;

function defaultCreateContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as typeof window & {
    webkitAudioContext?: AudioContextConstructor;
  };
  const Ctor = window.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  return new Ctor();
}

export type TimerAudio = {
  /** Debe llamarse en un gesto del usuario (Iniciar/Reanudar) para desbloquear. */
  unlock(): void;
  /** Solo usa un contexto ya desbloqueado; nunca crea uno. */
  play(kind: TimerSoundKind): void;
};

export function createTimerAudio(
  createContext: () => AudioContext | null = defaultCreateContext,
): TimerAudio {
  let ctx: AudioContext | null = null;

  function resumeIfSuspended(c: AudioContext) {
    if (c.state === "suspended") {
      void c.resume().catch(() => {
        /* el navegador puede rechazar resume fuera de un gesto */
      });
    }
  }

  return {
    unlock() {
      try {
        if (!ctx || ctx.state === "closed") ctx = createContext();
        if (ctx) resumeIfSuspended(ctx);
      } catch {
        ctx = null;
      }
    },
    play(kind) {
      try {
        if (!ctx || ctx.state === "closed") return;
        resumeIfSuspended(ctx);
        scheduleChime(ctx, kind);
      } catch {
        /* audio no disponible: el temporizador sigue funcionando */
      }
    },
  };
}

/** Controlador singleton de la app (el contexto se crea perezosamente). */
export const timerAudio = createTimerAudio();

// --- Preferencia de UI (localStorage, encendida por defecto) ---

export const TIMER_SOUND_PREF_KEY = "at:timer-sound";
const TIMER_SOUND_PREF_EVENT = "at:timer-sound-pref";

export function readTimerSoundEnabled(): boolean {
  try {
    if (typeof localStorage === "undefined") return true;
    return localStorage.getItem(TIMER_SOUND_PREF_KEY) !== "0";
  } catch {
    return true;
  }
}

export function subscribeTimerSoundPreference(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(TIMER_SOUND_PREF_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(TIMER_SOUND_PREF_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function writeTimerSoundEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(TIMER_SOUND_PREF_KEY, enabled ? "1" : "0");
    }
  } catch {
    /* modo privado lleno: la preferencia es opcional */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(TIMER_SOUND_PREF_EVENT));
  }
}
