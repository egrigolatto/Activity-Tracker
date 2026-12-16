import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTimerAudio,
  readTimerSoundEnabled,
  scheduleChime,
  subscribeTimerSoundPreference,
  TIMER_SOUND_PATTERNS,
  TIMER_SOUND_PREF_KEY,
  writeTimerSoundEnabled,
  type TimerSoundKind,
} from "@/lib/timer-sound";

type ParamEvent = [value: number, time: number];

type FakeOscillator = {
  type: string;
  frequency: {
    value: number;
    events: ParamEvent[];
    setValueAtTime: (value: number, time: number) => void;
  };
  connect: (dest: unknown) => void;
  start: (when: number) => void;
  stop: (when: number) => void;
  startedAt: number | null;
  stoppedAt: number | null;
  connectedTo: unknown[];
};

type FakeGain = {
  gain: {
    value: number;
    events: ParamEvent[];
    setValueAtTime: (value: number, time: number) => void;
    exponentialRampToValueAtTime: (value: number, time: number) => void;
  };
  connect: (dest: unknown) => void;
};

function makeFakeContext(initialState: AudioContextState = "suspended") {
  let state = initialState;
  const oscillators: FakeOscillator[] = [];
  const gains: FakeGain[] = [];
  const destination = { kind: "destination" };
  const resumed = vi.fn(() => {
    state = "running";
    return Promise.resolve();
  });

  const ctx = {
    get state() {
      return state;
    },
    currentTime: 1,
    destination,
    resume: resumed,
    createOscillator() {
      const events: ParamEvent[] = [];
      const osc: FakeOscillator = {
        type: "sine",
        frequency: {
          value: 0,
          events,
          setValueAtTime(value, time) {
            events.push([value, time]);
          },
        },
        connectedTo: [],
        startedAt: null,
        stoppedAt: null,
        connect(dest) {
          osc.connectedTo.push(dest);
        },
        start(when) {
          osc.startedAt = when;
        },
        stop(when) {
          osc.stoppedAt = when;
        },
      };
      oscillators.push(osc);
      return osc;
    },
    createGain() {
      const gain: FakeGain = {
        gain: {
          value: 1,
          events: [],
          setValueAtTime(value, time) {
            gain.gain.events.push([value, time]);
          },
          exponentialRampToValueAtTime(value, time) {
            gain.gain.events.push([value, time]);
          },
        },
        connect() {
          /* el destino se verifica con los osciladores */
        },
      };
      gains.push(gain);
      return gain;
    },
  };

  return {
    ctx: ctx as unknown as AudioContext,
    oscillators,
    gains,
    destination,
    resumed,
    setState(next: AudioContextState) {
      state = next;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TIMER_SOUND_PATTERNS / scheduleChime", () => {
  it("los tres avisos tienen patrones distintos y no vacíos", () => {
    const kinds: TimerSoundKind[] = ["focus-end", "break-end", "custom-target"];
    const fingerprints = kinds.map((kind) =>
      TIMER_SOUND_PATTERNS[kind]
        .map((tone) => `${tone.frequency}@${tone.offsetMs}:${tone.durationMs}`)
        .join("|"),
    );
    expect(new Set(fingerprints).size).toBe(kinds.length);
    for (const kind of kinds) {
      expect(TIMER_SOUND_PATTERNS[kind].length).toBeGreaterThan(0);
    }
  });

  it("programa una nota por tono con envolvente y frecuencias del patrón", () => {
    const fake = makeFakeContext();
    const kind: TimerSoundKind = "focus-end";
    const base = 3.5;
    scheduleChime(fake.ctx, kind, base);

    const tones = TIMER_SOUND_PATTERNS[kind];
    expect(fake.oscillators).toHaveLength(tones.length);
    fake.oscillators.forEach((osc, i) => {
      const tone = tones[i];
      const t0 = base + tone.offsetMs / 1000;
      const t1 = t0 + tone.durationMs / 1000;
      expect(osc.frequency.events).toEqual([[tone.frequency, t0]]);
      expect(osc.startedAt).toBeCloseTo(t0, 6);
      expect(osc.stoppedAt).toBeCloseTo(t1 + 0.02, 6);
      expect(osc.connectedTo).toHaveLength(1);
      const gain = fake.gains[i];
      expect(gain.gain.events[0]).toEqual([0.0001, t0]);
      expect(gain.gain.events[1][0]).toBeCloseTo(0.16, 6);
      expect(gain.gain.events[1][1]).toBeCloseTo(t0 + 0.02, 6);
      expect(gain.gain.events[2][0]).toBeCloseTo(0.0001, 6);
      expect(gain.gain.events[2][1]).toBeCloseTo(t1, 6);
    });
  });

  it("usa currentTime del contexto cuando no se pasa startAt", () => {
    const fake = makeFakeContext();
    scheduleChime(fake.ctx, "custom-target");
    expect(fake.oscillators[0].startedAt).toBeCloseTo(1, 6);
  });
});

describe("createTimerAudio", () => {
  it("play antes de unlock no crea ni reanuda contexto (sin gesto)", () => {
    const fake = makeFakeContext();
    const factory = vi.fn(() => fake.ctx);
    const audio = createTimerAudio(factory);

    audio.play("focus-end");

    expect(factory).not.toHaveBeenCalled();
    expect(fake.resumed).not.toHaveBeenCalled();
    expect(fake.oscillators).toHaveLength(0);
  });

  it("unlock crea el contexto una vez y reanuda si está suspendido", () => {
    const fake = makeFakeContext("suspended");
    const factory = vi.fn(() => fake.ctx);
    const audio = createTimerAudio(factory);

    audio.unlock();
    audio.unlock();

    expect(factory).toHaveBeenCalledTimes(1);
    expect(fake.resumed).toHaveBeenCalledTimes(1);
    expect(fake.oscillators).toHaveLength(0);
  });

  it("play usa el contexto desbloqueado, reanuda si hace falta y suena una vez", () => {
    const fake = makeFakeContext("suspended");
    const audio = createTimerAudio(() => fake.ctx);
    audio.play("break-end"); // aún sin contexto: noop
    audio.unlock();
    fake.setState("suspended"); // el navegador lo suspendió después
    audio.play("break-end");

    expect(fake.resumed).toHaveBeenCalledTimes(2);
    expect(fake.oscillators).toHaveLength(
      TIMER_SOUND_PATTERNS["break-end"].length,
    );
  });

  it("play con contexto running no llama resume", () => {
    const fake = makeFakeContext("running");
    const audio = createTimerAudio(() => fake.ctx);
    audio.unlock();
    audio.play("custom-target");
    expect(fake.resumed).not.toHaveBeenCalled();
    expect(fake.oscillators).toHaveLength(
      TIMER_SOUND_PATTERNS["custom-target"].length,
    );
  });

  it("contexto cerrado: play es noop y unlock recrea el contexto", () => {
    const first = makeFakeContext("suspended");
    const second = makeFakeContext("suspended");
    const contexts = [first, second];
    const factory = vi.fn(() => contexts.shift()?.ctx ?? null);
    const audio = createTimerAudio(factory);

    audio.unlock();
    first.setState("closed");
    audio.play("focus-end"); // no recrea fuera de gesto ni suena
    expect(first.oscillators).toHaveLength(0);
    expect(factory).toHaveBeenCalledTimes(1);

    audio.unlock();
    expect(factory).toHaveBeenCalledTimes(2);
    expect(second.resumed).toHaveBeenCalledTimes(1);
  });

  it("toleraciones: factory nula o que lanza, y errores de audio no rompen", () => {
    const nullAudio = createTimerAudio(() => null);
    expect(() => nullAudio.unlock()).not.toThrow();
    expect(() => nullAudio.play("focus-end")).not.toThrow();

    const throwingAudio = createTimerAudio(() => {
      throw new Error("no audio");
    });
    expect(() => throwingAudio.unlock()).not.toThrow();
    expect(() => throwingAudio.play("focus-end")).not.toThrow();

    const fake = makeFakeContext();
    fake.ctx.createOscillator = (() => {
      throw new Error("oscillator fail");
    }) as unknown as AudioContext["createOscillator"];
    const audio = createTimerAudio(() => fake.ctx);
    audio.unlock();
    expect(() => audio.play("focus-end")).not.toThrow();
  });
});

describe("preferencia de sonido en localStorage", () => {
  it("por defecto encendida; lee 0/1; tolera errores", () => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
    });
    expect(readTimerSoundEnabled()).toBe(true);

    vi.stubGlobal("localStorage", {
      getItem: vi.fn((key: string) =>
        key === TIMER_SOUND_PREF_KEY ? "0" : null,
      ),
      setItem: vi.fn(),
    });
    expect(readTimerSoundEnabled()).toBe(false);

    vi.stubGlobal("localStorage", {
      getItem: vi.fn(() => {
        throw new Error("bloqueado");
      }),
      setItem: vi.fn(() => {
        throw new Error("lleno");
      }),
    });
    expect(readTimerSoundEnabled()).toBe(true);
    expect(() => writeTimerSoundEnabled(false)).not.toThrow();
  });

  it("escribe '1'/'0', notifica a suscriptores y cleanup quita el listener", () => {
    const listeners = new Map<string, Set<() => void>>();
    const fakeWindow = {
      addEventListener: (type: string, cb: () => void) => {
        const set = listeners.get(type) ?? new Set();
        set.add(cb);
        listeners.set(type, set);
      },
      removeEventListener: (type: string, cb: () => void) => {
        listeners.get(type)?.delete(cb);
      },
      dispatchEvent: (ev: Event) => {
        for (const cb of listeners.get(ev.type) ?? []) cb();
        return true;
      },
    };
    const setItem = vi.fn();
    vi.stubGlobal("window", fakeWindow);
    vi.stubGlobal("localStorage", { getItem: vi.fn(() => null), setItem });

    let calls = 0;
    const unsubscribe = subscribeTimerSoundPreference(() => {
      calls += 1;
    });
    writeTimerSoundEnabled(false);
    expect(setItem).toHaveBeenCalledWith(TIMER_SOUND_PREF_KEY, "0");
    expect(calls).toBe(1);

    writeTimerSoundEnabled(true);
    expect(setItem).toHaveBeenCalledWith(TIMER_SOUND_PREF_KEY, "1");
    expect(calls).toBe(2);

    unsubscribe();
    writeTimerSoundEnabled(false);
    expect(calls).toBe(2);
  });

  it("sin window el subscribe devuelve noop", () => {
    const unsubscribe = subscribeTimerSoundPreference(() => {});
    expect(() => unsubscribe()).not.toThrow();
  });
});
