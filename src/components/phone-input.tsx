import { phonePrefix } from "@/lib/phone";

export function PhoneInput({ id, value, country, onChange, required, disabled, invalid }: { id?: string; value: string; country: string; onChange: (value: string) => void; required?: boolean; disabled?: boolean; invalid?: boolean }) {
  const prefix = phonePrefix(country);
  const compact = value.replace(/[ ()-]/g, "");
  const savedPrefix = compact.startsWith("+91") ? "+91" : compact.startsWith("+44") ? "+44" : "";
  const digits = savedPrefix ? compact.slice(savedPrefix.length) : country === "UK" && compact.startsWith("0") ? compact.slice(1) : compact;
  return <span className="phone-input"><span className="phone-prefix" aria-label="Country code">{savedPrefix || prefix || "Code"}</span><input id={id} type="tel" inputMode="numeric" autoComplete="tel-national" value={digits} maxLength={10} placeholder={prefix ? "10-digit number" : "Select country first"} disabled={disabled || !prefix} required={required} aria-invalid={invalid || undefined} onChange={event => { const next = event.target.value.replace(/\D/g, "").slice(0, 10); onChange(next ? `${prefix}${next}` : ""); }} /></span>;
}
