import Link from "next/link";
import type { ReactNode } from "react";

// Link de "volver" con destino determinista (no router.back(): funciona igual
// en carga directa/deep-link). Se usa en el encabezado de cada página interna.
export function BackLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`group inline-flex w-fit items-center gap-1.5 rounded-md text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 ${className}`}
    >
      <svg
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5"
      >
        <path
          d="M12.5 5 7.5 10l5 5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {children}
    </Link>
  );
}
