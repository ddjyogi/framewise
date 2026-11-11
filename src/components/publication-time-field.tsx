"use client";

import { useState } from "react";

export function PublicationTimeField({ initial = "" }: { initial?: string }) {
  const [iso, setIso] = useState(initial);
  const [localDate, setLocalDate] = useState(initial ? initial.replace(/:\d{2}Z$/, "") : "");
  return <>
    <label htmlFor="publish-at">Publish at (optional UTC, ISO 8601)</label>
    <input name="publishAt" id="publish-at" value={iso} onChange={(e) => setIso(e.target.value)} placeholder="2027-01-10T14:00:00Z" />
    <label htmlFor="schedule-picker">Choose UTC date and time</label>
    <input type="datetime-local" id="schedule-picker" value={localDate} onChange={(e) => {
      setLocalDate(e.target.value);
      setIso(e.target.value ? `${e.target.value}:00Z` : "");
    }} />
    <p className="muted">The date/time picker is interpreted as UTC, not your computer&apos;s local timezone. Leave both blank to publish immediately.</p>
  </>;
}
