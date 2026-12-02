import type { Metadata } from "next";
import { MonitoringScreen } from "@/features/admin/components/exams/monitoring-screen";

export const metadata: Metadata = { title: "Exam Monitoring" };

export default function AdminExamMonitoringPage() {
  return <MonitoringScreen />;
}
