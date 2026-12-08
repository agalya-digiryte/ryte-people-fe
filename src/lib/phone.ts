export function phoneError(value: string, country: string): string {
  const input = value.trim();
  if (!input) return "Phone number is required.";
  if (input.length > 25 || !/^\+?[0-9][0-9 ()-]*$/.test(input)) return "Use digits, spaces, brackets or hyphens; + is allowed only at the beginning.";
  if (!country) return "Choose a country of employment first.";
  const number = input.replace(/[ ()-]/g, "");
  if (number.startsWith("+91")) return /^\+91[1-9][0-9]{9}$/.test(number) ? "" : "Enter +91 followed by a 10-digit Indian phone number.";
  if (number.startsWith("+44")) return /^\+44(?:[12][0-9]{8,9}|7[0-9]{9})$/.test(number) ? "" : "Enter a UK phone number after +44 without the leading 0.";
  if (number.startsWith("+")) return "Use the +91 or +44 country code.";
  if (country === "India") return /^[1-9][0-9]{9}$/.test(number) ? "" : "Enter a 10-digit Indian phone number.";
  return /^0(?:[12][0-9]{8,9}|7[0-9]{9})$/.test(number) ? "" : "Enter a UK phone number starting with 01, 02 or 07, or use +44.";
}
