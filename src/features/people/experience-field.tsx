export function ExperienceField({ value, onChange }: { value: string; onChange: (months: string) => void }) {
  const total = Number(value) || 0;
  const years = Math.floor(total / 12);
  const months = total % 12;
  const update = (nextYears: number, nextMonths: number) => {
    const next = nextYears * 12 + nextMonths;
    onChange(next ? String(next) : "");
  };
  return <fieldset className="draft-input-field">
    <legend>Experience</legend>
    <label>Years <select aria-label="Experience years" value={years} onChange={event => update(Number(event.target.value), months)}>
      {Array.from({ length: 31 }, (_, year) => <option key={year} value={year}>{year} {year === 1 ? "year" : "years"}</option>)}
      {years > 30 && <option value={years} disabled>{years} years (previously saved)</option>}
    </select></label>
    <label>Months <select aria-label="Experience months" value={months} onChange={event => update(years, Number(event.target.value))}>
      <option value={0}>No additional months</option>
      {Array.from({ length: 11 }, (_, index) => index + 1).map(month => <option key={month} value={month}>{month} {month === 1 ? "month" : "months"}</option>)}
    </select></label>
    <small>Optional. Select at least one month.</small>
  </fieldset>;
}

export function formatExperience(value: string): string {
  const total = Number(value);
  if (!total) return "Not provided";
  const years = Math.floor(total / 12), months = total % 12;
  return [years && `${years} ${years === 1 ? "year" : "years"}`, months && `${months} ${months === 1 ? "month" : "months"}`].filter(Boolean).join(" ");
}
