
import { Link } from "react-router-dom";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { AuthLayout } from "./auth-layout";

export function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [signInError, setSignInError] = useState("");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: typeof errors = {};
    if (!email.trim()) next.email = "Enter your work email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid email address.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    if (next.email) document.getElementById("email")?.focus();
    else if (next.password) document.getElementById("password")?.focus();
    else setSignInError("Sign-in is currently unavailable. Please contact your administrator for access.");
  }

  return <AuthLayout>
    <h2>Welcome back</h2>
    <p className="login-intro">Sign in to your Ryte People account.</p>
    <form onSubmit={submit} noValidate>
      <div className="field"><label htmlFor="email">Work email</label><input id="email" name="email" type="email" autoComplete="username" placeholder="you@company.com" value={email} onChange={event => setEmail(event.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-error" : undefined} />{errors.email && <p id="email-error" className="field-error">{errors.email}</p>}</div>
      <div className="field"><div className="field-heading"><label htmlFor="password">Password</label><Link to="/forgot-password" className="text-link">Forgot password?</Link></div><div className="password-wrap"><input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={event => setPassword(event.target.value)} aria-invalid={!!errors.password} aria-describedby={errors.password ? "password-error" : undefined} /><button type="button" className="password-toggle" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}><Icon name={show ? "eyeOff" : "eye"} /></button></div>{errors.password && <p id="password-error" className="field-error">{errors.password}</p>}</div>
      {signInError && <p className="form-error" role="alert">{signInError}</p>}
      <button className="button button-primary sign-in-button" type="submit">Sign in <Icon name="arrow" /></button>
    </form>
    <div className="auth-divider"><span>or</span></div>
    <button type="button" className="google-button" disabled>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20.4 20.4 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8z"/><path fill="#EA4335" d="M24 12c3 0 5.6 1 7.7 3l5.9-5.8A19.7 19.7 0 0 0 24 4 20.4 20.4 0 0 0 5.8 15.1l6.8 5.3C14.2 15.6 18.7 12 24 12z"/></svg>
      Continue with Google
    </button>
    <p className="auth-method-help">Google sign-in is currently unavailable.</p>
    <p className="login-help">Need help with your account? <span>Contact your administrator.</span></p>
  </AuthLayout>;
}
