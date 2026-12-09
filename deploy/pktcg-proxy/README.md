# pktcg.vercel.app proxy

Config-only Vercel project that forwards everything to the Railway services
(some ISPs block `*.up.railway.app`). `/socket.io` → battle-service, everything
else → web. Rewrite caching is disabled so a Railway deploy is visible at once.

Deploy: `vercel deploy --prod` from this folder (project `pktcg`).
