import { useState } from "react";
import { signInWithRedirect } from "aws-amplify/auth";
import styles from "./sign-in.module.css";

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

  return <main className={styles.page}>
    <section className={styles.card} aria-labelledby="sign-in-title">
    <div className={`brand ${styles.brand}`}><span className={`brand-symbol ${styles.symbol}`}>r<span>.</span></span><span>Ryte <strong>People</strong></span></div>
    <h1 id="sign-in-title" className={styles.heading}>Welcome back<span>.</span></h1>
    <p className={styles.intro}>Your workday starts here.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button type="button" className={styles.googleButton} onClick={startGoogleSignIn} disabled={busy} aria-busy={busy}>
      <span className={styles.googleIcon} aria-hidden="true"><svg viewBox="0 0 48 48" width="22" height="22"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11c-.5 2.5-1.9 4.6-4 6v5.1h6.7c3.9-3.6 5.9-8.8 5.9-14.8z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.7-5.1c-1.8 1.2-4.1 2-6.8 2-5.3 0-9.9-3.6-11.5-8.5H5.6v5.2A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.5 27.5a12 12 0 0 1 0-7V15.3H5.6a20 20 0 0 0 0 17.4z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3l5.9-5.9A19.7 19.7 0 0 0 24 4 20 20 0 0 0 5.6 15.3l6.9 5.2C14.1 15.6 18.7 12 24 12z"/></svg></span>
      <span>{busy ? "Redirecting to Google…" : "Continue with Google"}</span>
    </button>
    <p className={styles.support}>Use your company Google Workspace account.</p>
    <p className={styles.help}>Need help? <strong>Contact your administrator.</strong></p>
    </section>
  </main>;
}
