# pktcg.vercel.app proxy

Config-only Vercel project that forwards everything to the Railway services
(some ISPs block `*.up.railway.app`). `/socket.io` → battle-service, everything
else → web. Rewrite caching is disabled for pages and the API so a Railway deploy is visible at once;
it stays on for build assets (`/_next/static`), the versioned films (`/media`), painted art (`/art`) and
card scans (`/api/cardimg`), which the edge then serves from cache by their Cache-Control headers.

Deploy: `vercel deploy --prod` from this folder (project `pktcg`).
