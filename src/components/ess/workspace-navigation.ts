import { LayoutDashboard, Bell, CalendarDays, CircleHelp, ClipboardCheck, ClipboardList, Clock3, CreditCard, DoorOpen, FileText, Grid2X2, Home, LifeBuoy, Megaphone, Plane, Settings, ShieldCheck, UserCircle, UserRoundCheck, Users, Wallet } from "lucide-react";

export const workspaceGroups = [
  { label: "Workspace", items: [
    { to: "/home", label: "Home", icon: Home },
    { to: "/attendance", label: "Attendance", icon: Clock3 },
    { to: "/leave", label: "Leave", icon: CalendarDays },
    { to: "/payroll", label: "Payroll", icon: Wallet },
  ] },
  { label: "Self service", items: [
    { to: "/profile", label: "My profile", icon: UserCircle },
    { to: "/documents", label: "My documents", icon: FileText },
    { to: "/expenses", label: "Expenses", icon: CreditCard },
    { to: "/travel", label: "Travel", icon: Plane },
    { to: "/requests", label: "My requests", icon: ClipboardList },
    { to: "/helpdesk", label: "HR helpdesk", icon: LifeBuoy },
  ] },
  { label: "Company", items: [
    { to: "/directory", label: "Team directory", icon: Users },
    { to: "/updates", label: "Company updates", icon: Megaphone, upcoming: true },
    { to: "/holidays", label: "Holiday calendar", icon: CalendarDays },
    { to: "/faq", label: "FAQ", icon: CircleHelp },
  ] },
  { label: "My journey", items: [
    { to: "/onboarding", label: "Onboarding", icon: UserRoundCheck },
    { to: "/exit", label: "Resignation and exit", icon: DoorOpen },
  ] },
  { label: "Account", items: [
    { to: "/notifications", label: "Notifications", icon: Bell },
    { to: "/settings", label: "Settings", icon: Settings },
  ] },
] as const;

export const managerGroup = { label: "Manager", items: [
  { to: "/team-dashboard", label: "Team dashboard", icon: LayoutDashboard },
  { to: "/my-team", label: "My team", icon: Users },
  { to: "/approvals", label: "Approvals", icon: ClipboardCheck },
  { to: "/access-control", label: "People and access", icon: ShieldCheck, upcoming: true },
] } as const;

export const moreItem = { to: "/more", label: "More", icon: Grid2X2 } as const;
export type WorkspaceItem = (typeof workspaceGroups)[number]["items"][number] | (typeof managerGroup)["items"][number] | typeof moreItem;
export const mobileItems = [...workspaceGroups[0].items, moreItem];

export function visibleGroups(isManager: boolean) {
  return isManager ? [...workspaceGroups, managerGroup] : workspaceGroups;
}