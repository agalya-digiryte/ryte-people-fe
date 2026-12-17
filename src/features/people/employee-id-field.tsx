import { useEffect, useRef, useState } from "react";
import { userApi } from "@/lib/user-api";

export function EmployeeIdField({ value, onChange, userId = "" }: { value: string; onChange: (value: string) => void; userId?: string }) {
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    const format = /^HR-DR-S[0-9]{4}$/.test(value.trim());
    const error = !value ? "" : !format ? "Use HR-DR-S followed by exactly four digits, for example HR-DR-S0001." : "Checking employee ID…";
    setMessage(error); input.current?.setCustomValidity(error);
    if (!format) return;
    const timer = window.setTimeout(async () => {
      try {
        const result = await userApi<{ available: boolean; message: string }>(`/user/employee-id-availability?employee_id=${encodeURIComponent(value.trim())}&exclude_user_id=${encodeURIComponent(userId)}`, { cache: "no-store" });
        if (active) { setMessage(result.message); input.current?.setCustomValidity(result.available ? "" : result.message); }
      } catch { if (active) { const error = "Unable to check employee ID. Please try again."; setMessage(error); input.current?.setCustomValidity(error); } }
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [value, userId]);
  return <label className="draft-input-field"><span>Employee ID <b className="wizard-asterisk">*</b></span><input ref={input} value={value} onChange={event => onChange(event.target.value)} required pattern="HR-DR-S[0-9]{4}" placeholder="HR-DR-S0001" aria-invalid={Boolean(message)} aria-describedby="employee-id-message" /><small id="employee-id-message" role="status" style={message ? { color: "#b42318" } : undefined}>{message || "Format: HR-DR-S followed by four digits."}</small></label>;
}

