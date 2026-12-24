/** The sign of the site: a socket with a cord in it. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <circle cx="19" cy="13" r="10.5" fill="none" stroke="currentColor" strokeWidth="5" />
      <path d="M2 29c9 1 11-4 17-16" fill="none" stroke="var(--signal)" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
