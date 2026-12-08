import { ToastNotifications } from "@/components/toast";
import type { Metadata } from "next";
import "../styles.css";
import "../features/settings/settings.css";
import "../features/people/employee-documents.css";
import "../design-system.css";

export const metadata: Metadata = { title: "Ryte People" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}<ToastNotifications /></body></html>;
}
