import { createFileRoute } from "@tanstack/react-router";

// One-tap repair for a stuck installed app: the browser itself wipes this site's
// saved data (service worker, caches, saved login) via Clear-Site-Data, then opens sign-in.
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Repairing Pinyx ESS</title><meta http-equiv="refresh" content="1;url=/login?sw=off&repaired=1"></head><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f6f8fa;color:#1f2937"><div style="text-align:center"><p>Repairing Pinyx ESS…</p><p><a href="/login?sw=off&repaired=1">Open sign-in</a></p></div><script>(function(){var go=function(){location.replace('/login?sw=off&repaired=1')};var w=[];try{localStorage.clear();sessionStorage.clear()}catch(e){}try{if(navigator.serviceWorker)w.push(navigator.serviceWorker.getRegistrations().then(function(r){return Promise.all(r.map(function(x){return x.unregister()}))}));if(window.caches)w.push(caches.keys().then(function(k){return Promise.all(k.map(function(n){return caches.delete(n)}))}))}catch(e){}Promise.all(w).then(go,go)})();</script></body></html>`;

export const Route = createFileRoute("/repair")({
  server: {
    handlers: {
      GET: () =>
        new Response(PAGE, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store",
            "clear-site-data": '"cache", "storage"',
          },
        }),
    },
  },
});
