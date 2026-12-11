export const phonePrefix = (country: string) => country === "India" ? "+91" : country === "UK" || country === "United Kingdom" ? "+44" : "";

export function phoneError(value: string, country: string): string {
  const input = value.trim();
  if (!input) return "Phone number is required.";
  if (input.length > 25 || !/^\+?[0-9][0-9 ()-]*$/.test(input)) return "Use digits, spaces, brackets or hyphens; + is allowed only at the beginning.";
  if (!country) return "Choose a country of employment first.";
  const number = input.replace(/[ ()-]/g, "");
  if (number.startsWith("+91")) return /^\+91[1-9][0-9]{9}$/.test(number) ? "" : "Enter +91 followed by a 10-digit Indian phone number.";
  if (number.startsWith("+44")) {
    const local = number.slice(3);
    if (local.startsWith("0")) return "Remove the 0 after +44. For example, 07123 456789 becomes +44 7123 456789.";
    if (local.startsWith("7")) return /^7[0-9]{9}$/.test(local) ? "" : `A UK mobile number needs 10 digits after +44. You entered ${local.length}.`;
    if (/^[12]/.test(local)) return /^[12][0-9]{9}$/.test(local) ? "" : `A UK landline needs 10 digits after +44. You entered ${local.length}.`;
    return "After +44, start with 7 for a mobile number or 1 or 2 for a landline.";
  }
  if (number.startsWith("+")) return "Use the +91 or +44 country code.";
  if (country === "India") return /^[1-9][0-9]{9}$/.test(number) ? "" : "Enter a 10-digit Indian phone number.";
  if (number.startsWith("07")) return /^07[0-9]{9}$/.test(number) ? "" : `A UK mobile number starting with 07 needs 11 digits. You entered ${number.length}.`;
  if (/^0[12]/.test(number)) return /^0[12][0-9]{8,9}$/.test(number) ? "" : `A UK landline starting with 01 or 02 needs 10 or 11 digits. You entered ${number.length}.`;
  return "Enter a UK phone number starting with 01, 02 or 07, or use +44.";
}
