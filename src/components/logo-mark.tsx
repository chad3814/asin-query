export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[0.8rem] bg-ink text-paper ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-[58%] w-[58%]">
        <path
          d="M4.5 5.5c2.5-.7 5.1-.1 7.5 1.8 2.4-1.9 5-2.5 7.5-1.8v12.4c-2.5-.6-5 0-7.5 1.9-2.5-1.9-5-2.5-7.5-1.9V5.5Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M12 7.3v12.5" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </span>
  );
}
