export default function FallingLetter({
  letter,
  id,
  slotOffset = 0,
}: {
  letter: string;
  id: number;
  slotOffset?: number;
}) {
  return (
    <p
      className="falling-letter"
      data-letter-id={id}
      style={{ marginLeft: `calc(${slotOffset} * var(--letter-width))` }}
    >
      <span className="falling-letter-glyph">{letter}</span>
    </p>
  );
}
