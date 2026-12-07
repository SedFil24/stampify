"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import Link from "next/link";

interface TenantOption {
  id: string;
  name: string;
  brand_color: string;
  stamps_required: number;
  reward_name: string;
}

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [tenants, setTenants] = useState<TenantOption[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState("default-kebab");
  const [gdprConsent, setGdprConsent] = useState(false);
  const [newsletterConsent, setNewsletterConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [honeypot, setHoneypot] = useState("");
  const [loadTime, setLoadTime] = useState(0);
  const router = useRouter();

  useEffect(() => {
    setLoadTime(Date.now());
    const params = new URLSearchParams(window.location.search);
    const tenantParam = params.get("tenant");
    if (tenantParam) {
      setSelectedTenantId(tenantParam);
    }

    async function fetchTenants() {
      const { data } = await supabase
        .from("tenants")
        .select("id, name, brand_color, stamps_required, reward_name")
        .order("created_at", { ascending: true });
      if (data && data.length > 0) {
        setTenants(data);
        if (!tenantParam && !data.some((t) => t.id === "default-kebab")) {
          setSelectedTenantId(data[0].id);
        }
      }
    }
    fetchTenants();
  }, []);

  const activeTenant = tenants.find((t) => t.id === selectedTenantId);
  const accentColor = activeTenant?.brand_color || "#ea580c";

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage("Zadejte prosím své jméno nebo přezdívku.");
      return;
    }
    if (!gdprConsent) {
      setErrorMessage("Pro vytvoření karty je nutný souhlas se zpracováním údajů (GDPR).");
      return;
    }

    setLoading(true);
    const newCardId = Math.floor(10000 + Math.random() * 90000).toString();

    if (honeypot !== "" || (loadTime > 0 && Date.now() - loadTime < 400)) {
      setTimeout(() => {
        localStorage.setItem("cardId", newCardId);
        router.push(`/${newCardId}`);
      }, 400);
      return;
    }

    try {
      const cleanEmail = email.trim() || null;
      const payload: Record<string, unknown> = {
        id: newCardId,
        customer_name: name.trim(),
        points: 0,
        tenant_id: selectedTenantId,
        gdpr_consent: true,
        gdpr_consent_at: new Date().toISOString(),
        newsletter_consent: Boolean(cleanEmail && newsletterConsent),
      };

      if (cleanEmail) {
        payload.email = cleanEmail;
        payload.customer_email = cleanEmail;
      }

      const { data, error } = await supabase.from("cards").insert(payload).select();

      if (error) {
        console.error("Supabase chyba:", error?.message, error?.details);
        setErrorMessage("Chyba při vytváření karty: " + (error?.message || "Neznámá chyba"));
        setLoading(false);
        return;
      }

      if (data && data.length > 0) {
        const newId = data[0].id;
        localStorage.setItem("cardId", newId);
        if (cleanEmail) {
          fetch("/api/welcome", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: cleanEmail }),
          }).catch(() => {});
        }
        router.push(`/${newId}`);
      } else {
        setErrorMessage("Karta se nevytvořila — zkuste to prosím znovu.");
        setLoading(false);
      }
    } catch (err) {
      setErrorMessage(
        "Nepodařilo se spojit s databází: " +
          (err instanceof Error ? err.message : "Chyba připojení")
      );
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 bg-gray-50">
      <div className="bg-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.06)] rounded-[2rem] p-8 md:p-10 border border-gray-100 flex flex-col items-center max-w-md mx-auto w-full mt-4">
        <h1 className="text-3xl font-bold mb-2 text-gray-900 tracking-tight text-center">
          Nová věrnostní karta
        </h1>
        {activeTenant && (
          <p className="text-sm text-gray-500 mb-6 text-center font-medium">
            {activeTenant.name} · {activeTenant.stamps_required} razítek → {activeTenant.reward_name}
          </p>
        )}

        <form onSubmit={handleRegister} className="w-full flex flex-col gap-5" noValidate>
          {/* Honeypot */}
          <input
            type="text"
            name="honeypot"
            tabIndex={-1}
            aria-hidden="true"
            autoComplete="off"
            className="hidden"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />

          {tenants.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="tenant-select" className="text-sm font-semibold text-gray-700">
                Vyberte podnik
              </label>
              <select
                id="tenant-select"
                name="tenantId"
                value={selectedTenantId}
                onChange={(e) => setSelectedTenantId(e.target.value)}
                className="w-full px-4 py-3.5 bg-gray-50 ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-600 rounded-xl text-base text-gray-800"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.stamps_required} razítek)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="customer-name" className="text-sm font-semibold text-gray-700">
              Jméno nebo přezdívka <span aria-hidden="true">*</span>
            </label>
            <input
              id="customer-name"
              name="name"
              type="text"
              required
              autoComplete="name"
              placeholder="Např. Jakub"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              className="w-full px-4 py-3.5 bg-gray-50 ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-600 rounded-xl transition text-base text-gray-800 placeholder-gray-400 min-h-[48px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="customer-email" className="text-sm font-semibold text-gray-700">
              E-mail (volitelné — pro zálohu bodů)
            </label>
            <input
              id="customer-email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="vas@email.cz"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3.5 bg-gray-50 ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-600 rounded-xl transition text-base text-gray-800 placeholder-gray-400 min-h-[48px]"
            />
          </div>

          <fieldset className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-3">
            <legend className="sr-only">Souhlasy se zpracováním údajů</legend>
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="gdpr"
                name="gdprConsent"
                required
                checked={gdprConsent}
                onChange={(e) => {
                  setGdprConsent(e.target.checked);
                  if (errorMessage) setErrorMessage(null);
                }}
                className="mt-0.5 w-5 h-5 accent-orange-600 rounded border-gray-300 cursor-pointer shrink-0"
              />
              <label htmlFor="gdpr" className="text-sm text-gray-700 font-medium cursor-pointer leading-snug">
                Souhlasím se{" "}
                <Link href="/gdpr" className="text-orange-600 underline hover:text-orange-700">
                  zpracováním osobních údajů (GDPR)
                </Link>{" "}
                pro účely věrnostního programu <span aria-hidden="true">*</span>
              </label>
            </div>

            {email.trim().length > 0 && (
              <div className="flex items-start gap-3 pt-2 border-t border-gray-200/70">
                <input
                  type="checkbox"
                  id="newsletter"
                  name="newsletterConsent"
                  checked={newsletterConsent}
                  onChange={(e) => setNewsletterConsent(e.target.checked)}
                  className="mt-0.5 w-5 h-5 accent-orange-600 rounded border-gray-300 cursor-pointer shrink-0"
                />
                <label htmlFor="newsletter" className="text-sm text-gray-600 cursor-pointer leading-snug">
                  Chci dostávat slevové akce a novinky e-mailem (lze kdykoliv odhlásit).
                </label>
              </div>
            )}
          </fieldset>

          {errorMessage && (
            <div role="alert" className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{ backgroundColor: accentColor }}
            className="w-full py-4 px-8 rounded-2xl text-lg font-bold text-white shadow-md transition-all active:scale-95 text-center disabled:opacity-60 min-h-[52px]"
          >
            {loading ? "Vytvářím kartu..." : "Vytvořit věrnostní kartu"}
          </button>
        </form>
      </div>
    </main>
  );
}
