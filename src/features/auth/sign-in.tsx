import { useState } from "react";
import { signInWithRedirect } from "aws-amplify/auth";
import { AuthLayout } from "./auth-layout";

export function SignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function startGoogleSignIn() {
    setError("");
    setBusy(true);
    try {
      await signInWithRedirect({ provider: "Google" });
    } catch (caught) {
      console.error("Google sign-in start failed:", caught);
      setBusy(false);
      setError("Unable to start Google sign-in. Please try again or contact your administrator.");
    }
  }

  return <AuthLayout>
    <h2>Welcome back</h2>
    <p className="login-intro">Sign in to your Ryte People account with your company Google account.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button type="button" className="google-button" onClick={startGoogleSignIn} disabled={busy} aria-busy={busy}>
      {busy ? "Redirecting to Google…" : "Continue with Google"}
    </button>
    <p className="auth-method-help">Use your company Google Workspace account.</p>
    <p className="login-help">Need help with your account? <span>Contact your administrator.</span></p>
  </AuthLayout>;
}
