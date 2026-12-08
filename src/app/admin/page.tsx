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
  const [customers, setCustomers] = useState<any[]>([]);
  const [scanLogs, setScanLogs] = useState<any[]>([]);
  const [pointsLogs, setPointsLogs] = useState<any[]>([]);
  const [newsletterHistory, setNewsletterHistory] = useState<any[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [customerFilter, setCustomerFilter] = useState<"all" | "active" | "reward_ready" | "sleeping">("all");
  const [customerSort, setCustomerSort] = useState<{ key: "name" | "points" | "date" | "status"; dir: "asc" | "desc" }>({
    key: "date",
    dir: "desc",
  });
  const [timeRange, setTimeRange] = useState<"week" | "month">("week");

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
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        (c.customer_name || "").toLowerCase().includes(q) ||
        (c.id || "").toLowerCase().includes(q) ||
        (c.email || c.customer_email || "").toLowerCase().includes(q)
      );
    });
  }, [customers, searchQuery]);

  // Unified activity feed (preferuje scan_logs, doplňuje starší points_log)
  const effectiveLogs = useMemo(() => {
    if (scanLogs.length > 0) {
      return scanLogs.map((l) => ({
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
  }, [scanLogs, pointsLogs]);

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

  const toggleCustomerSort = (key: "name" | "points" | "date" | "status") => {
    setCustomerSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" ? "asc" : "desc" }
    );
  };

  const displayedCustomers = useMemo(() => {
    const sleepingIds = new Set(analytics.sleepingCustomers.map((s) => s.id));
    const list = filteredCustomers.filter((c) => {
      const t = tenants.find((x) => x.id === (c.tenant_id || "default-kebab"));
      const req = t?.stamps_required || 10;
      if (customerFilter === "active") return !c.is_banned && !sleepingIds.has(c.id);
      if (customerFilter === "reward_ready") return !c.is_banned && Number(c.points || 0) >= req;
      if (customerFilter === "sleeping") return sleepingIds.has(c.id);
      return true;
    });

    return list.toSorted((a, b) => {
      if (customerSort.key === "name") {
        const an = (a.customer_name || "").toLowerCase();
        const bn = (b.customer_name || "").toLowerCase();
        return customerSort.dir === "asc" ? an.localeCompare(bn, "cs") : bn.localeCompare(an, "cs");
      }
      if (customerSort.key === "points") {
        const ap = Number(a.points || 0);
        const bp = Number(b.points || 0);
        return customerSort.dir === "asc" ? ap - bp : bp - ap;
      }
      if (customerSort.key === "status") {
        const as = a.is_banned ? 1 : 0;
        const bs = b.is_banned ? 1 : 0;
        return customerSort.dir === "asc" ? as - bs : bs - as;
      }
      const ad = new Date(a.created_at || 0).getTime();
      const bd = new Date(b.created_at || 0).getTime();
      return customerSort.dir === "asc" ? ad - bd : bd - ad;
    });
  }, [filteredCustomers, analytics.sleepingCustomers, tenants, customerFilter, customerSort]);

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
        {/* Header */}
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
                Přehled podniku
              </h1>
              <p className="text-xs text-gray-500">Správa zákazníků, věrnostních odměn a přehled návštěv</p>
            </div>
          </div>
        </header>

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
              <Users className="w-5 h-5 text-blue-600" /> Zákazníci ({displayedCustomers.length})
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

          <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Filtrovat zákazníky">
            {(
              [
                { id: "all", label: "Všichni" },
                { id: "active", label: "Aktivní" },
                { id: "reward_ready", label: "S odměnou k vyzvednutí" },
                { id: "sleeping", label: "Spící (> 30 dní)" },
              ] as const
            ).map((tab) => {
              const active = customerFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCustomerFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                    active
                      ? "bg-gray-900 text-white shadow-sm"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="overflow-x-auto border rounded-2xl max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600 text-xs uppercase sticky top-0">
                <tr>
                  <th className="p-3">
                    <button
                      type="button"
                      onClick={() => toggleCustomerSort("name")}
                      className="inline-flex items-center gap-1 hover:text-gray-900 font-bold uppercase"
                    >
                      Jméno
                      {customerSort.key === "name" && (
                        <span>{customerSort.dir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="p-3">ID</th>
                  <th className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => toggleCustomerSort("points")}
                      className="inline-flex items-center gap-1 hover:text-gray-900 font-bold uppercase"
                    >
                      Body
                      {customerSort.key === "points" && (
                        <span>{customerSort.dir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => toggleCustomerSort("date")}
                      className="inline-flex items-center gap-1 hover:text-gray-900 font-bold uppercase"
                    >
                      Datum
                      {customerSort.key === "date" && (
                        <span>{customerSort.dir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => toggleCustomerSort("status")}
                      className="inline-flex items-center gap-1 hover:text-gray-900 font-bold uppercase"
                    >
                      Status
                      {customerSort.key === "status" && (
                        <span>{customerSort.dir === "asc" ? "↑" : "↓"}</span>
                      )}
                    </button>
                  </th>
                  <th className="p-3 text-center">Akce</th>
                </tr>
              </thead>
              <tbody>
                {displayedCustomers.map((c) => (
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
                    <td className="p-3 text-center font-bold">{c.points}</td>
                    <td className="p-3 text-center text-xs text-gray-500">
                      {new Date(c.created_at).toLocaleDateString("cs-CZ")}
                    </td>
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
                {displayedCustomers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-sm text-gray-400">
                      Žádní zákazníci neodpovídají zvolenému filtru.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Historie skenování */}
        <section className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
          <h2 className="text-lg font-bold flex items-center gap-2 mb-4">
            <ShieldCheck className="w-5 h-5 text-emerald-600" /> Historie skenování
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
