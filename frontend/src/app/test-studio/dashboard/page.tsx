import type { Metadata } from "next";

import { StudentDashboardClient } from "@/components/test-studio/StudentDashboardClient";

export const metadata: Metadata = {
  title: "Student Dashboard",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function StudentDashboardPage() {
  return <StudentDashboardClient />;
}
