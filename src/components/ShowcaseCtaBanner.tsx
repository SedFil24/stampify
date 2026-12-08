"use client";

import { Mail, Sparkles } from "lucide-react";

const CTA_MAILTO =
  "mailto:info@stampify.cz?subject=Z%C3%A1jem%20o%20Stampify%20na%20m%C3%ADru";

export function ShowcaseCtaBanner() {
  return (
    <aside
      aria-label="Nabídka řešení na míru"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/80 bg-slate-950/95 text-white backdrop-blur-md shadow-[0_-8px_30px_rgba(0,0,0,0.22)]"
    >
      <div className="max-w-5xl mx-auto px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 text-center sm:text-left">
          <span className="hidden sm:inline-flex w-8 h-8 rounded-xl bg-orange-500/20 text-orange-400 items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <p className="text-xs sm:text-sm font-medium text-slate-100 leading-snug">
            Líbí se vám, jak systém funguje? Připravíme vám stejné řešení na míru ve vašich barvách a funkcích.
          </p>
        </div>

        <a
          href={CTA_MAILTO}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold rounded-xl shadow-sm transition shrink-0 w-full sm:w-auto min-h-[38px]"
        >
          <Mail className="w-4 h-4 shrink-0" />
          Chci Stampify na míru
        </a>
      </div>
    </aside>
  );
}
