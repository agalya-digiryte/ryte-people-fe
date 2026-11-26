import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/app-shell";
import { DesignSystem } from "@/components/design-system";
import { SignIn } from "@/features/auth/sign-in";
import { RecoveryRequest, NewPassword } from "@/features/auth/recovery";
import { Verification } from "@/features/auth/verification";

export function App() {
  return <Routes>
    <Route path="/" element={<AppShell />} />
    <Route path="/login" element={<SignIn />} />
    <Route path="/forgot-password" element={<RecoveryRequest />} />
    <Route path="/reset-password" element={<NewPassword />} />
    <Route path="/verify" element={<Verification />} />
    <Route path="/design-system" element={<DesignSystem />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
