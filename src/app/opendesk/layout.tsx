import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "OpenDesk — Anonymous Student Feedback",
  description:
    "Submit anonymous questions, complaints, welfare concerns, or suggestions directly to your Course Reps and track replies privately with a tracking code.",
  alternates: { canonical: "/opendesk" },
  openGraph: {
    title: "OpenDesk — Anonymous Feedback Channel | 2k31FOC Desk",
    description:
      "Voice concerns, share suggestions anonymously, and view Course Rep replies for UI Faculty of Computing (2K31).",
    url: "/opendesk",
  },
};

export default function OpenDeskLayout({ children }: { children: React.ReactNode }) {
  return children;
}
