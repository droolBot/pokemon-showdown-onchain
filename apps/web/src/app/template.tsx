/**
 * Re-mounts on every navigation, so each page fades in (theme-global.css: .page-in).
 * Opacity only, and only while it runs: a transform or a lingering animation here would
 * make this wrapper the containing block of the pages' fixed overlays.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
