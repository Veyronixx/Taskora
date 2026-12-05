// Stroke paths (24px viewBox, 1.75 stroke) shared by the desktop rail and the mobile tab bar.
export const navIcons: Record<string, string> = {
  "/dashboard": "M8 3v3M16 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8.5 14l2.5 2.5 4.5-4.5",
  "/analytics": "M4 20V10M10 20V4M16 20v-7M21 20H3",
  "/activity": "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  "/projects": "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  "/plan": "M9 4h6M9 4a1 1 0 0 0-1 1v1h8V5a1 1 0 0 0-1-1M8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2M9 12l2 2 4-4M9 17h6",
  "/review": "M4 19h16M7 16V11M12 16V7M17 16v-3M5 5l4 3 5-3 5 2",
  "/finance": "M3 7h18v11H3zM3 7l2-3h14l2 3M12 15.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.5 12.5h.01M17.5 12.5h.01",
};

export type NavLink = { href: string; label: string; short: string };

export const navGroups: { label: string; links: NavLink[] }[] = [
  {
    label: "Uang",
    links: [
      { href: "/finance", label: "Cashflow", short: "Uang" },
      { href: "/plan", label: "Rencana", short: "Rencana" },
      { href: "/review", label: "Laporan", short: "Laporan" },
    ],
  },
  {
    label: "Kerja",
    links: [
      { href: "/dashboard", label: "Hari ini", short: "Hari ini" },
      { href: "/projects", label: "Proyek", short: "Proyek" },
      { href: "/analytics", label: "Statistik", short: "Statistik" },
      { href: "/activity", label: "Aktivitas", short: "Log" },
    ],
  },
];

export function isActive(href: string, currentPath: string): boolean {
  if (href === "/dashboard") return currentPath === "/dashboard" || currentPath === "/" || currentPath === "";
  if (href === "/projects") return currentPath === "/projects" || currentPath === "/project";
  return currentPath === href || currentPath.startsWith(href + "/");
}

// Six-lobed guilloche rose used as the brand mark.
export const brandMark =
  "M21 12L22.2 12.7L23.2 13.5L23.7 14.3L23.8 15.2L23.3 15.8L22.4 16.3L21.2 16.5L19.8 16.5L18.5 16.3L17.3 16.1L16.5 16L16.1 16.1L16 16.5L16.1 17.3L16.3 18.5L16.5 19.8L16.5 21.2L16.3 22.4L15.8 23.3L15.2 23.8L14.3 23.7L13.5 23.2L12.7 22.2L12 21L11.5 19.8L11.1 18.7L10.8 17.9L10.5 17.6L10.1 17.7L9.4 18.2L8.6 19L7.5 19.8L6.3 20.5L5.1 20.9L4.1 21L3.4 20.6L3 19.9L3.1 18.9L3.5 17.7L4.2 16.5L5 15.4L5.8 14.6L6.3 13.9L6.4 13.5L6.1 13.2L5.3 12.9L4.2 12.5L3 12L1.8 11.3L0.8 10.5L0.3 9.7L0.2 8.8L0.7 8.2L1.6 7.7L2.8 7.5L4.2 7.5L5.5 7.7L6.7 7.9L7.5 8L7.9 7.9L8 7.5L7.9 6.7L7.7 5.5L7.5 4.2L7.5 2.8L7.7 1.6L8.2 0.7L8.8 0.2L9.7 0.3L10.5 0.8L11.3 1.8L12 3L12.5 4.2L12.9 5.3L13.2 6.1L13.5 6.4L13.9 6.3L14.6 5.8L15.4 5L16.5 4.2L17.7 3.5L18.9 3.1L19.9 3L20.6 3.4L21 4.1L20.9 5.1L20.5 6.3L19.8 7.5L19 8.6L18.2 9.4L17.7 10.1L17.6 10.5L17.9 10.8L18.7 11.1L19.8 11.5Z";
