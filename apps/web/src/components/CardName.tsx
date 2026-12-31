/** A name on one line that is shortened in the middle, never at its end: "Mega Charizard X ex" and "Mega Charizard Y ex" still differ when there is no room for all of it. */
export function CardName({ children, className = '' }: { children: string; className?: string }) {
  const at = children.lastIndexOf(' ', children.length - 5); // the last word or two stay whole
  return <span className={`card-name ${className}`} title={children}><span>{at > 0 ? children.slice(0, at) : children}</span>{at > 0 && <span>{children.slice(at)}</span>}</span>;
}
