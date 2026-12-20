import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Assignments, Deadlines & Personal To-Dos",
  description:
    "Track departmental assignments, UI LMS discussions, quizzes, submission deadlines, and private personal study to-dos for UI Faculty of Computing (Class of 2K31).",
  alternates: { canonical: "/tasks" },
  openGraph: {
    title: "Assignments & Deadlines | 2k31FOC Desk",
    description:
      "Never miss a deadline — track departmental assignments, LMS discussions, and personal study tasks.",
    url: "/tasks",
  },
};

export default function TasksLayout({ children }: { children: React.ReactNode }) {
  return children;
}
