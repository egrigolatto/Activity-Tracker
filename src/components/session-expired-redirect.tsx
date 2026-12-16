"use client";

import { useEffect, useRef } from "react";
import { logoutAction } from "@/app/(protected)/account/actions";

// Bajo cacheComponents/PPR un redirect() del servidor dentro del stream no
// mueve la barra de direcciones (D-28), y navegar a /login rebotaría en el
// proxy (el token revocado sigue siendo estructuralmente válido). La salida
// correcta de una sesión revocada es cerrar la sesión: limpia la cookie y el
// proxy deja pasar /login.
export function SessionExpiredRedirect() {
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    void logoutAction();
  }, []);
  return (
    <p className="text-sm text-zinc-500" role="status">
      Sesión finalizada, cerrando…
    </p>
  );
}
