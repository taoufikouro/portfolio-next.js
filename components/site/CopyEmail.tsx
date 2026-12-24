"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

/** Copie l'adresse e-mail. Sans presse-papiers, l'adresse affichée à côté reste sélectionnable. */
export function CopyEmail({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 2600);
    return () => window.clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return (
    <>
      <button type="button" onClick={copy} className="site-button site-button-line cursor-pointer">
        {state === "copied" ? (
          <Check aria-hidden="true" className="size-4" strokeWidth={2} />
        ) : (
          <Copy aria-hidden="true" className="size-4" strokeWidth={1.75} />
        )}
        {state === "copied" ? "Adresse copiée" : "Copier l'adresse"}
      </button>
      <span role="status" className={state === "failed" ? "text-sm text-steel" : "sr-only"}>
        {state === "copied" ? "Adresse copiée" : state === "failed" ? "Copie impossible : sélectionnez l'adresse." : ""}
      </span>
    </>
  );
}
