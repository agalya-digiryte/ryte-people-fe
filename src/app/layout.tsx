import type { Metadata } from "next";
import "../styles.css";
import "../features/settings/settings.css";
import "../features/people/employee-documents.css";

export const metadata: Metadata = { title: "Ryte People" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
