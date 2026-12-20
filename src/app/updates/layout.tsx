import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Live Notices & Announcements",
  description:
    "Official Faculty of Computing and departmental notices, live virtual class links, venue updates, and urgent Course Rep announcements for UI Class of 2K31.",
  alternates: { canonical: "/updates" },
  openGraph: {
    title: "Live Notices & Announcements | 2k31FOC Desk",
    description:
      "Official departmental & faculty notices, virtual links, and urgent updates from your Course Reps.",
    url: "/updates",
  },
};

export default function UpdatesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
