import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Course Rep Console",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function RepLayout({ children }: { children: React.ReactNode }) {
  return children;
}
