export function ProfileCompletionIndicator({ completed, total }: { completed: number; total: number }) {
  const percent = Math.floor(completed / total * 100);
  return <div className="profile-completion" role="progressbar" aria-label="Profile fields completed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${completed} of ${total} profile fields completed`}>
    <div className="profile-completion-ring"><svg viewBox="0 0 40 40" aria-hidden="true"><circle className="profile-completion-track" cx="20" cy="20" r="17" /><circle className="profile-completion-progress" cx="20" cy="20" r="17" pathLength="100" strokeDasharray={`${percent} 100`} /></svg><strong>{percent}%</strong></div>
    <div><strong>Profile completion</strong><span>{completed} of {total} fields filled</span></div>
  </div>;
}
