// Marca: anillo de foco abierto + aguja de temporizador dentro de un cuadrado
// redondeado. Monocromo (hereda currentColor) y el hueco usa el fondo del sitio
// para integrarse en header, footer y hero sin assets externos.
export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="1" y="1" width="30" height="30" rx="9.5" fill="currentColor" />
      <circle
        cx="16"
        cy="16"
        r="7.6"
        stroke="var(--background)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray="36 12"
        transform="rotate(-48 16 16)"
      />
      <path
        d="M16 11.9v4.4l3 2"
        stroke="var(--background)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
