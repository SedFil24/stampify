/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  Users,
  AlertTriangle,
  Trash2,
  Ban,
  Search,
  Mail,
  BarChart2,
  Building2,
  PlusCircle,
  Sparkles,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { DEFAULT_BUSINESS_CONFIG } from "@/config/businessConfig";
import { ShowcaseCtaBanner } from "@/components/ShowcaseCtaBanner";

interface Tenant {
  id: string;
  name: string;
  logo_url?: string | null;
  brand_color: string;
  stamps_required: number;
  reward_name: string;
  address?: string | null;
  phone?: string | null;
}

export default function AdminPage() {
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pinInput, setPinInput] = useState("");

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantFilter, setSelectedTenantFilter] = useState<string>("all");
  const [customers, setCustomers] = useState<any[]>([]);
  const [scanLogs, setScanLogs] = useState<any[]>([]);
  const [pointsLogs, setPointsLogs] = useState<any[]>([]);
  const [newsletterHistory, setNewsletterHistory] = useState<any[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [timeRange, setTimeRange] = useState<"week" | "month">("week");

  // Multi-Tenant Onboarding state
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [newTenant, setNewTenant] = useState({
    name: "",
    logo_url: "",
    brand_color: "#ea580c",
    stamps_required: 10,
    reward_name: "Produkt zdarma",
    address: "",
    phone: "",
    staff_pin: "1234",
  });
  const [creatingTenant, setCreatingTenant] = useState(false);
  const [onboardingResult, setOnboardingResult] = useState<string | null>(null);

  // Newsletter & Promo state
  const [newsletterSubject, setNewsletterSubject] = useState("");
  const [newsletterMessage, setNewsletterMessage] = useState("");
  const [newsletterTarget, setNewsletterTarget] = useState<"all" | "sleeping" | "almost_reward">("all");
  const [isSendingNewsletter, setIsSendingNewsletter] = useState(false);

  // Customer modal
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const historyDialogRef = useRef<HTMLDialogElement | null>(null);

  const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || process.env.NEXT_PUBLIC_STAFF_PIN || "9999";

  useEffect(() => {
    setMounted(true);
    if (!DEFAULT_BUSINESS_CONFIG.hasPinLogin || sessionStorage.getItem("admin-auth") === "true") {
      setIsAuthorized(true);
    }
  }, []);

  useEffect(() => {
    if (isAuthorized && mounted) {
      fetchData();
    }
  }, [isAuthorized, mounted]);

  async function fetchData() {
    const [tenantsRes, cardsRes, scanRes, pointsRes, newsRes] = await Promise.all([
      supabase.from("tenants").select("*").order("created_at", { ascending: true }),
      supabase.from("cards").select("*").order("created_at", { ascending: false }),
      supabase.from("scan_logs").select("*").order("created_at", { ascending: false }).limit(2000),
      supabase.from("points_log").select("*").order("earned_at", { ascending: false }).limit(2000),
      supabase.from("newsletter_history").select("*").order("sent_at", { ascending: false }),
    ]);

    if (tenantsRes.data) setTenants(tenantsRes.data);
    if (cardsRes.data) setCustomers(cardsRes.data);
    if (scanRes.data) setScanLogs(scanRes.data);
    if (pointsRes.data) setPointsLogs(pointsRes.data);
    if (newsRes.data) setNewsletterHistory(newsRes.data);
  }

  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      if (selectedTenantFilter !== "all" && (c.tenant_id || "default-kebab") !== selectedTenantFilter) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        (c.customer_name || "").toLowerCase().includes(q) ||
        (c.id || "").toLowerCase().includes(q) ||
        (c.email || c.customer_email || "").toLowerCase().includes(q)
      );
    });
  }, [customers, selectedTenantFilter, searchQuery]);

  // Unified activity feed (preferuje scan_logs, doplňuje starší points_log)
  const effectiveLogs = useMemo(() => {
    if (scanLogs.length > 0) {
      return scanLogs
        .filter((l) => selectedTenantFilter === "all" || l.podnik_id === selectedTenantFilter)
        .map((l) => ({
          id: l.id,
          card_id: l.zakaznik_id,
          tenant_id: l.podnik_id,
          type: l.action_type === "REDEEM" ? "REWARD" : "STAMP",
          created_at: l.created_at,
          location_ip: l.location_ip,
          offline_queued: l.offline_queued,
        }));
    }
    return pointsLogs.map((l) => ({
      id: l.id,
      card_id: l.card_id,
      tenant_id: "default-kebab",
      type: l.staff_id === "REWARD_CLAIMED" ? "REWARD" : "STAMP",
      created_at: l.earned_at || l.created_at,
      location_ip: null,
      offline_queued: false,
    }));
  }, [scanLogs, pointsLogs, selectedTenantFilter]);

  // Business Analytics & Retention metrics
  const analytics = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const weekAgo = now - 7 * dayMs;
    const monthAgo = now - 30 * dayMs;

    const totalStamps = effectiveLogs.filter((l) => l.type === "STAMP").length;
    const totalRewards = effectiveLogs.filter((l) => l.type === "REWARD").length;

    const weeklyActiveSet = new Set<string>();
    const monthlyActiveSet = new Set<string>();
    const visitsByCustomer = new Map<string, number[]>();

    for (const log of effectiveLogs) {
      const ts = new Date(log.created_at).getTime();
      if (ts >= weekAgo) weeklyActiveSet.add(log.card_id);
      if (ts >= monthAgo) monthlyActiveSet.add(log.card_id);
      if (log.type === "STAMP") {
        const arr = visitsByCustomer.get(log.card_id) || [];
        arr.push(ts);
        visitsByCustomer.set(log.card_id, arr);
      }
    }

    // 14denní Retention Rate: % zákazníků se >= 2 návštěvami do 14 dnů od první návštěvy
    let eligibleCohort = 0;
    let retainedWithin14d = 0;
    for (const [, timestamps] of visitsByCustomer.entries()) {
      const sorted = timestamps.toSorted((a, b) => a - b);
      if (sorted.length === 0) continue;
      eligibleCohort++;
      const firstVisit = sorted[0];
      const hasRepeatWithin14d = sorted.some(
        (ts, idx) => idx > 0 && ts - firstVisit <= 14 * dayMs
      );
      if (hasRepeatWithin14d) retainedWithin14d++;
    }
    const retentionRate14d =
      eligibleCohort > 0 ? Math.round((retainedWithin14d / eligibleCohort) * 100) : 0;

    // Spící zákazníci (> 30 dní bez návštěvy)
    const sleeping = filteredCustomers
      .map((c) => {
        const custVisits = visitsByCustomer.get(c.id) || [];
        const latestTs =
          custVisits.length > 0
            ? Math.max(...custVisits)
            : c.last_visit_at
            ? new Date(c.last_visit_at).getTime()
            : new Date(c.created_at).getTime();
        return { ...c, lastVisitTs: latestTs };
      })
      .filter((c) => c.lastVisitTs < monthAgo && !c.is_banned);

    return {
      totalStamps,
      totalRewards,
      weeklyActive: weeklyActiveSet.size,
      monthlyActive: monthlyActiveSet.size,
      retentionRate14d,
      sleepingCustomers: sleeping,
    };
  }, [effectiveLogs, filteredCustomers]);

  const chartData = useMemo(() => {
    const daysBack = timeRange === "week" ? 7 : 30;
    const buckets: Array<{ name: string; Razítka: number; Odměny: number }> = [];
    const now = new Date();

    for (let i = daysBack - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toLocaleDateString("cs-CZ");
      const label = d.toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric" });
      let stamps = 0;
      let rewards = 0;
      for (const l of effectiveLogs) {
        if (new Date(l.created_at).toLocaleDateString("cs-CZ") === key) {
          if (l.type === "REWARD") rewards++;
          else stamps++;
        }
      }
      buckets.push({ name: label, Razítka: stamps, Odměny: rewards });
    }
    return buckets;
  }, [effectiveLogs, timeRange]);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTenant.name.trim()) return;
    if (!/^\d{4}$/.test(newTenant.staff_pin)) {
      alert("PIN pokladny musí mít přesně 4 číslice.");
      return;
    }

    setCreatingTenant(true);
    setOnboardingResult(null);

    const slug =
      newTenant.name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") +
      "-" +
      Math.floor(100 + Math.random() * 900);

    const { error } = await supabase.rpc("register_tenant_with_staff", {
      p_id: slug,
      p_name: newTenant.name.trim(),
      p_logo_url: newTenant.logo_url.trim(),
      p_brand_color: newTenant.brand_color,
      p_stamps_required: Number(newTenant.stamps_required) || 10,
      p_reward_name: newTenant.reward_name.trim() || "Odměna zdarma",
      p_address: newTenant.address.trim(),
      p_phone: newTenant.phone.trim(),
      p_staff_pin: newTenant.staff_pin,
    });

    if (error) {
      alert("Chyba při zakládání podniku: " + error.message);
    } else {
      setOnboardingResult(
        `Podnik "${newTenant.name}" založen! Registrační odkaz pro zákazníky: /register?tenant=${slug} | PIN pokladny: ${newTenant.staff_pin}`
      );
      setNewTenant({
        name: "",
        logo_url: "",
        brand_color: "#ea580c",
        stamps_required: 10,
        reward_name: "Produkt zdarma",
        address: "",
        phone: "",
        staff_pin: "1234",
      });
      await fetchData();
      setSelectedTenantFilter(slug);
    }
    setCreatingTenant(false);
  };

  const handleGenerateSleepingPromo = () => {
    setNewsletterTarget("sleeping");
    setNewsletterSubject("Chybíte nám! Zastavte se na bonusové razítko 🎁");
    setNewsletterMessage(
      "Ahoj! Už je to více než měsíc od vaší poslední návštěvy. Stavte se tento týden a připíšeme vám speciální promo výhodu k vaší věrnostní kartičce!"
    );
    document.getElementById("newsletter-section")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSendNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterSubject.trim() || !newsletterMessage.trim()) {
      alert("Vyplňte předmět a text zprávy.");
      return;
    }

    let targetEmails: string[] | null = null;
    if (newsletterTarget === "sleeping") {
      targetEmails = analytics.sleepingCustomers
        .map((c) => c.email || c.customer_email)
        .filter(Boolean);
    } else if (newsletterTarget === "almost_reward") {
      targetEmails = filteredCustomers
        .filter((c) => {
          const t = tenants.find((x) => x.id === (c.tenant_id || "default-kebab"));
          const req = t?.stamps_required || 10;
          return c.points === req - 1 && (c.email || c.customer_email);
        })
        .map((c) => c.email || c.customer_email);
    }

    if (targetEmails && targetEmails.length === 0) {
      alert("V této cílové skupině nejsou žádní zákazníci s e-mailem.");
      return;
    }

    setIsSendingNewsletter(true);
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: newsletterSubject,
          message: newsletterMessage,
          targetEmails,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        alert(`Odesláno na ${data.sentCount} adres.`);
        await supabase.from("newsletter_history").insert([
          { subject: newsletterSubject, content: newsletterMessage, recipients: data.recipients },
        ]);
        await fetchData();
        setNewsletterSubject("");
        setNewsletterMessage("");
      } else {
        alert("Chyba: " + (data.error || "Odeslání selhalo"));
      }
    } finally {
      setIsSendingNewsletter(false);
    }
  };

  const handleToggleBan = async (id: string, currentBanned: boolean) => {
    if (!window.confirm(currentBanned ? "Odblokovat zákazníka?" : "Zablokovat zákazníka?")) return;
    const { error } = await supabase.from("cards").update({ is_banned: !currentBanned }).eq("id", id);
    if (!error) {
      setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, is_banned: !currentBanned } : c)));
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    if (!window.confirm(`Trvale smazat kartu #${id} (GDPR výmaz)?`)) return;
    const res = await fetch("/api/gdpr", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: id }),
    });
    if (res.ok) {
      setCustomers((prev) => prev.filter((c) => c.id !== id));
    }
  };

  if (!mounted) return null;

  if (!isAuthorized) {
    return (
      <>
        <main className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4 pb-36 sm:pb-24">
          <div className="bg-white p-8 rounded-3xl shadow-md border border-gray-100 max-w-sm w-full text-center">
            <h1 className="text-2xl font-extrabold mb-2 text-gray-900">Přihlášení pro majitele</h1>
            <p className="text-sm text-gray-500 mb-6">Zadejte správcovský PIN (výchozí: 9999)</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (pinInput === ADMIN_PIN) {
                  setIsAuthorized(true);
                  sessionStorage.setItem("admin-auth", "true");
                } else {
                  alert("Nesprávný PIN");
                  setPinInput("");
                }
              }}
              className="space-y-4"
            >
              <input
                type="password"
                inputMode="numeric"
                placeholder="PIN"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                className="w-full text-center border border-gray-200 rounded-xl p-3.5 text-xl font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="w-full py-3.5 bg-gray-900 hover:bg-black text-white font-bold rounded-xl transition"
              >
                Vstoupit do administrace
              </button>
            </form>
          </div>
        </main>
        <ShowcaseCtaBanner />
      </>
    );
  }

  return (
    <>
    <main className="min-h-screen bg-gray-50 text-gray-800 p-4 md:p-8 pb-36 sm:pb-28">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header & Tenant Switcher */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem("admin-auth");
                setIsAuthorized(false);
              }}
              aria-label="Odhlásit administraci"
              className="p-2.5 bg-white rounded-full shadow-sm border border-gray-200 hover:bg-gray-100 transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-gray-900">
                Admin Dashboard & Analytika
              </h1>
              <p className="text-xs text-gray-500">Multi-tenant správa provozoven, retenční metriky a auditní log</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filtrovat podle provozovny"
              value={selectedTenantFilter}
              onChange={(e) => setSelectedTenantFilter(e.target.value)}
              className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-semibold shadow-sm"
            >
              <option value="all">Všechny podniky ({tenants.length})</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.stamps_required} razítek)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowOnboarding((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-sm font-bold shadow-sm transition"
            >
              <PlusCircle className="w-4 h-4" />
              Nový podnik (2 min)
            </button>
          </div>
        </header>

        {/* Tenant Multi-Onboarding Form */}
        {showOnboarding && (
          <section className="bg-white p-6 rounded-3xl shadow-md border-2 border-orange-200 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-6 h-6 text-orange-600" />
                <h2 className="text-xl font-bold text-gray-900">
                  Onboarding nového podniku
                </h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "Kavárna", name: "Nordic Roasters Café", color: "#92400e", stamps: 8, reward: "Výběrová káva zdarma" },
                  { label: "Bistro", name: "Urban Street Bistro", color: "#ea580c", stamps: 10, reward: "Menu dle výběru zdarma" },
                  { label: "Barbershop", name: "Gentleman Barber Club", color: "#0f172a", stamps: 6, reward: "Střih + úprava vousů" },
                  { label: "Pekárna", name: "Řemeslná Pekárna", color: "#b45309", stamps: 8, reward: "Kváskový chléb zdarma" },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setNewTenant((prev) => ({
                        ...prev,
                        name: preset.name,
                        brand_color: preset.color,
                        stamps_required: preset.stamps,
                        reward_name: preset.reward,
                      }))
                    }
                    className="px-2.5 py-1 bg-orange-50 hover:bg-orange-100 text-orange-800 rounded-lg text-xs font-bold border border-orange-200 transition"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreateTenant} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="t-name" className="block text-xs font-bold text-gray-600 mb-1">
                  Název podniku *
                </label>
                <input
                  id="t-name"
                  required
                  type="text"
                  placeholder="Např. Nordic Roasters Café"
                  value={newTenant.name}
                  onChange={(e) => setNewTenant({ ...newTenant, name: e.target.value })}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div>
                <label htmlFor="t-reward" className="block text-xs font-bold text-gray-600 mb-1">
                  Název odměny *
                </label>
                <input
                  id="t-reward"
                  required
                  type="text"
                  placeholder="Např. Káva nebo produkt zdarma"
                  value={newTenant.reward_name}
                  onChange={(e) => setNewTenant({ ...newTenant, reward_name: e.target.value })}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div>
                <label htmlFor="t-stamps" className="block text-xs font-bold text-gray-600 mb-1">
                  Počet razítek do odměny
                </label>
                <input
                  id="t-stamps"
                  type="number"
                  min={1}
                  max={50}
                  value={newTenant.stamps_required}
                  onChange={(e) =>
                    setNewTenant({ ...newTenant, stamps_required: Number(e.target.value) })
                  }
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div className="flex gap-3">
                <div className="flex-1">
                  <label htmlFor="t-color" className="block text-xs font-bold text-gray-600 mb-1">
                    Barva značky
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="t-color"
                      type="color"
                      value={newTenant.brand_color}
                      onChange={(e) => setNewTenant({ ...newTenant, brand_color: e.target.value })}
                      className="h-10 w-14 rounded-lg border border-gray-200 cursor-pointer"
                    />
                    <span className="font-mono text-xs text-gray-600">{newTenant.brand_color}</span>
                  </div>
                </div>
                <div className="flex-1">
                  <label htmlFor="t-pin" className="block text-xs font-bold text-gray-600 mb-1">
                    4místný PIN kasy *
                  </label>
                  <input
                    id="t-pin"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    pattern="\d{4}"
                    required
                    value={newTenant.staff_pin}
                    onChange={(e) =>
                      setNewTenant({ ...newTenant, staff_pin: e.target.value.replace(/\D/g, "").slice(0, 4) })
                    }
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="t-logo" className="block text-xs font-bold text-gray-600 mb-1">
                  URL loga (volitelné)
                </label>
                <input
                  id="t-logo"
                  type="url"
                  placeholder="https://..."
                  value={newTenant.logo_url}
                  onChange={(e) => setNewTenant({ ...newTenant, logo_url: e.target.value })}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div>
                <label htmlFor="t-addr" className="block text-xs font-bold text-gray-600 mb-1">
                  Adresa provozovny
                </label>
                <input
                  id="t-addr"
                  type="text"
                  placeholder="Ulice 123, Praha"
                  value={newTenant.address}
                  onChange={(e) => setNewTenant({ ...newTenant, address: e.target.value })}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div className="md:col-span-2 flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOnboarding(false)}
                  className="px-5 py-2.5 bg-gray-100 rounded-xl text-sm font-bold text-gray-700"
                >
                  Zavřít
                </button>
                <button
                  type="submit"
                  disabled={creatingTenant}
                  className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-sm font-bold shadow"
                >
                  {creatingTenant ? "Zakládám..." : "Vytvořit podnik"}
                </button>
              </div>
            </form>

            {onboardingResult && (
              <div role="status" className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl text-sm font-semibold">
                {onboardingResult}
              </div>
            )}
          </section>
        )}

        {/* Business Analytics & Retention KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
            <p className="text-xs font-bold uppercase text-gray-400">Vydaná razítka</p>
            <p className="text-3xl font-black text-blue-600 mt-1">{analytics.totalStamps}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
            <p className="text-xs font-bold uppercase text-gray-400">Uplatněné odměny</p>
            <p className="text-3xl font-black text-emerald-600 mt-1">{analytics.totalRewards}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
            <p className="text-xs font-bold uppercase text-gray-400">Aktivní (7 dnů)</p>
            <p className="text-3xl font-black text-gray-900 mt-1">{analytics.weeklyActive}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
            <p className="text-xs font-bold uppercase text-gray-400">Aktivní (30 dnů)</p>
            <p className="text-3xl font-black text-gray-900 mt-1">{analytics.monthlyActive}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 col-span-2 lg:col-span-1">
            <p className="text-xs font-bold uppercase text-gray-400 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-purple-600" /> Retention (14 d)
            </p>
            <p className="text-3xl font-black text-purple-600 mt-1">{analytics.retentionRate14d}%</p>
          </div>
        </section>

        {/* Graf Razítka vs Odměny */}
        <section className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold flex items-center gap-2 text-gray-900">
              <BarChart2 className="w-5 h-5 text-blue-600" /> Vydaná razítka vs. uplatněné odměny
            </h2>
            <div className="flex bg-gray-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setTimeRange("week")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                  timeRange === "week" ? "bg-white shadow text-gray-900" : "text-gray-500"
                }`}
              >
                7 dnů
              </button>
              <button
                type="button"
                onClick={() => setTimeRange("month")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                  timeRange === "month" ? "bg-white shadow text-gray-900" : "text-gray-500"
                }`}
              >
                30 dnů
              </button>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="Razítka" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Odměny" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Spící zákazníci (> 30 dní) + Promo akce */}
        <section className="bg-white p-6 rounded-3xl shadow-sm border-t-4 border-amber-500">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                Spící zákazníci (&gt; 30 dní bez návštěvy): {analytics.sleepingCustomers.length}
              </h2>
              <p className="text-xs text-gray-500">
                Zákazníci, kteří se nevrátili déle než měsíc — můžete jim jedním klikem spustit reaktivační promo.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateSleepingPromo}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold shadow-sm transition shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              Vygenerovat promo akci
            </button>
          </div>

          {analytics.sleepingCustomers.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-60 overflow-y-auto">
              {analytics.sleepingCustomers.map((c) => (
                <div key={c.id} className="p-3.5 rounded-2xl border border-gray-100 bg-gray-50 flex justify-between items-center">
                  <div>
                    <p className="font-bold text-sm text-gray-800">{c.customer_name || `Karta #${c.id}`}</p>
                    <p className="text-xs text-gray-500">
                      Naposledy: {new Date(c.lastVisitTs).toLocaleDateString("cs-CZ")}
                    </p>
                  </div>
                  <span className="text-xs font-bold bg-white px-2.5 py-1 rounded-lg border text-gray-700">
                    {c.points} b.
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400 italic">Žádní spící zákazníci nad 30 dnů.</p>
          )}
        </section>

        {/* Seznam zákazníků */}
        <section className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-600" /> Zákazníci ({filteredCustomers.length})
            </h2>
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                placeholder="Hledat jméno, ID, e-mail..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm w-full sm:w-64"
              />
            </div>
          </div>

          <div className="overflow-x-auto border rounded-2xl max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600 text-xs uppercase sticky top-0">
                <tr>
                  <th className="p-3">Jméno</th>
                  <th className="p-3">ID</th>
                  <th className="p-3">Podnik</th>
                  <th className="p-3 text-center">Body</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-center">Akce</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => {
                      setSelectedCustomer(c);
                      historyDialogRef.current?.showModal();
                    }}
                    className="border-t hover:bg-blue-50/50 cursor-pointer"
                  >
                    <td className="p-3 font-semibold">{c.customer_name || "—"}</td>
                    <td className="p-3 font-mono text-xs text-gray-500">{c.id}</td>
                    <td className="p-3 text-xs text-gray-600">{c.tenant_id || "default-kebab"}</td>
                    <td className="p-3 text-center font-bold">{c.points}</td>
                    <td className="p-3 text-center">
                      {c.is_banned ? (
                        <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded text-xs font-bold">
                          Blokován
                        </span>
                      ) : (
                        <span className="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-xs font-bold">
                          Aktivní
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleBan(c.id, Boolean(c.is_banned))}
                          aria-label={c.is_banned ? "Odblokovat" : "Zablokovat"}
                          className="p-1.5 bg-gray-100 hover:bg-gray-200 rounded-lg"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomer(c.id)}
                          aria-label="Smazat zákazníka"
                          className="p-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Audit log (scan_logs) */}
        <section className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
          <h2 className="text-lg font-bold flex items-center gap-2 mb-4">
            <ShieldCheck className="w-5 h-5 text-emerald-600" /> Auditní záznamy skenování (`scan_logs`)
          </h2>
          <div className="overflow-x-auto border rounded-2xl max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-600 uppercase sticky top-0">
                <tr>
                  <th className="p-3">Čas</th>
                  <th className="p-3">Zákazník</th>
                  <th className="p-3">Podnik</th>
                  <th className="p-3">Akce</th>
                  <th className="p-3">IP / Lokace</th>
                  <th className="p-3">Offline</th>
                </tr>
              </thead>
              <tbody>
                {effectiveLogs.slice(0, 60).map((log) => (
                  <tr key={log.id} className="border-t">
                    <td className="p-3 text-gray-600">{new Date(log.created_at).toLocaleString("cs-CZ")}</td>
                    <td className="p-3 font-mono">{log.card_id}</td>
                    <td className="p-3">{log.tenant_id}</td>
                    <td className="p-3 font-bold">
                      {log.type === "REWARD" ? (
                        <span className="text-emerald-600">REDEEM</span>
                      ) : (
                        <span className="text-blue-600">STAMP</span>
                      )}
                    </td>
                    <td className="p-3 font-mono text-gray-500">{log.location_ip || "—"}</td>
                    <td className="p-3">{log.offline_queued ? "Ano (sync)" : "Ne"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Newsletter & Win-back Promo */}
        <section id="newsletter-section" className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Mail className="w-5 h-5 text-blue-600" /> Hromadný newsletter & promo akce
          </h2>
          <form onSubmit={handleSendNewsletter} className="space-y-3">
            <div>
              <label htmlFor="nl-target" className="block text-xs font-bold text-gray-600 mb-1">
                Cílová skupina
              </label>
              <select
                id="nl-target"
                value={newsletterTarget}
                onChange={(e) => setNewsletterTarget(e.target.value as any)}
                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm"
              >
                <option value="all">Všichni přihlášení zákazníci</option>
                <option value="sleeping">
                  Spící zákazníci (&gt; 30 dní — {analytics.sleepingCustomers.length})
                </option>
                <option value="almost_reward">Krok od odměny (chybí 1 razítko)</option>
              </select>
            </div>
            <div>
              <label htmlFor="nl-subject" className="block text-xs font-bold text-gray-600 mb-1">
                Předmět
              </label>
              <input
                id="nl-subject"
                type="text"
                value={newsletterSubject}
                onChange={(e) => setNewsletterSubject(e.target.value)}
                className="w-full p-3 border border-gray-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label htmlFor="nl-msg" className="block text-xs font-bold text-gray-600 mb-1">
                Zpráva
              </label>
              <textarea
                id="nl-msg"
                rows={4}
                value={newsletterMessage}
                onChange={(e) => setNewsletterMessage(e.target.value)}
                className="w-full p-3 border border-gray-200 rounded-xl text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={isSendingNewsletter}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm transition disabled:opacity-50"
            >
              {isSendingNewsletter ? "Odesílám..." : "Odeslat kampaň"}
            </button>
          </form>

          {newsletterHistory.length > 0 && (
            <div className="pt-4 border-t border-gray-100">
              <h3 className="text-sm font-bold text-gray-700 mb-2">Historie kampaní</h3>
              <ul className="space-y-1.5 text-xs text-gray-600">
                {newsletterHistory.slice(0, 5).map((item) => (
                  <li key={item.id} className="flex justify-between bg-gray-50 p-2.5 rounded-xl">
                    <span className="font-semibold">{item.subject}</span>
                    <span>{item.recipients?.length || 0} příjemců</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Nativní <dialog> pro detail zákazníka */}
      <dialog
        ref={historyDialogRef}
        aria-labelledby="cust-dialog-title"
        closedby="any"
        className="m-auto rounded-3xl p-6 max-w-md w-[92vw] bg-white shadow-2xl border border-gray-100"
      >
        {selectedCustomer && (
          <div>
            <h1 id="cust-dialog-title" className="text-xl font-bold text-gray-900">
              {selectedCustomer.customer_name || "Zákazník"}
            </h1>
            <p className="text-xs text-gray-500 mb-4 font-mono">
              ID #{selectedCustomer.id} · Podnik: {selectedCustomer.tenant_id || "default-kebab"}
            </p>
            <div className="space-y-2 text-sm text-gray-700 mb-5">
              <p>Aktuální body: <strong>{selectedCustomer.points}</strong></p>
              <p>E-mail: <strong>{selectedCustomer.email || selectedCustomer.customer_email || "—"}</strong></p>
              <p>GDPR souhlas: <strong>{selectedCustomer.gdpr_consent ? "Ano" : "Ne"}</strong></p>
            </div>
            <form method="dialog" className="text-right">
              <button type="submit" autoFocus className="px-5 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-bold">
                Zavřít
              </button>
            </form>
          </div>
        )}
      </dialog>
    </main>
    <ShowcaseCtaBanner />
    </>
  );
}
