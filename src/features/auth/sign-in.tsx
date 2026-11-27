import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { confirmSignIn, signIn, type SignInOutput } from "aws-amplify/auth";
import { QRCodeSVG } from "qrcode.react";
import { AuthLayout } from "./auth-layout";

type Stage = "credentials" | "password" | "totp-setup" | "totp";

export function SignIn() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [setupUri, setSetupUri] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function advance(result: SignInOutput): Promise<void> {
    const next = result.nextStep;
    if (result.isSignedIn || next.signInStep === "DONE") { router.replace("/"); return; }
    if (next.signInStep === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") {
      if (next.missingAttributes?.length) { setError("Additional account information is required. Please contact your administrator."); return; }
      setPassword(""); setConfirmation(""); setStage("password"); return;
    }
    if (next.signInStep === "CONTINUE_SIGN_IN_WITH_TOTP_SETUP") { setSecret(next.totpSetupDetails.sharedSecret); setSetupUri(next.totpSetupDetails.getSetupUri("Ryte People", email.trim()).toString()); setCode(""); setStage("totp-setup"); return; }
    if (next.signInStep === "CONFIRM_SIGN_IN_WITH_TOTP_CODE") { setCode(""); setStage("totp"); return; }
    if ((next.signInStep === "CONTINUE_SIGN_IN_WITH_MFA_SELECTION" || next.signInStep === "CONTINUE_SIGN_IN_WITH_MFA_SETUP_SELECTION") && next.allowedMFATypes?.includes("TOTP")) { await advance(await confirmSignIn({ challengeResponse: "TOTP" })); return; }
    setError("This sign-in requires an additional step. Please contact your administrator.");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (stage === "credentials" && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !password)) { setError("Enter a valid work email and password."); return; }
    if (stage === "password" && (!password || password !== confirmation)) { setError("Enter and confirm the same new password."); return; }
    if ((stage === "totp" || stage === "totp-setup") && !/^\d{6}$/.test(code)) { setError("Enter the six-digit code from your authenticator app."); return; }
    setBusy(true);
    try {
      const result = stage === "credentials" ? await signIn({ username: email.trim(), password, options: { authFlowType: "USER_SRP_AUTH" } }) : await confirmSignIn({ challengeResponse: stage === "password" ? password : code });
      await advance(result);
    } catch (caught) {
      const name = caught instanceof Error ? caught.name : "";
      setError(name === "CodeMismatchException" ? "That code is incorrect. Check your authenticator app and try again." : name === "InvalidPasswordException" ? "Your new password does not meet the password requirements. Try a stronger password." : name === "NotAuthorizedException" || name === "UserNotFoundException" ? "Check your email and password, or start sign-in again." : name === "ExpiredCodeException" ? "This sign-in attempt has expired. Start again." : "Unable to continue sign-in. Please try again or contact your administrator.");
    } finally { setBusy(false); }
  }

  function restart() { setStage("credentials"); setPassword(""); setConfirmation(""); setCode(""); setSecret(""); setSetupUri(""); setError(""); }

  return <AuthLayout>
    <h2>{stage === "credentials" ? "Welcome back" : stage === "password" ? "Create a new password" : stage === "totp-setup" ? "Set up your authenticator" : "Verify it’s you"}</h2>
    <p className="login-intro">{stage === "credentials" ? "Sign in to your Ryte People account." : stage === "password" ? "Choose a new password to complete your first sign-in." : stage === "totp-setup" ? "Scan the QR code with your authenticator app, then enter its six-digit code." : "Enter the six-digit code from your authenticator app."}</p>
    <form onSubmit={submit} noValidate>
      {stage === "credentials" && <div className="field"><label htmlFor="email">Work email</label><input id="email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@company.com" /></div>}
      {(stage === "credentials" || stage === "password") && <><div className="field"><div className="field-heading"><label htmlFor="password">{stage === "password" ? "New password" : "Password"}</label>{stage === "credentials" && <Link href="/forgot-password" className="text-link">Forgot password?</Link>}</div><div className="password-wrap"><input id="password" type={show ? "text" : "password"} autoComplete={stage === "password" ? "new-password" : "current-password"} value={password} onChange={event => setPassword(event.target.value)} /><button className="password-toggle" type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button></div></div>{stage === "password" && <div className="field"><label htmlFor="confirm-password">Confirm new password</label><input id="confirm-password" type={show ? "text" : "password"} autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} /></div>}</>}
      {stage === "totp-setup" && <div className="form-notice"><div style={{ background: "#fff", padding: 12, width: "fit-content", margin: "0 auto 16px" }}><QRCodeSVG value={setupUri} size={192} marginSize={2} title="Authenticator setup QR code" /></div><details><summary>Can’t scan? Enter a setup key</summary><p>Enter this key manually in your authenticator app. Keep it private.</p><code style={{ overflowWrap: "anywhere", userSelect: "all" }}>{secret}</code></details></div>}
      {(stage === "totp" || stage === "totp-setup") && <div className="field"><label htmlFor="code">Authenticator code</label><input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ""))} /></div>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary sign-in-button" type="submit" disabled={busy}>{busy ? "Please wait…" : stage === "credentials" ? "Sign in" : "Continue"}</button>
    </form>
    {stage !== "credentials" && <p className="login-help"><button className="text-link" type="button" onClick={restart} disabled={busy}>Start sign-in again</button></p>}
    {stage === "credentials" && <><div className="auth-divider"><span>or</span></div><button type="button" className="google-button" disabled>Continue with Google</button><p className="auth-method-help">Google sign-in is currently unavailable.</p><p className="login-help">Need help with your account? <span>Contact your administrator.</span></p></>}
  </AuthLayout>;
}
