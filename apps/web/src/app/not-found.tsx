import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="gate">
      <div>
        <h1>There’s no page here</h1>
        <p>The link is wrong, or the page moved.</p>
        <div className="row">
          <Link className="btn accent xl" href="/">Go home</Link>
          <Link className="btn xl" href="/market">Open the market</Link>
        </div>
      </div>
      <span className="ball is-off" aria-hidden />
    </section>
  );
}
