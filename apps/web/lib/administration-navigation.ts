import type { NavIcon, NavSection } from "@herbal/config";

export const administrationTabs = [
  { id: "team", label: "Users", icon: "users" },
  { id: "roles", label: "Roles & Permissions", icon: "clipboard-check" },
  { id: "teams", label: "Teams", icon: "users" },
  { id: "custom-fields", label: "Custom Fields", icon: "file-text" },
  { id: "integrations", label: "Integrations", icon: "sparkles" },
  { id: "activity", label: "Audit Logs", icon: "file-text" },
  { id: "business", label: "Company Settings", icon: "building" },
  { id: "profile", label: "Profile", icon: "users" },
  { id: "notifications", label: "Preferences", icon: "settings" },
] as const satisfies readonly { id: string; label: string; icon: NavIcon }[];

export const administrationNavigation: NavSection = {
  label: "Administration",
  items: administrationTabs.map(({ id, label, icon }) => ({
    href: id === "profile" ? "/settings" : `/settings?tab=${id}`,
    label,
    icon,
  })),
};
