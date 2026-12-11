import type { Metadata } from "next";

import { AdminExamManager } from "@/components/AdminExamManager";

export const metadata: Metadata = {
  title: "Exam Manager",
  description: "Admin-only exam blueprint and LightGBM model manager.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function AdminPage() {
  return <AdminExamManager />;
}
