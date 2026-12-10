import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { loginSearch } from "@/lib/ess/session-rules";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Bell, Home, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, UserCircle } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { payroll } from "@/lib/payroll-client";
import { useEmployee, usePayrollTeam } from "@/lib/ess/payroll-data";
import { useWorkflowRequests, workflowDecisionFor } from "@/lib/ess/workflow";
import { InstallControl } from "./InstallControl";
import { mobileItems, visibleGroups, type WorkspaceItem } from "./workspace-navigation";

export type AppPath =
  | WorkspaceItem["to"]
  | "/profile"
  | "/notifications"
  | "/settings"
  | "/updates"
  | "/requests"
  | "/travel"
  | "/lifecycle"
  | "/tax"
  | "/leave/apply"
  | "/leave/recent"
  | "/my-team"
  | "/team-dashboard"
  | "/approvals"
  | "/quick-info"
  | "/self-service"
  | "/id-card"
  | "/access-control";

export function Brand() {
  return (
    <Link to="/home" className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-md bg-primary text-lg font-bold text-primary-foreground">p<span className="sr-only">Pinyx</span></span>
      <span className="text-xl font-bold">PINYX<span className="ml-1 text-primary">ESS</span></span>
    </Link>
  );
}

export function Shell({ title, back, children }: { title?: string; back?: boolean; children: ReactNode }) {
  const nav = useNavigate();
  const location = useLocation();
  const query = useQueryClient();
  const account = useEmployee();
  const team = usePayrollTeam();
  const workflow = useWorkflowRequests();
  const [dark, setDark] = useState(false);
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [online, setOnline] = useState(true);
  const searchRef = useRef<HTMLInputElement>(null);
  const employee = account.data?.employee;
  const groups = visibleGroups(Boolean(employee?.is_approver || team.data?.length || workflow.data?.some(workflowDecisionFor)));
  const items: WorkspaceItem[] = groups.flatMap((group) => [...group.items] as WorkspaceItem[]);
  const results = items.filter((item) => item.label.toLowerCase().includes(q.trim().toLowerCase()));

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    try { setCollapsed(localStorage.getItem("ess-sidebar-collapsed") === "true"); } catch { /* storage unavailable */ }
  }, []);

  const active = (to: string) => location.pathname === to || (to !== "/home" && location.pathname.startsWith(to + "/"));
  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem("ess-sidebar-collapsed", String(next)); } catch { /* storage unavailable */ }
  }
  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
  }

  async function signOut() {
    await query.cancelQueries();
    query.clear();
    await payroll.auth.signOut();
    await nav({ to: "/login", search: loginSearch(), replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <aside aria-label="Workspace sidebar" className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r bg-card lg:flex ${collapsed ? "w-16" : "w-60"}`}>
        <div className={`flex h-16 shrink-0 items-center border-b ${collapsed ? "justify-center" : "px-5"}`}>
          {collapsed ? <Link to="/home" aria-label="Pinyx ESS" className="grid size-9 place-items-center rounded-md bg-primary text-lg font-bold text-primary-foreground">p</Link> : <Brand />}
        </div>
        {!collapsed && account.data?.company?.name && <div className="mx-3 mt-3 rounded-md border bg-background px-3 py-2.5"><p className="truncate text-sm font-semibold">{account.data.company.name}</p></div>}
        <nav aria-label="Workspace modules" className="min-h-0 flex-1 space-y-4 overflow-y-auto p-2.5">
          {groups.map((group) => <div key={group.label} className="space-y-0.5">
            {!collapsed && <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase text-muted-foreground">{group.label}</p>}
            {group.items.map((item) => <Link key={item.to} to={item.to} title={collapsed ? `${item.label}${"upcoming" in item ? " · Coming soon" : ""}` : undefined} aria-label={`${item.label}${"upcoming" in item ? " · Coming soon" : ""}`} aria-current={active(item.to) ? "page" : undefined} className={`flex min-h-9 items-center gap-2.5 rounded-md text-sm ${collapsed ? "justify-center" : "px-3"} ${active(item.to) ? "bg-secondary font-semibold text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><item.icon className="size-4 shrink-0" />{!collapsed && <span className="py-1">{item.label}{"upcoming" in item && <span className="block text-[10px] leading-tight text-muted-foreground">Coming soon</span>}</span>}</Link>)}
          </div>)}
        </nav>
        <div className={`shrink-0 border-t ${collapsed ? "p-2" : "p-3"}`}>
          {!collapsed && <InstallControl />}
          <div className="flex items-center gap-2">
            {!collapsed && <><UserCircle className="size-8 shrink-0 text-muted-foreground" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{employee?.name ?? "Employee"}</p><p className="truncate text-xs text-muted-foreground">{employee?.emp_code}</p></div></>}
            <Button className={collapsed ? "mx-auto" : undefined} size="icon" variant="ghost" title="Sign out" aria-label="Sign out" onClick={() => void signOut()}><LogOut /></Button>
          </div>
        </div>
      </aside>
      <div className={collapsed ? "lg:pl-16" : "lg:pl-60"}>
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b bg-card px-3 sm:px-6">
          <div className="lg:hidden"><Brand /></div>
          <div className="hidden min-w-0 items-center gap-3 text-sm text-muted-foreground lg:flex">
            <Button size="icon" variant="ghost" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={toggleSidebar}>{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</Button>
            <Home className="size-4 shrink-0" /><span>/</span><span className="truncate text-foreground">{title || "Home"}</span>
          </div>
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
            <Button variant="ghost" size="icon" title="Search workspace" aria-label="Search workspace" onClick={() => setSearchOpen(true)}><Search /></Button>
            <Button variant="ghost" size="icon" title="Change theme" aria-label="Change theme" onClick={toggleTheme}>{dark ? <Sun /> : <Moon />}</Button>
            <Button asChild variant="ghost" size="icon" title="Notifications"><Link to="/notifications" aria-label="Notifications"><Bell /></Link></Button>
            <Button asChild variant="ghost" size="icon" title="My profile"><Link to="/profile" aria-label="My profile"><UserCircle /></Link></Button>
          </div>
        </header>
        {!online && <p role="status" className="border-b bg-secondary px-4 py-2 text-xs sm:px-8">Offline · Live services unavailable</p>}
        <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 pb-28 sm:px-8 lg:pb-8">
          {title && <div className="flex items-center gap-3">{back && <Button variant="ghost" size="icon" aria-label="Back" onClick={() => nav({ to: "/home" })}><ArrowLeft /></Button>}<h1 className="text-2xl font-semibold">{title}</h1></div>}
          {children}
          <footer className="flex flex-wrap justify-between gap-2 border-t pt-5 text-xs text-muted-foreground"><span>© 2026 Pinyx · Employee self-service</span><Button variant="ghost" size="sm" className="-my-2 lg:hidden" onClick={() => void signOut()}><LogOut />Sign out</Button></footer>
        </main>
      </div>
      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {mobileItems.map(({ to, label, icon: Icon }) => <Link key={to} to={to} aria-current={active(to) ? "page" : undefined} className={`flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] ${active(to) ? "font-semibold text-primary" : "text-muted-foreground"}`}><Icon className="size-5" />{label}</Link>)}
      </nav>
      <Dialog open={searchOpen} onOpenChange={(open) => { setSearchOpen(open); if (!open) setQ(""); }}>
        <DialogContent className="w-[calc(100%-2rem)]" onOpenAutoFocus={(event) => { event.preventDefault(); searchRef.current?.focus(); }}>
          <DialogTitle>Search workspace</DialogTitle><DialogDescription className="sr-only">Search modules by name.</DialogDescription>
          <input ref={searchRef} aria-label="Module name" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search modules…" className="w-full rounded-md border bg-card px-3 py-2 text-sm" />
          <div className="max-h-[40vh] space-y-1 overflow-y-auto">{results.length ? results.map((item) => <Link key={item.to} to={item.to} onClick={() => { setSearchOpen(false); setQ(""); }} className="flex items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-muted"><item.icon className="size-4 shrink-0 text-primary" /><span>{item.label}{"upcoming" in item && <span className="block text-xs text-muted-foreground">Coming soon</span>}</span></Link>) : <Empty>No matching modules.</Empty>}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">{title && <h2 className="border-b px-5 py-4 text-sm font-semibold">{title}</h2>}<div className="p-5">{children}</div></section>;
}
export function Empty({ children = "No records yet." }: { children?: ReactNode }) {
  return <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>;
}
export function LoadingState({ label = "Loading live records…" }: { label?: string }) {
  return <Card><p role="status" className="py-8 text-center text-sm text-muted-foreground">{label}</p></Card>;
}
export function ErrorState({ error }: { error: unknown }) {
  return <Card><p role="alert" className="py-6 text-center text-sm text-destructive">{error instanceof Error ? error.message : "Live records could not be loaded."}</p></Card>;
}
export function Status({ children }: { children: ReactNode }) {
  const value = String(children);
  return <span className={`inline-flex w-fit items-center rounded px-2 py-1 text-[11px] font-medium ${["Approved", "Present", "P", "Paid", "Locked", "Resolved", "Complete"].includes(value) ? "bg-success/10 text-success" : ["Rejected", "Absent", "A"].includes(value) ? "bg-destructive/10 text-destructive" : "bg-secondary text-primary"}`}>{children}</span>;
}
export function ComingSoon({ title, detail }: { title: string; detail?: string }) {
  return <Shell title={title}><Card><div className="mx-auto max-w-lg py-10 text-center"><Status>Coming soon</Status><h2 className="mt-4 text-xl font-semibold">{title}</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">{detail ?? "This module does not have a matching live Payroll employee feed yet. No sample records are shown."}</p><Button asChild className="mt-6" variant="outline"><Link to="/home">Back to workspace</Link></Button></div></Card></Shell>;
}
export function IconTile({ to, icon, label }: { to?: AppPath; icon: ReactNode; label: string }) {
  return <Button asChild variant="ghost" className="h-auto justify-start py-4"><Link to={to || "/more"}>{icon}{label}<ArrowUpRight className="ml-auto" /></Link></Button>;
}
