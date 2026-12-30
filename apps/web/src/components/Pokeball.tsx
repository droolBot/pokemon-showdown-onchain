/** The rendered ball (scripts/blender/hero-scene.py): the brand mark, and whatever is empty or loading. */
export function Pokeball({ size, className = '' }: { size: number; className?: string }) {
  return <span className={`ball ${className}`} style={{ width: size, ...(size > 90 && { backgroundImage: 'url(/art/ball-640.webp)' }) }} aria-hidden />;
}
