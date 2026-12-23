// A mono label that rolls to a copy of itself on hover; the copy is drawn by CSS, not read aloud.
export function RollLabel({ children }: { children: string }) {
  return (
    <span className="roll" data-label={children}>
      <span>{children}</span>
    </span>
  );
}
