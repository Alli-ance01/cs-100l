import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "UI Lecture Venues & Campus Directions",
  description:
    "Find University of Ibadan 100L lecture theatres, landmark notes, and direct Google Maps links for Faculty of Computing classes.",
  alternates: { canonical: "/venues" },
  openGraph: {
    title: "UI Lecture Venues & Directions | 2k31FOC Desk",
    description:
      "Quick campus hall landmarks and Google Maps directions for UI Faculty of Computing classes.",
    url: "/venues",
  },
};

export default function VenuesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
