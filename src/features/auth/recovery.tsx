
import { Link } from "react-router-dom";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { AuthLayout, BackToSignIn } from "./auth-layout";

export function RecoveryRequest() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = !email.trim() ? "Enter your work email." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "Enter a valid email address." : "";
    setError(message);
    setSubmitted(!message);
    if (message) document.getElementById("recovery-email")?.focus();
  }

  return <AuthLayout><BackToSignIn /><h2>Reset your password</h2><p className="login-intro">Enter your work email and we’ll help you get back into your account.</p>
    <form onSubmit={submit} noValidate>
      <div className="field"><label htmlFor="recovery-email">Work email</label><input id="recovery-email" type="email" autoComplete="email" placeholder="you@company.com" value={email} onChange={event => setEmail(event.target.value)} aria-invalid={!!error} aria-describedby={error ? "recovery-email-error" : undefined} />{error && <p className="field-error" id="recovery-email-error">{error}</p>}</div>
      {submitted && <p className="form-notice" role="status">If an account exists for this email, reset instructions will arrive shortly.</p>}
      <button className="button button-primary sign-in-button" type="submit">Send reset instructions <Icon name="arrow" /></button>
    </form>
    <p className="login-help">Already have a reset link? Open it from your email.</p>
  </AuthLayout>;
}

export function NewPassword() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<{password?: string; confirm?: string}>({});
  const [saved, setSaved] = useState(false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: typeof errors = {};
    if (!password) next.password = "Enter a new password.";
    if (!confirm) next.confirm = "Confirm your new password.";
    else if (password !== confirm) next.confirm = "Passwords do not match.";
    setErrors(next);
    setSaved(Object.keys(next).length === 0);
    if (next.password) document.getElementById("new-password")?.focus();
    else if (next.confirm) document.getElementById("confirm-password")?.focus();
  }

  return <AuthLayout><BackToSignIn /><h2>Choose a new password</h2><p className="login-intro">Create a new password for your account and enter it again to confirm.</p>
    <form onSubmit={submit} noValidate>
      <div className="field"><label htmlFor="new-password">New password</label><div className="password-wrap"><input id="new-password" type={show ? "text" : "password"} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} aria-invalid={!!errors.password} aria-describedby={errors.password ? "new-password-error" : undefined} /><button className="password-toggle" type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide passwords" : "Show passwords"} aria-pressed={show}><Icon name={show ? "eyeOff" : "eye"} /></button></div>{errors.password && <p className="field-error" id="new-password-error">{errors.password}</p>}</div>
      <div className="field"><label htmlFor="confirm-password">Confirm new password</label><input id="confirm-password" type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} aria-invalid={!!errors.confirm} aria-describedby={errors.confirm ? "confirm-password-error" : undefined} />{errors.confirm && <p className="field-error" id="confirm-password-error">{errors.confirm}</p>}</div>
      {saved && <p className="form-notice" role="status">Your password has been updated.</p>}
      <button className="button button-primary sign-in-button" type="submit">Reset password <Icon name="arrow" /></button>
    </form><p className="login-help">Reset link expired? <Link className="inline-link" to="/forgot-password">Request a new link.</Link></p>
  </AuthLayout>;
}
