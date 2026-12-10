import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  Navigate,
  createRootRouteWithContext,
  useRouter,
  useLocation,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { EssAuthProvider } from "@/components/ess/EssAuthProvider";
import { payrollConfig } from "@/lib/payroll-client";
import { loginSearch } from "@/lib/ess/session-rules";
import { useEssAuth } from "@/lib/ess/auth-context";
import { Toaster } from "@/components/ui/sonner";
import { PwaRegistration } from "@/lib/ess/pwa";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">The page you're looking for doesn't exist or has been moved.</p>
        <div className="mt-6"><Link to="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Go home</Link></div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    // Saved for the App check page; message only, never tokens or employee data.
    try { localStorage.setItem("ess-last-error", `${new Date().toISOString()} Page error: ${(error instanceof Error ? error.message : String(error)).slice(0, 300)}`); } catch { /* storage unavailable */ }
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">Something went wrong. You can try refreshing or head back home.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button onClick={() => { router.invalidate(); reset(); }} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Try again</button>
          <a href="/" className="rounded-md border border-input bg-background px-4 py-2 text-sm font-medium">Go home</a>
          <a href="/repair" className="rounded-md border border-input bg-background px-4 py-2 text-sm font-medium">Repair app</a>
          <a href="/diagnose" className="rounded-md border border-input bg-background px-4 py-2 text-sm font-medium">App check</a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Pinyx ESS" },
      { name: "description", content: "Pinyx ESS employee self-service app" },
      { name: "theme-color", content: "#0b5b8c" },
      { property: "og:title", content: "Pinyx ESS" },
      { property: "og:description", content: "Pinyx ESS employee self-service app" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icon-192.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

// Runs from the server HTML even if the app's code never starts (stale installed-app cache,
// blocked script). If the loading screen is still showing after 12s, clear the installed-app
// cache and saved sign-in once, then open the sign-in page fresh.
const LOADING_WATCHDOG = `(function(){try{localStorage.setItem('ess-boot',new Date().toISOString()+' page shown, app not started yet')}catch(e){}var repaired=location.search.indexOf('repaired=1')>=0;setTimeout(function(){var el=document.querySelector('[data-ess-loading]');if(!el)return;if(repaired){el.innerHTML='<div style="max-width:360px"><p style="font-weight:600;color:#1f2937">Pinyx ESS is still not opening.</p><p>Tap App check, copy the report and share it with support.</p><p><a href="/diagnose" style="display:inline-block;margin:6px;padding:8px 14px;border:1px solid #d1d5db;border-radius:8px;color:#1f2937;text-decoration:none">App check</a><a href="/repair" style="display:inline-block;margin:6px;padding:8px 14px;border:1px solid #d1d5db;border-radius:8px;color:#1f2937;text-decoration:none">Repair app</a></p></div>';return}location.replace('/repair')},12000)})();`;

// If the page is still empty (app code crashed or never ran), show a plain rescue message.
const BLANK_RESCUE = `(function(){function rec(m){try{localStorage.setItem('ess-last-error',new Date().toISOString()+' '+String(m).slice(0,300))}catch(e){}}window.addEventListener('error',function(e){var g=e.target;if(e.message)rec(e.message);else if(g&&g.tagName==='SCRIPT')rec('App code failed to load: '+g.src)},true);window.addEventListener('unhandledrejection',function(e){rec(e.reason&&e.reason.message||e.reason)});var n=0;setInterval(function(){var b=document.body;if(!b||document.getElementById('ess-rescue'))return;if(b.innerText.trim()!==''){n=0;return}n++;if(n>=2){var d=document.createElement('div');d.id='ess-rescue';d.setAttribute('style','position:fixed;inset:0;display:grid;place-items:center;background:#f6f8fa;color:#1f2937;font:15px system-ui,sans-serif;text-align:center;padding:24px;z-index:99999');d.innerHTML='<div><p style="font-size:18px;font-weight:600">Pinyx ESS could not open</p><p>Tap Repair app. If it still fails, open App check and share the report.</p><p><a href="/repair" style="margin:4px;padding:8px 14px;border:1px solid #d1d5db;border-radius:8px;color:#1f2937;text-decoration:none">Repair app</a><a href="/diagnose" style="margin:4px;padding:8px 14px;border:1px solid #d1d5db;border-radius:8px;color:#1f2937;text-decoration:none">App check</a></p></div>';b.appendChild(d)}},2000)})();`;

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: LOADING_WATCHDOG }} />
        <script dangerouslySetInnerHTML={{ __html: BLANK_RESCUE }} />
      </head>
      <body>{children}<Scripts /></body>
    </html>
  );
}

function EmployeeGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { user, employeeLogin, loading, loginError, retry } = useEssAuth();
  const publicPath = ["/", "/login", "/auth", "/reset-password", "/change-password"].includes(location.pathname);
  if (loading)
    return (
      <div data-ess-loading className="grid min-h-screen place-items-center bg-background px-6 text-center text-sm text-muted-foreground" role="status">
        <div className="space-y-4">
          <p>Loading your employee workspace…</p>
          <a href="/repair" className="ess-delayed inline-flex rounded-md border border-input bg-card px-4 py-2 font-medium text-foreground">
            Taking too long? Repair app
          </a>
          <a href="/diagnose" className="ess-delayed ml-2 inline-flex rounded-md border border-input bg-card px-4 py-2 font-medium text-foreground">
            App check
          </a>
        </div>
      </div>
    );
  if (payrollConfig.mode === "unconfigured") return <div role="alert" className="grid min-h-screen place-items-center p-6 text-center">Payroll staging is not configured. Live Payroll is not connected in this preview.</div>;
  if (!user && !publicPath) return <Navigate to="/login" search={loginSearch()} replace />;
  // Signed in, but Payroll couldn't confirm access yet: keep the sign-in and offer a retry.
  if (user && employeeLogin?.user_id !== user.id && location.pathname !== "/login")
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6 text-center text-sm" role="alert">
        <div className="max-w-sm space-y-4">
          <p className="text-base font-semibold text-foreground">{loginError ?? "Payroll has not confirmed employee access."}</p>
          <p className="text-muted-foreground">You are still signed in. Check your internet connection and try again.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={retry} className="inline-flex rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground">Try again</button>
            <a href="/diagnose" className="inline-flex rounded-md border border-input bg-card px-4 py-2 font-medium text-foreground">App check</a>
          </div>
        </div>
      </div>
    );
  if (user && employeeLogin?.must_change_password && location.pathname !== "/change-password") return <Navigate to="/change-password" replace />;
  if (user && employeeLogin && !employeeLogin.must_change_password && location.pathname === "/change-password") return <Navigate to="/home" replace />;
  return children;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <EssAuthProvider>
        <EmployeeGate><Outlet /></EmployeeGate>
        <Toaster richColors position="top-right" />
        <PwaRegistration />
      </EssAuthProvider>
    </QueryClientProvider>
  );
}
