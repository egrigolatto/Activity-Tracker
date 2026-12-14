// Configuración Pomodoro compartida: vive en un módulo puro porque la UI del
// temporizador (client) y el servicio (server-only) la consumen. source-brief
// §3.5: valores iniciales 25/5/15/4, todos configurables por corrida.
export type PomodoroConfig = {
  focusMin: number;
  shortMin: number;
  longMin: number;
  cycles: number;
};

export const POMODORO_DEFAULTS: PomodoroConfig = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  cycles: 4,
};
