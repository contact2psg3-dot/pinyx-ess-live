import { createFileRoute } from "@tanstack/react-router";

// Safe self-check page. Plain HTML with no app code, so it opens even when the app is blank.
// Reports only on/off facts and names — never sign-in tokens, passwords or employee data.
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pinyx ESS check</title>
<style>body{font:15px system-ui,sans-serif;background:#f6f8fa;color:#1f2937;margin:0;padding:24px}main{max-width:640px;margin:auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:24px}h1{font-size:20px;margin:0 0 12px}li{margin:6px 0}.ok{color:#047857}.bad{color:#b91c1c}pre{white-space:pre-wrap;background:#f3f4f6;padding:12px;border-radius:8px;font-size:12px}a,button{display:inline-block;margin:8px 8px 0 0;padding:8px 14px;border-radius:8px;border:1px solid #d1d5db;background:#fff;color:#1f2937;text-decoration:none;font:inherit;cursor:pointer}</style></head>
<body><main><h1>Pinyx ESS — app check</h1><p>No passwords or employee records are read here.</p><ul id="r"><li>Checking…</li></ul>
<button id="copy">Copy report</button><a href="/repair">Repair app</a><a href="/login?sw=off">Open sign-in</a><pre id="t"></pre></main>
<script>(async function(){var out=[],ul=document.getElementById('r');function add(label,ok,detail){out.push((ok?'OK  ':'FAIL')+' '+label+(detail?' — '+detail:''));}
add('Page opened',true,new Date().toISOString());
add('Opened as installed app',true,(matchMedia('(display-mode: standalone)').matches?'yes':'no (browser tab)'));
add('Internet',navigator.onLine,navigator.onLine?'online':'offline');
add('Browser',true,navigator.userAgent);
try{var regs=navigator.serviceWorker?await navigator.serviceWorker.getRegistrations():[];add('Old offline helper removed',regs.length===0,regs.length+' registered'+(regs.length?': '+regs.map(function(r){var w=r.active||r.waiting||r.installing;return w?new URL(w.scriptURL).pathname:'?'}).join(', '):''));}catch(e){add('Offline helper check',false,String(e));}
try{var keys=window.caches?await caches.keys():[];var old=keys.filter(function(n){return n.indexOf('pinyx-')===0||n.indexOf('workbox-precache-')===0});add('Old app saved files',old.length===0,old.length?old.join(', '):'none');}catch(e){add('Cache check',false,String(e));}
try{var ls=Object.keys(localStorage);var exp='';try{var sv=JSON.parse(localStorage.getItem('pinyx-ess-auth')||'null');if(sv&&sv.expires_at){exp=', access refreshes by '+new Date(sv.expires_at*1000).toISOString()}}catch(e){}add('Saved sign-in present',true,(ls.indexOf('pinyx-ess-auth')>=0?'yes':'no')+exp);add('Local storage usable',true,ls.length+' item(s)');var lc=localStorage.getItem('ess-last-company');add('Last Company ID used',true,lc||'none');}catch(e){add('Local storage usable',false,String(e));}
try{var log=JSON.parse(localStorage.getItem('ess-auth-log')||'[]');var forced=log.filter(function(x){return x.event==='SIGNED_OUT_BY_APP'});add('Sign-in history (last '+log.length+')',forced.length===0,log.length?log.map(function(x){return x.time+' '+x.event+' ('+x.window+(x.reason?', '+x.reason:'')+')'}).join(' | '):'no events');}catch(e){add('Sign-in history',true,'unreadable');}
try{if(window.BroadcastChannel){var bc=new BroadcastChannel('ess-windows'),n=0;bc.onmessage=function(m){if(m.data==='pong')n++};bc.postMessage('ping');await new Promise(function(r){setTimeout(r,800)});bc.close();add('Other ESS windows open',true,String(n));}}catch(e){}
try{var r=await fetch('/login',{cache:'no-store'});var h=await r.text();add('Sign-in page from server',r.ok,'HTTP '+r.status+', '+h.length+' bytes');var m=h.match(/["'](\\/assets\\/[^"']+\\.js)["']/);if(m){var j=await fetch(m[1],{cache:'no-store'});add('App code download',j.ok,'HTTP '+j.status+' '+m[1]);}else add('App code download',true,'not checked here');}catch(e){add('Server reachable',false,String(e));}
var boot=null;try{boot=localStorage.getItem('ess-boot')}catch(e){}add('App start progress',!boot||/(ready|Home: loaded)$/.test(boot),boot||'no record');var err=null;try{err=localStorage.getItem('ess-last-error')}catch(e){};add('Last app error',!err,err||'none');
ul.innerHTML=out.map(function(l){var ok=l.indexOf('OK')===0;return '<li class="'+(ok?'ok':'bad')+'">'+l.replace(/</g,'&lt;')+'</li>'}).join('');
document.getElementById('t').textContent=out.join('\\n');
document.getElementById('copy').onclick=function(){navigator.clipboard&&navigator.clipboard.writeText(out.join('\\n'));this.textContent='Copied';};})();</script></body></html>`;

export const Route = createFileRoute("/diagnose")({
  server: {
    handlers: {
      GET: () =>
        new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }),
    },
  },
});
