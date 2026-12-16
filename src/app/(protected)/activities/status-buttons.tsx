"use client";

import { useFormStatus } from "react-dom";
import { changeStatusAction } from "./actions";
import {
  allowedTransitions,
  type ActivityStatus,
} from "@/lib/validations/activity";
import { transitionVerb } from "@/lib/labels";

// Botones de transición de estado. Cada uno es un <form> con la server action
// bindeada (patrón de la doc de Next). useFormStatus deshabilita de verdad
// mientras el formulario está en vuelo.
function StatusSubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-full border border-black/15 px-3 py-1 text-xs font-medium transition-colors hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/10"
    >
      {label}
    </button>
  );
}

export function StatusButtons({
  id,
  status,
}: {
  id: string;
  status: ActivityStatus;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {allowedTransitions(status).map((to) => (
        <form key={to} action={changeStatusAction.bind(null, id, to)}>
          <StatusSubmitButton label={transitionVerb(status, to)} />
        </form>
      ))}
    </div>
  );
}
