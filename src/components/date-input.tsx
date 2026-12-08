"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import styles from "./date-input.module.css";
import { Icon } from "./icon";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange" | "value" | "min" | "max"> & { min?: string; max?: string; value: string; onChange: (value: string) => void };
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

export function DateInput({ value, onChange, min, max, disabled, readOnly, ...props }: Props) {
  const initial = value ? new Date(`${value}T12:00:00`) : new Date();
  const [year, setYear] = useState(initial.getFullYear());
  const [month, setMonth] = useState(initial.getMonth());
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", escape); };
  }, [open]);
  const nowYear = new Date().getFullYear();
  const minYear = min ? Number(min.slice(0, 4)) : Math.min(1900, year);
  const maxYear = max ? Number(max.slice(0, 4)) : Math.max(nowYear + 50, year);
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  function openPicker() {
    if (value) { const date = new Date(`${value}T12:00:00`); setYear(date.getFullYear()); setMonth(date.getMonth()); }
    setOpen(current => !current);
  }
  function changeMonth(amount: number) { const date = new Date(year, month + amount, 1); setYear(date.getFullYear()); setMonth(date.getMonth()); }
  return <span className={styles.root} ref={root}>
    <input {...props} type="date" value={value} min={min} max={max} disabled={disabled} readOnly={readOnly} onChange={event => onChange(event.target.value)} />
    <button ref={trigger} className={styles.trigger} type="button" aria-label="Choose date" aria-expanded={open} disabled={disabled || readOnly} onClick={openPicker}><Icon name="calendar" /></button>
    {open && <span className={styles.picker} role="group" aria-label="Choose a date">
      <span className={styles.controls}><button type="button" aria-label="Previous month" disabled={year === minYear && month === 0} onClick={() => changeMonth(-1)}>‹</button><select aria-label="Month" value={month} onChange={event => setMonth(Number(event.target.value))}>{Array.from({length: 12}, (_, index) => <option value={index} key={index}>{new Intl.DateTimeFormat("en", {month: "long"}).format(new Date(2020, index, 1))}</option>)}</select><select aria-label="Year" value={year} onChange={event => setYear(Number(event.target.value))}>{Array.from({length: maxYear - minYear + 1}, (_, index) => minYear + index).map(option => <option key={option} value={option}>{option}</option>)}</select><button type="button" aria-label="Next month" disabled={year === maxYear && month === 11} onClick={() => changeMonth(1)}>›</button></span>
      <span className={styles.grid}>{["M", "T", "W", "T", "F", "S", "S"].map((day, index) => <span className={styles.weekday} key={index}>{day}</span>)}{Array.from({length: firstDay}, (_, index) => <span key={`empty-${index}`} />)}{Array.from({length: days}, (_, index) => { const date = iso(year, month, index + 1); return <button type="button" key={date} disabled={!!(min && date < min || max && date > max)} aria-label={date} aria-pressed={date === value} onClick={() => { onChange(date); setOpen(false); trigger.current?.focus(); }}>{index + 1}</button>; })}</span>
    </span>}
  </span>;
}
