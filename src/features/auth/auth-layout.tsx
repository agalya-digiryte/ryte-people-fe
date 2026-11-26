import { Link } from "react-router-dom";

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="login-page">
    <div className="login-brand brand"><span className="brand-symbol">r<span>.</span></span><span>Ryte <strong>People</strong></span></div>
    <div className="login-grid">
      <section className="login-story"><div className="story-inner"><span className="story-line" /><h1>Good to have<br />you here<span>.</span></h1><p>All the people and everyday moments that make work, work — together in one place.</p></div><div className="story-bottom"><span>PEOPLE FIRST, ALWAYS</span><span>✳</span></div></section>
      <section className="login-form-section"><div className="login-form-wrap">{children}</div><footer className="login-footer"><span>© Ryte People</span><span>People make the difference.</span></footer></section>
    </div>
  </main>;
}

export function BackToSignIn() {
  return <Link to="/login" className="back-link">← Back to sign in</Link>;
}
