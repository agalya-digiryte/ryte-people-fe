export const passwordHint = "Use at least 8 characters, including 1 uppercase letter and 1 special character.";
export function validNewPassword(value: string): boolean {
  return value.length >= 8 && /[A-Z]/.test(value) && /[^A-Za-z0-9\s]/.test(value);
}
