/** An eye, struck through when what it stands for is hidden. */
export const Eye = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
    <path
      d="M1 10s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
    />
    <circle cx="10" cy="10" r="2.6" fill="currentColor" />
    {!open && <path d="M3 17 17 3" stroke="currentColor" stroke-width="2" />}
  </svg>
);
