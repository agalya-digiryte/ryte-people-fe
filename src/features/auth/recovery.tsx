import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { confirmResetPassword, resetPassword } from "aws-amplify/auth";
import { AuthLayout, BackToSignIn } from "./auth-layout";
import { passwordHint, validNewPassword } from "./password-policy";

function recoveryError(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "CodeMismatchException") return "That code is incorrect. Check the code and try again.";
  if (name === "ExpiredCodeException") return "That code has expired. Request a new code.";
  if (name === "InvalidPasswordException") return "Your password does not meet the account password requirements.";
  if (name === "LimitExceededException" || name === "TooManyRequestsException") return "Too many attempts. Please wait and try again.";
  return "Unable to complete the request. Please try again or contact your administrator.";
}

export function RecoveryRequest() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Enter a valid work email."); return; }
    setError(""); setBusy(true);
    try {
      const result = await resetPassword({ username: email.trim() });
      if (result.nextStep.resetPasswordStep === "CONFIRM_RESET_PASSWORD_WITH_CODE") { sessionStorage.setItem("ryte-reset-email", email.trim()); router.push("/reset-password"); }
      else setError("Unable to start password recovery. Please contact your administrator.");
    } catch (caught) { setError(recoveryError(caught)); }
    finally { setBusy(false); }
  }
  return <AuthLayout><BackToSignIn /><h2>Reset your password</h2><p className="login-intro">Enter your work email to request a password reset code.</p>
    <form onSubmit={submit} noValidate><div className="field"><label htmlFor="recovery-email">Work email</label><input id="recovery-email" type="email" autoComplete="email" placeholder="you@company.com" value={email} onChange={event => setEmail(event.target.value)} aria-invalid={Boolean(error)} /></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary sign-in-button" type="submit" disabled={busy}>{busy ? "Sending…" : "Send reset code"}</button>
    </form><p className="login-help">Already have a code? <Link className="inline-link" href="/reset-password">Enter your code</Link></p>
  </AuthLayout>;
}

export function NewPassword() {
  const [email, setEmail] = useState("");
  useEffect(() => { setEmail(sessionStorage.getItem("ryte-reset-email") ?? ""); }, []);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Enter a valid work email."); return; }
    if (!code.trim()) { setError("Enter your reset code."); return; }
    if (!password || password !== confirm) { setError("Enter and confirm the same new password."); return; }
    if (!validNewPassword(password)) { setError(passwordHint); return; }
    setError(""); setBusy(true);
    try {
      await confirmResetPassword({ username: email.trim(), confirmationCode: code.trim(), newPassword: password });
      sessionStorage.removeItem("ryte-reset-email"); setPassword(""); setConfirm(""); setCode(""); setSaved(true);
    } catch (caught) { setError(recoveryError(caught)); }
    finally { setBusy(false); }
  }
  return <AuthLayout><BackToSignIn /><h2>{saved ? "Password updated" : "Choose a new password"}</h2>
    {saved ? <><p className="login-intro">Your password has been updated. You can now sign in.</p><Link className="button button-primary sign-in-button" href="/login">Back to sign in</Link></> : <><p className="login-intro">Enter the code sent to your account and choose a new password.</p>
    <form onSubmit={submit} noValidate>
      <div className="field"><label htmlFor="reset-email">Work email</label><input id="reset-email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} /></div>
      <div className="field"><label htmlFor="reset-code">Reset code</label><input id="reset-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)} /></div>
      <div className="field"><label htmlFor="new-password">New password</label><div className="password-wrap"><input id="new-password" type={show ? "text" : "password"} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} /><button className="password-toggle" type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide passwords" : "Show passwords"}>{show ? "Hide" : "Show"}</button></div><p className="field-hint">{passwordHint}</p></div>
      <div className="field"><label htmlFor="confirm-password">Confirm new password</label><input id="confirm-password" type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} /></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary sign-in-button" type="submit" disabled={busy}>{busy ? "Updating…" : "Reset password"}</button>
    </form><p className="login-help">Need a new code? <Link className="inline-link" href="/forgot-password">Request a code</Link></p></>}
  </AuthLayout>;
}
