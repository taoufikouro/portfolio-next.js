/** Signe du site : un « T » fait de cinq neurones reliés (décor, toujours accompagné du nom). */
export function Mark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 28 28" className={className}>
      <path d="M4 5 14 14 24 5" fill="none" stroke="currentColor" strokeWidth="1.1" opacity="0.45" />
      <path d="M4 5h20M14 5v19" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <g fill="currentColor">
        <circle cx="4" cy="5" r="3.2" />
        <circle cx="14" cy="5" r="3.2" />
        <circle cx="24" cy="5" r="3.2" />
        <circle cx="14" cy="14" r="3.2" />
        <circle cx="14" cy="24" r="3.6" />
      </g>
    </svg>
  );
}
