import { Suspense } from "react";
import { OpenSessionBanner } from "./open-session-banner";

// Layout de rutas protegidas. El banner de corrida activa/interrumpida lee la
// sesión → va tras <Suspense> (D-28); el resto es shell estático compartido.
export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <Suspense fallback={null}>
        <OpenSessionBanner />
      </Suspense>
      {children}
    </div>
  );
}
