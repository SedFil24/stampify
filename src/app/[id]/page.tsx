"use client";

import { useState, useEffect, use, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import QRCode from "react-qr-code";
import confetti from "canvas-confetti";
import { MapPin, Clock, Phone, ShieldCheck, Download, Trash2, Wallet, RefreshCw, Maximize2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  generateDynamicQrToken,
  getRemainingSeconds,
  TOTP_STEP_SECONDS,
} from "@/lib/totp";
import {
  cacheCustomerCardOffline,
  getCachedCustomerCard,
} from "@/lib/offlineQueue";
import { playStampSuccessSound, playRewardReadySound } from "@/lib/sound";
import { DEFAULT_SHOWCASE_TENANT, normalizeShowcaseTenant } from "@/lib/tenantBranding";
import { resolveBusinessConfig } from "@/config/businessConfig";

interface TenantInfo {
  id: string;
  name: string;
  logo_url?: string | null;
  brand_color: string;
  stamps_required: number;
  reward_name: string;
  address?: string | null;
  phone?: string | null;
}

const DEFAULT_TENANT: TenantInfo = DEFAULT_SHOWCASE_TENANT;

interface CustomerCard {
  id: string;
  customer_name: string;
  tenant_id?: string;
  points: number;
  card_secret?: string;
  email?: string | null;
  customer_email?: string | null;
  newsletter_consent?: boolean;
  gdpr_consent?: boolean;
  is_banned?: boolean;
}

export default function CustomerCardPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const router = useRouter();

  const [customer, setCustomer] = useState<CustomerCard | null>(null);
  const [tenant, setTenant] = useState<TenantInfo>(DEFAULT_TENANT);
  const [dynamicToken, setDynamicToken] = useState<string>("");
  const [secondsLeft, setSecondsLeft] = useState<number>(TOTP_STEP_SECONDS);
  const [email, setEmail] = useState("");
  const [newsletterConsent, setNewsletterConsent] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [walletInfo, setWalletInfo] = useState<{ title: string; body: string; json?: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const prevPointsRef = useRef<number | null>(null);
  const qrDialogRef = useRef<HTMLDialogElement | null>(null);
  const walletDialogRef = useRef<HTMLDialogElement | null>(null);
  const eraseDialogRef = useRef<HTMLDialogElement | null>(null);

  const refreshTotp = useCallback(
    async (cardData: CustomerCard, tenantId: string) => {
      if (!cardData?.id) return;
      const secret = cardData.card_secret || cardData.id;
      const res = await generateDynamicQrToken(cardData.id, tenantId, secret);
      setDynamicToken(res.token);
      setSecondsLeft(getRemainingSeconds());
    },
    []
  );

  useEffect(() => {
    setIsClient(true);
    if (resolvedParams.id) {
      localStorage.setItem("cardId", resolvedParams.id);
    }

    const fetchCustomer = async () => {
      try {
        const { data, error } = await supabase
          .from("cards")
          .select("*")
          .eq("id", resolvedParams.id)
          .single();

        if (error || !data) {
          const cached = await getCachedCustomerCard(resolvedParams.id);
          if (cached) {
            setCustomer(cached);
            if (cached.tenant) setTenant(cached.tenant);
            prevPointsRef.current = cached.points;
            return;
          }
          setLoadError("Karta nebyla nalezena.");
          return;
        }

        let resolvedTenant = DEFAULT_TENANT;
        if (data.tenant_id) {
          const { data: tenantData } = await supabase
            .from("tenants")
            .select("*")
            .eq("id", data.tenant_id)
            .single();
          if (tenantData) {
            resolvedTenant = normalizeShowcaseTenant(tenantData);
          }
        }

        setTenant(resolvedTenant);
        setCustomer(data);
        prevPointsRef.current = data.points;

        await cacheCustomerCardOffline({
          ...data,
          tenant: resolvedTenant,
          cachedAt: Date.now(),
        });
      } catch {
        const cached = await getCachedCustomerCard(resolvedParams.id);
        if (cached) {
          setCustomer(cached);
          if (cached.tenant) setTenant(cached.tenant);
          prevPointsRef.current = cached.points;
        } else {
          setLoadError("Nepodařilo se načíst kartu.");
        }
      }
    };

    fetchCustomer();

    const channel = supabase
      .channel(`card-${resolvedParams.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "cards", filter: `id=eq.${resolvedParams.id}` },
        (payload) => {
          if (payload.new) {
            setCustomer(payload.new as CustomerCard);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [resolvedParams.id]);

  // 30sekundová rotace dynamického QR tokenu (TOTP)
  useEffect(() => {
    if (!customer) return;
    refreshTotp(customer, tenant.id);

    const interval = setInterval(() => {
      const rem = getRemainingSeconds();
      setSecondsLeft(rem);
      if (rem === TOTP_STEP_SECONDS || !dynamicToken) {
        refreshTotp(customer, tenant.id);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [customer, tenant.id, refreshTotp, dynamicToken]);

  // Oslava při připsání bodu
  useEffect(() => {
    const pts = customer?.points;
    if (pts !== undefined && prevPointsRef.current !== null && pts > prevPointsRef.current) {
      if (pts >= tenant.stamps_required) {
        playRewardReadySound();
      } else {
        playStampSuccessSound();
      }
      confetti({
        particleCount: 120,
        spread: 75,
        origin: { y: 0.6 },
        colors: [tenant.brand_color, "#ffffff", "#f59e0b", "#10b981"],
      });
    }
    if (pts !== undefined) {
      prevPointsRef.current = pts;
    }
  }, [customer?.points, tenant.brand_color, tenant.stamps_required]);

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      alert("Zadejte prosím platný e-mail.");
      return;
    }

    setSavingEmail(true);
    const clean = email.trim();
    const { error } = await supabase
      .from("cards")
      .update({ email: clean, customer_email: clean, newsletter_consent: newsletterConsent })
      .eq("id", resolvedParams.id);

    if (error) {
      alert("Chyba při ukládání e-mailu: " + error.message);
    } else {
      fetch("/api/welcome", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: clean }),
      }).catch(() => {});
      setCustomer({ ...customer, email: clean, customer_email: clean, newsletter_consent: newsletterConsent });
    }
    setSavingEmail(false);
  };

  const handleWalletPass = async (provider: "apple" | "google") => {
    try {
      const res = await fetch(`/api/wallet/${provider}/${resolvedParams.id}`);
      if (provider === "apple" && res.ok && res.headers.get("content-type")?.includes("pkpass")) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `stampify-${resolvedParams.id}.pkpass`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
      const data = await res.json();
      if (provider === "google" && data.saveUrl) {
        window.open(data.saveUrl, "_blank", "noopener,noreferrer");
        return;
      }
      setWalletInfo({
        title: provider === "apple" ? "Apple Wallet (.pkpass)" : "Google Wallet Pass",
        body: data.message || "Návrh Wallet passu připraven.",
        json: JSON.stringify(data.passJson || data.claims || data, null, 2),
      });
      walletDialogRef.current?.showModal();
    } catch {
      alert("Nepodařilo se spojit s Wallet API (zkontrolujte připojení).");
    }
  };

  const handleEraseAccount = async () => {
    setDeleting(true);
    try {
      const res = await fetch("/api/gdpr", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId: resolvedParams.id }),
      });
      if (res.ok) {
        localStorage.removeItem("cardId");
        localStorage.removeItem("loyalty_card_id");
        eraseDialogRef.current?.close();
        router.push("/");
      } else {
        const data = await res.json();
        alert(data.error || "Nepodařilo se smazat účet.");
      }
    } finally {
      setDeleting(false);
    }
  };

  if (!isClient) return null;

  if (loadError) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4 text-center">
        <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 max-w-sm w-full">
          <h1 className="text-2xl font-bold text-gray-800 mb-2">{loadError}</h1>
          <p className="text-gray-500 text-sm mb-6">Zkontrolujte číslo karty nebo si založte novou.</p>
          <Link href="/" className="inline-block w-full py-3 px-6 bg-orange-600 text-white rounded-xl font-semibold">
            Zpět na úvod
          </Link>
        </div>
      </main>
    );
  }

  if (!customer) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-lg font-medium text-gray-500">Načítám věrnostní kartu...</div>
      </main>
    );
  }

  const maxStamps = tenant.stamps_required || 10;
  const businessConfig = resolveBusinessConfig(tenant);
  const qrValue = businessConfig.hasTotp ? dynamicToken || customer.id : customer.id;
  const currentPoints = customer.points || 0;
  const pointsRemaining = Math.max(0, maxStamps - currentPoints);
  const progressPercent = Math.round((secondsLeft / TOTP_STEP_SECONDS) * 100);
  const hasEmail = Boolean(customer.email || customer.customer_email);

  return (
    <main className="min-h-screen flex flex-col items-center bg-gray-50 p-4 pb-16 font-sans">
      {/* Plastová věrnostní karta */}
      <div
        style={{
          background: `linear-gradient(135deg, ${tenant.brand_color}, #0f172a)`,
        }}
        className="relative shadow-[0_24px_54px_-12px_rgba(0,0,0,0.32)] rounded-3xl p-7 flex flex-col items-center max-w-sm mx-auto w-full mt-4 text-center overflow-hidden text-white border border-white/15"
      >
        <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-white/10 pointer-events-none" />
        <div className="flex items-center justify-between w-full mb-4 z-10">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center font-black text-xs">
              {tenant.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="text-xs font-bold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-full">
              {tenant.name}
            </span>
          </div>
          <span className="text-xs font-mono opacity-80">#{customer.id}</span>
        </div>

        <h1 className="text-2xl font-extrabold mb-1 tracking-tight z-10">
          Ahoj, {customer.customer_name || "Zákazníku"}!
        </h1>

        {pointsRemaining === 0 ? (
          <div className="my-2 px-4 py-2 rounded-2xl bg-emerald-400/25 border border-emerald-200/50 text-emerald-50 font-bold text-sm z-10">
            🎁 Odměna k dispozici: {tenant.reward_name}!
          </div>
        ) : (
          <p className="text-sm text-white/85 mb-3 z-10">
            Ještě <strong>{pointsRemaining}</strong> razítek do odměny: <strong>{tenant.reward_name}</strong>
          </p>
        )}

        {/* Mřížka razítek */}
        <div
          className={`grid gap-2.5 w-full my-4 z-10 ${
            maxStamps <= 6 ? "grid-cols-3" : "grid-cols-5"
          }`}
          aria-label={`Stav razítek: ${currentPoints} z ${maxStamps}`}
        >
          {Array.from({ length: maxStamps }, (_, idx) => {
            const filled = idx < currentPoints;
            return (
              <div
                key={idx}
                className={`aspect-square rounded-2xl flex items-center justify-center font-black text-lg transition-all ${
                  filled
                    ? "bg-white text-orange-600 shadow-md scale-100"
                    : "bg-white/15 text-white/40 border border-white/25"
                }`}
              >
                {filled ? "✓" : idx + 1}
              </div>
            );
          })}
        </div>

        <div className="text-xs font-semibold tracking-wider uppercase text-white/80 z-10">
          Stav: {currentPoints} / {maxStamps} razítek
        </div>
      </div>

      {/* QR token (dynamický 30s TOTP nebo statický dle feature flagu) */}
      <section className="w-full max-w-sm mx-auto mt-5 bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col items-center text-center">
        <div className="flex items-center justify-between w-full mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />{" "}
            {businessConfig.hasTotp ? "Dynamický QR (TOTP)" : "QR kód karty"}
          </span>
          {businessConfig.hasTotp && (
            <span className="text-xs font-mono font-bold text-gray-500">
              Obnova za {secondsLeft}s
            </span>
          )}
        </div>

        {/* Odpočet 30s lišta */}
        {businessConfig.hasTotp && (
          <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mb-4">
            <div
              className="h-full transition-all duration-1000 ease-linear rounded-full"
              style={{ width: `${progressPercent}%`, backgroundColor: businessConfig.branding.accentColor }}
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => qrDialogRef.current?.showModal()}
          aria-label="Zvětšit QR kód na celou obrazovku"
          className="p-4 bg-white rounded-2xl border-2 border-gray-100 shadow-inner hover:border-orange-300 transition relative group"
        >
          <QRCode value={qrValue} size={184} />
          <span className="mt-2 inline-flex items-center gap-1 text-xs text-gray-400 group-hover:text-orange-600 font-medium">
            <Maximize2 className="w-3.5 h-3.5" /> Klepnutím zvětšit
          </span>
        </button>

        <p className="text-xs text-gray-400 mt-3 leading-relaxed">
          {businessConfig.hasTotp
            ? "Kód se z bezpečnostních důvodů mění každých 30 sekund. Snímky obrazovky na pokladně nefungují."
            : "Ukažte tento QR kód obsluze na pokladně pro načtení razítka."}
        </p>

        {/* Wallet tlačítka (vykreslí se pouze pokud hasWallet === true) */}
        {businessConfig.hasWallet && (
          <div className="grid grid-cols-2 gap-2.5 w-full mt-5">
            <button
              type="button"
              onClick={() => handleWalletPass("apple")}
              className="flex items-center justify-center gap-2 py-3 px-3 bg-gray-900 hover:bg-black text-white rounded-xl text-xs font-bold transition min-h-[44px]"
            >
              <Wallet className="w-4 h-4 shrink-0" />
              Apple Wallet
            </button>
            <button
              type="button"
              onClick={() => handleWalletPass("google")}
              className="flex items-center justify-center gap-2 py-3 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition min-h-[44px]"
            >
              <Wallet className="w-4 h-4 shrink-0" />
              Google Wallet
            </button>
          </div>
        )}
      </section>

      {/* Zabezpečení karty e-mailem */}
      {!hasEmail && (
        <section className="w-full max-w-sm mx-auto mt-5 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
          <h2 className="font-bold text-base mb-1 text-gray-800">Chraňte své body</h2>
          <p className="mb-4 text-sm text-gray-500">
            Přidejte e-mail, abyste kartu obnovili i při změně telefonu.
          </p>
          <form onSubmit={handleSaveEmail} className="space-y-3">
            <label htmlFor="backup-email" className="sr-only">
              Váš e-mail
            </label>
            <input
              id="backup-email"
              type="email"
              required
              autoComplete="email"
              placeholder="Váš e-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-600 rounded-xl text-base text-gray-800 min-h-[48px]"
            />
            <div className="flex items-start gap-2.5">
              <input
                type="checkbox"
                id="card-newsletter"
                checked={newsletterConsent}
                onChange={(e) => setNewsletterConsent(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-orange-600 rounded"
              />
              <label htmlFor="card-newsletter" className="text-xs text-gray-600 cursor-pointer">
                Chci dostávat akční nabídky a novinky e-mailem.
              </label>
            </div>
            <button
              type="submit"
              disabled={savingEmail}
              style={{ backgroundColor: tenant.brand_color }}
              className="w-full py-3.5 rounded-xl text-white font-bold text-sm shadow transition disabled:opacity-60 min-h-[48px]"
            >
              {savingEmail ? "Ukládám..." : "Zabezpečit kartu e-mailem"}
            </button>
          </form>
        </section>
      )}

      {/* GDPR Samo-obsluha */}
      <section className="w-full max-w-sm mx-auto mt-5 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">
          Soukromí & GDPR
        </h2>
        <div className="flex flex-col gap-2">
          <a
            href={`/api/gdpr?cardId=${encodeURIComponent(customer.id)}`}
            className="flex items-center justify-center gap-2 py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-semibold transition min-h-[42px]"
          >
            <Download className="w-4 h-4" />
            Stáhnout moje osobní data (JSON)
          </a>
          <button
            type="button"
            onClick={() => eraseDialogRef.current?.showModal()}
            className="flex items-center justify-center gap-2 py-2.5 px-4 bg-red-50 hover:bg-red-100 text-red-700 rounded-xl text-xs font-semibold transition min-h-[42px]"
          >
            <Trash2 className="w-4 h-4" />
            Smazat kartu a všechna data (Právo být zapomenut)
          </button>
        </div>
      </section>

      {/* Patička podniku */}
      <footer className="w-full max-w-sm mx-auto mt-6 text-center flex flex-col items-center gap-2">
        <h3 className="text-zinc-500 font-semibold text-xs uppercase tracking-widest">Kde nás najdete</h3>
        {tenant.address && (
          <div className="flex items-center justify-center gap-2 text-zinc-600 bg-white text-xs px-4 py-3 rounded-xl border border-gray-100 shadow-sm w-full">
            <MapPin className="w-4 h-4 shrink-0" />
            <span>{tenant.address}</span>
          </div>
        )}
        <div className="flex items-center justify-center gap-2 text-zinc-600 bg-white text-xs px-4 py-3 rounded-xl border border-gray-100 shadow-sm w-full">
          <Clock className="w-4 h-4 shrink-0" />
          <span>Po - Ne: 10:00 - 22:00</span>
        </div>
        {tenant.phone && (
          <a
            href={`tel:${tenant.phone.replace(/\s+/g, "")}`}
            className="flex items-center justify-center gap-2 text-zinc-600 bg-white hover:text-orange-600 text-xs px-4 py-3 rounded-xl border border-gray-100 shadow-sm w-full"
          >
            <Phone className="w-4 h-4 shrink-0" />
            <span>{tenant.phone}</span>
          </a>
        )}
      </footer>

      {/* Nativní <dialog> pro zvětšený QR kód */}
      <dialog
        ref={qrDialogRef}
        aria-labelledby="qr-dialog-title"
        closedby="any"
        className="m-auto rounded-3xl p-6 max-w-sm w-[92vw] bg-white shadow-2xl border border-gray-100"
      >
        <div className="flex flex-col items-center text-center">
          <h1 id="qr-dialog-title" className="text-lg font-bold text-gray-900 mb-1">
            Ukažte kód obsluze
          </h1>
          <p className="text-xs text-gray-500 mb-4 flex items-center gap-1">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Nový kód za {secondsLeft} s
          </p>
          <div className="p-4 bg-white rounded-2xl border border-gray-200">
            <QRCode value={dynamicToken || customer.id} size={240} />
          </div>
          <p className="mt-4 text-sm font-mono font-bold text-gray-700 bg-gray-100 px-4 py-1.5 rounded-lg">
            ID #{customer.id}
          </p>
          <form method="dialog" className="w-full mt-5">
            <button
              type="submit"
              autoFocus
              className="w-full py-3 bg-gray-900 text-white font-bold rounded-xl text-sm"
            >
              Zavřít
            </button>
          </form>
        </div>
      </dialog>

      {/* Nativní <dialog> pro náhled Wallet Passu */}
      <dialog
        ref={walletDialogRef}
        aria-labelledby="wallet-dialog-title"
        closedby="any"
        className="m-auto rounded-3xl p-6 max-w-lg w-[92vw] bg-white shadow-2xl border border-gray-100"
      >
        <h1 id="wallet-dialog-title" className="text-lg font-bold text-gray-900 mb-2">
          {walletInfo?.title}
        </h1>
        <p className="text-sm text-gray-600 mb-3">{walletInfo?.body}</p>
        {walletInfo?.json && (
          <pre className="text-xs bg-gray-900 text-emerald-300 p-3 rounded-xl overflow-auto max-h-60 mb-4 font-mono">
            {walletInfo.json}
          </pre>
        )}
        <form method="dialog" className="text-right">
          <button type="submit" autoFocus className="px-5 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-bold">
            Rozumím
          </button>
        </form>
      </dialog>

      {/* Nativní <dialog> pro potvrzení GDPR smazání */}
      <dialog
        ref={eraseDialogRef}
        aria-labelledby="erase-dialog-title"
        className="m-auto rounded-3xl p-6 max-w-sm w-[92vw] bg-white shadow-2xl border border-gray-100"
      >
        <h1 id="erase-dialog-title" className="text-lg font-bold text-red-700 mb-2">
          Trvale smazat věrnostní kartu?
        </h1>
        <p className="text-sm text-gray-600 mb-5">
          Tato akce nenávratně odstraní vaši kartu #{customer.id}, nasbíraná razítka ({currentPoints}) i veškerou historii skenů.
        </p>
        <div className="flex gap-2 justify-end">
          <form method="dialog">
            <button
              type="submit"
              autoFocus
              className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-sm font-semibold"
            >
              Zrušit
            </button>
          </form>
          <button
            type="button"
            onClick={handleEraseAccount}
            disabled={deleting}
            className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-bold disabled:opacity-60"
          >
            {deleting ? "Mažu..." : "Ano, trvale smazat"}
          </button>
        </div>
      </dialog>
    </main>
  );
}
