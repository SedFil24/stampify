"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Smartphone,
  Zap,
  BarChart3,
  QrCode,
  Wallet,
  ArrowRight,
  Sparkles,
  Check,
} from "lucide-react";
import { DEFAULT_BUSINESS_CONFIG } from "@/config/businessConfig";

const SHOWCASE_BUSINESSES = [
  {
    id: "cafe",
    label: "Kavárna",
    name: "Nordic Roasters Café",
    color: "#92400e",
    accent: "#d97706",
    stamps: 8,
    filled: 5,
    reward: "Výběrová káva zdarma",
    holder: "Tereza N.",
  },
  {
    id: "bistro",
    label: "Bistro & Street Food",
    name: "Urban Street Bistro",
    color: "#ea580c",
    accent: "#f97316",
    stamps: 10,
    filled: 7,
    reward: "Menu dle výběru zdarma",
    holder: "Jakub K.",
  },
  {
    id: "barber",
    label: "Barbershop",
    name: "Gentleman Barber Club",
    color: "#0f172a",
    accent: "#334155",
    stamps: 6,
    filled: 4,
    reward: "Střih + úprava vousů zdarma",
    holder: "Martin D.",
  },
];

export default function Home() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const active = SHOWCASE_BUSINESSES[selectedIdx];

  return (
    <div className="min-h-screen bg-[#fdfbf7] text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-slate-200/70">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 font-black text-xl tracking-tight text-slate-900">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white flex items-center justify-center shadow-sm text-base">
              ✓
            </span>
            <span>
              Stampify<span className="text-orange-600">.</span>
            </span>
          </Link>

          <nav aria-label="Hlavní navigace" className="flex items-center gap-2 sm:gap-3 text-sm font-semibold">
            <Link
              href="/find"
              className="px-3 py-2 text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 transition"
            >
              Mám kartu
            </Link>
            <Link
              href="/staff"
              className="px-3 py-2 text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 transition"
            >
              Pokladna
            </Link>
            <Link
              href="/admin"
              className="px-3.5 py-2 bg-slate-900 hover:bg-black text-white rounded-xl transition shadow-sm"
            >
              Admin
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Showcase */}
        <section className="max-w-5xl mx-auto px-4 pt-10 pb-14 md:pt-16 md:pb-20 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-orange-100 text-orange-800 text-xs font-bold tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              Digitální věrnostní platforma pro moderní podniky
            </div>

            <h1 className="text-4xl md:text-5xl font-black tracking-tight text-slate-900 leading-[1.1]">
              Věrnostní kartičky přímo v{" "}
              <span className="text-orange-600">mobilu & peněžence</span>
            </h1>

            <p className="text-base md:text-lg text-slate-600 leading-relaxed">
              Nahraďte papírové kartičky chytrým systémem pro kavárny, bistra, barbershopy i pekárny.
              S dynamickým 30s QR kódem proti podvodům, podporou Google & Apple Wallet a offline pokladnou.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 px-6 py-4 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-2xl shadow-md transition active:scale-95 text-base"
              >
                Vyzkoušet založení karty
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/staff"
                className="inline-flex items-center justify-center gap-2 px-6 py-4 bg-white hover:bg-slate-50 text-slate-800 font-bold rounded-2xl border border-slate-200 shadow-sm transition text-base"
              >
                Otevřít 1-Tap Pokladnu
              </Link>
            </div>

            <p className="text-xs text-slate-400 font-medium">
              Demo přístupy: Pokladna PIN <code className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">1234</code> · Majitel / Admin PIN <code className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">9999</code>
            </p>
          </div>

          {/* Interactive Live Card Showcase */}
          <div className="bg-white rounded-[2rem] p-6 border border-slate-200/80 shadow-xl space-y-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Ukázka pro váš obor:
              </span>
              <div className="flex gap-1.5 flex-wrap">
                {SHOWCASE_BUSINESSES.map((biz, idx) => (
                  <button
                    key={biz.id}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      selectedIdx === idx
                        ? "bg-slate-900 text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {biz.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Simulated Branded Loyalty Card */}
            <div
              style={{
                background: `linear-gradient(135deg, ${active.color}, ${active.accent})`,
              }}
              className="rounded-3xl p-6 text-white shadow-lg transition-all duration-300 relative overflow-hidden"
            >
              <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10 pointer-events-none" />
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center font-black text-sm">
                    {active.name.slice(0, 1)}
                  </div>
                  <div>
                    <p className="font-extrabold text-base leading-tight">{active.name}</p>
                    <p className="text-[11px] text-white/75">Držitel: {active.holder}</p>
                  </div>
                </div>
                <span className="text-xs font-mono bg-black/20 px-2.5 py-1 rounded-full">
                  {active.filled} / {active.stamps}
                </span>
              </div>

              <div
                className={`grid gap-2 my-4 ${
                  active.stamps <= 6 ? "grid-cols-3" : active.stamps <= 8 ? "grid-cols-4" : "grid-cols-5"
                }`}
              >
                {Array.from({ length: active.stamps }, (_, i) => {
                  const isFilled = i < active.filled;
                  return (
                    <div
                      key={i}
                      className={`aspect-square rounded-xl flex items-center justify-center font-bold text-sm transition ${
                        isFilled
                          ? "bg-white text-slate-900 shadow"
                          : "bg-white/15 text-white/45 border border-white/20"
                      }`}
                    >
                      {isFilled ? <Check className="w-4 h-4 stroke-[3]" /> : i + 1}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-white/15">
                <span className="text-white/85">Odměna: <strong>{active.reward}</strong></span>
                <span className="inline-flex items-center gap-1 bg-white/20 px-2.5 py-1 rounded-lg font-semibold">
                  <QrCode className="w-3.5 h-3.5" /> {DEFAULT_BUSINESS_CONFIG.hasTotp ? "TOTP 30s" : "QR karta"}
                </span>
              </div>
            </div>

            {DEFAULT_BUSINESS_CONFIG.hasWallet && (
              <div className="grid grid-cols-2 gap-2.5 text-xs font-bold">
                <div className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-900 text-white">
                  <Wallet className="w-4 h-4" /> Apple Wallet (.pkpass)
                </div>
                <div className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-blue-600 text-white">
                  <Wallet className="w-4 h-4" /> Google Wallet (TOTP)
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Feature Grid */}
        <section className="max-w-5xl mx-auto px-4 pb-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h2 className="font-bold text-slate-900">Anti-Fraud TOTP QR</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Kód rotuje každých 30 s. Snímky obrazovky nefungují a Supabase trigger hlídá max. 2 razítka / 60 min.
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-2">
              <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
                <Zap className="w-5 h-5" />
              </div>
              <h2 className="font-bold text-slate-900">1-Tap Pokladna</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Okamžité pípnutí přes Web Audio API, zelený checkmark a automatická výzva pro vydání odměny.
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-2">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Smartphone className="w-5 h-5" />
              </div>
              <h2 className="font-bold text-slate-900">Offline PWA & Wallet</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                IndexedDB fronta s kryptografickým podpisem při výpadku sítě + podpora Google & Apple Wallet.
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-2">
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h2 className="font-bold text-slate-900">Analytika & GDPR</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                14denní retence, spící zákazníci (&gt; 30 dní), multi-tenant onboarding i GDPR export/výmaz jedním klikem.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/70 bg-white py-6 px-4 text-center text-xs text-slate-500">
        Stampify · Univerzální věrnostní systém pro podniky ·{" "}
        <Link href="/gdpr" className="underline hover:text-slate-800">
          Ochrana osobních údajů (GDPR)
        </Link>
      </footer>
    </div>
  );
}
