import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "100L Academic Library & Past Questions",
  description:
    "Browse and download 390+ organized 100L study materials, lecture slides, textbooks, lab manuals, and past questions for COS 101, COS 102, COS 103, MTH 101, MTH 102, MTH 103, PHY 101, PHY 102, STA 111, STA 122, GST & GES at University of Ibadan.",
  alternates: { canonical: "/resources" },
  openGraph: {
    title: "100L Academic Library & Past Questions | 2k31FOC Desk",
    description:
      "390+ organized University of Ibadan Faculty of Computing 100L lecture notes, textbooks, and past questions — read in-app or download in 1 tap.",
    url: "/resources",
  },
};

export default function ResourcesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
