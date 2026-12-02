/** Names the concept that declares an inherited attribute. */
import './attributes.css';

/** Names the declaring concept and opens it when navigation is available. */
export function InheritedMark({ concept, onOpen }: { concept: string; onOpen?: (conceptName: string) => void }) {
  const label = `Inherited from ${concept}`;
  if (!onOpen) return <span className="attribute-inherited">{label}</span>;
  return (
    <button type="button" className="link" onClick={() => onOpen(concept)}>
      {label}
    </button>
  );
}
