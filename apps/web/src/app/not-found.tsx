import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="ow ow-launch pad">
      <div className="ow-wrap pad-missing">
        <p className="ow-sec-kicker">404</p>
        <h1 className="ow-h2">Nothing on this route</h1>
        <p>That page is not part of the battler or the SV151 pad.</p>
        <p>
          <Link className="ow-btn ow-btn-red" href="/">Home</Link>{' '}
          <Link className="ow-btn ow-btn-ghost" href="/markets">Markets</Link>
        </p>
      </div>
    </div>
  );
}
