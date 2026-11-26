
import { useState } from "react";
import { Icon } from "@/components/icon";
import { AuthLayout, BackToSignIn } from "./auth-layout";

export function Verification() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = !code.trim() ? "Enter your verification code." : !/^\d{6}$/.test(code.trim()) ? "Enter the six-digit code." : "";
    setError(message);
    setNotice(message ? "" : "Your verification code has been accepted.");
    if (message) document.getElementById("verification-code")?.focus();
  }

  return <AuthLayout><BackToSignIn /><h2>Verify it’s you</h2><p className="login-intro">Enter the six-digit verification code provided for your account.</p>
    <form onSubmit={submit} noValidate><div className="field"><label htmlFor="verification-code">Verification code</label><input id="verification-code" type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="Enter six-digit code" value={code} onChange={event => setCode(event.target.value)} aria-invalid={!!error} aria-describedby={error ? "verification-code-error" : "verification-hint"} /><p className="field-hint" id="verification-hint">You can paste a code or use your device’s autofill.</p>{error && <p className="field-error" id="verification-code-error">{error}</p>}</div>
      {notice && <p className="form-notice" role="status">{notice}</p>}
      <button className="button button-primary sign-in-button" type="submit">Verify and continue <Icon name="arrow" /></button>
    </form><p className="login-help">Need another code? <button type="button" className="text-link" onClick={() => { setError(""); setNotice("A new verification code has been sent."); }}>Resend code</button></p><p className="login-help">Code expired or not working? Request a new one or contact your administrator.</p>
  </AuthLayout>;
}
