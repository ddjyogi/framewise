"use client";
import { useEffect, useState } from "react";

/** A read-only value to copy. The Copy button appears once scripts run; without them the text can still be selected. */
export function CopyField({ value, label }: { value: string; label: string }) {
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => setReady(typeof navigator !== "undefined" && Boolean(navigator.clipboard)), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <span className="copyField">
      <input type="text" readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
      {ready && (
        <button type="button" className="secondaryButton" onClick={copy} aria-label={`Copy ${label.toLowerCase()}`}>
          {copied ? "Copied" : "Copy"}
        </button>
      )}
      <span className="srOnly" role="status">{copied ? "Copied" : ""}</span>
    </span>
  );
}
