import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Restricted",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function HqLayout({ children }: { children: React.ReactNode }) {
  return children;
}
