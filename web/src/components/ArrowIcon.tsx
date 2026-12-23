// The design's short arrow, pointing right by default or back for "All research" links.
export function ArrowIcon({ back = false }: { back?: boolean }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
      <path
        d={back ? 'M13 8H4M7.5 4.5L4 8L7.5 11.5' : 'M3 8H12M8.5 4.5L12 8L8.5 11.5'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
