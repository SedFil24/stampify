/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { Scanner } from "@yudiel/react-qr-scanner";
import {
  CheckCircle2,
  Gift,
  LogOut,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  Camera,
  Users,
  BarChart2,
  ScanLine,
} from "lucide-react";
import { parseDynamicQrToken } from "@/lib/totp";
import {
  enqueueOfflineScan,
  getPendingOfflineScans,
  removePendingOfflineScan,
  OfflineScanRecord,
} from "@/lib/offlineQueue";
import {
  playErrorBuzzSound,
  playOfflineQueuedSound,
  playRewardReadySound,
  playStampSuccessSound,
} from "@/lib/sound";
import { DEFAULT_BUSINESS_CONFIG } from "@/config/businessConfig";
import { ShowcaseCtaBanner } from "@/components/ShowcaseCtaBanner";

interface StaffSessionInfo {
  staffId: string;
  staffName: string;
  staffRole: string;
  tenantId: string;
  tenantName: string;
  brandColor: string;
  stampsRequired: number;
  rewardName: string;
}

interface TenantOption {
  id: string;
  name: string;
}

interface ScanOutcome {
  type: "success" | "offline" | "error";
  title: string;
  subtitle: string;
  cardId?: string;
  customerName?: string;
  points?: number;
  stampsRequired?: number;
  rewardAvailable?: boolean;
  rewardName?: string;
}

export default function StaffPage() {
  const [mounted, setMounted] = useState(false);
  const [tenants, setTenants] = useState<TenantOption[]>([
    { id: "default-kebab", name: "Stampify Demo" },
  ]);
  const [selectedTenantId, setSelectedTenantId] = useState("default-kebab");
  const [pinInput, setPinInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [staff, setStaff] = useState<StaffSessionInfo | null>(null);
  const [offlineKey, setOfflineKey] = useState<string>("");

  const [activeTab, setActiveTab] = useState<"scanner" | "customers" | "stats">("scanner");
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [manualToken, setManualToken] = useState("");
  const [scanOutcome, setScanOutcome] = useState<ScanOutcome | null>(null);
  const [rewardPrompt, setRewardPrompt] = useState<{
    cardId: string;
    customerName: string;
    points: number;
    stampsRequired: number;
    rewardName: string;
  } | null>(null);

  const [isOnline, setIsOnline] = useState(true);
  const [pendingQueue, setPendingQueue] = useState<OfflineScanRecord[]>([]);
  const [syncing, setSyncing] = useState(false);

  const [allCustomers, setAllCustomers] = useState<any[]>([]);
  const [recentScans, setRecentScans] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [customerSort, setCustomerSort] = useState<{ key: "name" | "points"; dir: "asc" | "desc" }>({
    key: "points",
    dir: "desc",
  });

  const toggleStaffSort = (key: "name" | "points") => {
    setCustomerSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" }
    );
  };

  const lastScanRef = useRef<{ value: string; time: number }>({ value: "", time: 0 });
  const processingRef = useRef(false);

  const refreshQueueState = useCallback(async () => {
    const items = await getPendingOfflineScans();
    setPendingQueue(items);
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    if (!navigator.onLine || syncing) return;
    const items = await getPendingOfflineScans();
    if (items.length === 0) return;

    setSyncing(true);
    for (const item of items) {
      try {
        const res = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            qrToken: item.qrToken,
            cardId: item.cardId,
            actionType: item.actionType,
            offlineQueued: true,
            scannedAt: item.scannedAt,
            offlineSignature: item.offlineSignature,
          }),
        });
        if (res.ok || res.status === 409 || res.status === 429 || res.status === 403 || res.status === 400) {
          // Odebereme ze fronty i při definitivním odmítnutí (např. replay/rate-limit), aby neblokoval frontu
          await removePendingOfflineScan(item.id);
        }
      } catch {
        // Stále bez sítě — necháme ve frontě
        break;
      }
    }
    await refreshQueueState();
    setSyncing(false);
  }, [refreshQueueState, syncing]);

  useEffect(() => {
    setMounted(true);
    setIsOnline(navigator.onLine);
    refreshQueueState();

    // Načtení seznamu provozoven
    supabase
      .from("tenants")
      .select("id, name")
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        if (data && data.length > 0) setTenants(data);
      });

    // Obnova existující session z HttpOnly cookie
    fetch("/api/staff/auth")
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setStaff(data.staff);
          setOfflineKey(data.offlineSigningKey || "");
          localStorage.setItem("stampify_staff_cache", JSON.stringify(data));
        }
      })
      .catch(() => {
        // Offline obnova z lokální mezipaměti
        const cached = localStorage.getItem("stampify_staff_cache");
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            if (parsed.staff) {
              setStaff(parsed.staff);
              setOfflineKey(parsed.offlineSigningKey || "");
            }
          } catch {}
        }
      });

    const onOnline = () => {
      setIsOnline(true);
      syncOfflineQueue();
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "FLUSH_OFFLINE_QUEUE") {
        syncOfflineQueue();
      }
    };
    navigator.serviceWorker?.addEventListener("message", onSwMessage);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
    };
  }, [refreshQueueState, syncOfflineQueue]);

  useEffect(() => {
    if (!staff) return;
    if (activeTab === "customers") {
      supabase
        .from("cards")
        .select("*")
        .eq("tenant_id", staff.tenantId)
        .order("created_at", { ascending: false })
        .then(({ data }) => {
          if (data) setAllCustomers(data);
        });
    } else if (activeTab === "stats") {
      supabase
        .from("scan_logs")
        .select("*")
        .eq("podnik_id", staff.tenantId)
        .order("created_at", { ascending: false })
        .limit(100)
        .then(({ data }) => {
          if (data) setRecentScans(data);
        });
    }
  }, [staff, activeTab]);

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch("/api/staff/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: selectedTenantId, pin: pinInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        playErrorBuzzSound();
        setAuthError(data.error || "Neplatný PIN.");
        setPinInput("");
      } else {
        playStampSuccessSound();
        setStaff(data.staff);
        setOfflineKey(data.offlineSigningKey || "");
        localStorage.setItem("stampify_staff_cache", JSON.stringify(data));
        setPinInput("");
      }
    } catch {
      setAuthError("Chyba připojení k autentizačnímu serveru.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/staff/auth", { method: "DELETE" }).catch(() => {});
    localStorage.removeItem("stampify_staff_cache");
    setStaff(null);
    setOfflineKey("");
    setRewardPrompt(null);
    setScanOutcome(null);
  };

  const queueOffline = async (qrToken: string, cardId: string, actionType: "STAMP" | "REDEEM" | "OVER_STAMP") => {
    if (!staff) return;
    await enqueueOfflineScan(
      {
        qrToken,
        cardId,
        tenantId: staff.tenantId,
        staffId: staff.staffId,
        staffName: staff.staffName,
        actionType,
        scannedAt: new Date().toISOString(),
      },
      offlineKey || `${staff.staffId}:${staff.tenantId}`
    );
    await refreshQueueState();

    // Požadavek na Background Sync v Service Workeru (pokud je podporován)
    if ("serviceWorker" in navigator && "SyncManager" in window) {
      navigator.serviceWorker.ready
        .then((reg: any) => reg.sync?.register("sync-offline-stamps"))
        .catch(() => {});
    }

    playOfflineQueuedSound();
    setScanOutcome({
      type: "offline",
      title: "Uloženo do offline fronty",
      subtitle: `Karta #${cardId} — razítko podepsáno a synchronizuje se ihned po obnovení internetu.`,
      cardId,
    });
  };

  const processScannedToken = async (rawToken: string) => {
    if (!staff || processingRef.current) return;
    const trimmed = rawToken.trim();
    if (!trimmed) return;

    const now = Date.now();
    if (lastScanRef.current.value === trimmed && now - lastScanRef.current.time < 2500) {
      return;
    }
    lastScanRef.current = { value: trimmed, time: now };
    processingRef.current = true;

    const parsed = parseDynamicQrToken(trimmed);

    // Offline větev
    if (!navigator.onLine) {
      if (!parsed) {
        playErrorBuzzSound();
        setScanOutcome({
          type: "error",
          title: "Neplatný QR kód (Offline)",
          subtitle: "V offline režimu lze přijímat pouze platný dynamický QR kód zákazníka.",
        });
        processingRef.current = false;
        return;
      }
      if (parsed.tenantId !== staff.tenantId) {
        playErrorBuzzSound();
        setScanOutcome({
          type: "error",
          title: "Cizí podnik",
          subtitle: "Tento QR kód patří k jiné provozovně.",
        });
        processingRef.current = false;
        return;
      }
      await queueOffline(trimmed, parsed.cardId, "STAMP");
      processingRef.current = false;
      return;
    }

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrToken: trimmed, actionType: "STAMP" }),
      });

      const data = await res.json();
      if (!res.ok) {
        playErrorBuzzSound();
        setScanOutcome({
          type: "error",
          title:
            data.code === "RATE_LIMIT_EXCEEDED"
              ? "Překročen limit razítek"
              : data.code === "TOKEN_EXPIRED"
              ? "Platnost QR kódu vypršela"
              : data.code === "REPLAY_DETECTED"
              ? "Kód již použit"
              : "Sken odmítnut",
          subtitle: data.error || "Neplatný token nebo chyba ověření.",
        });
      } else {
        const rewardReady = Boolean(data.reward_available);
        if (rewardReady) {
          playRewardReadySound();
          setRewardPrompt({
            cardId: data.card_id,
            customerName: data.customer_name || `Karta #${data.card_id}`,
            points: data.new_points,
            stampsRequired: data.stamps_required,
            rewardName: data.reward_name,
          });
        } else {
          playStampSuccessSound();
        }

        setScanOutcome({
          type: "success",
          title: "+1 RAZÍTKO PŘIPSÁNO!",
          subtitle: `${data.customer_name || "Zákazník"} • ${data.new_points} / ${data.stamps_required} razítek`,
          cardId: data.card_id,
          customerName: data.customer_name,
          points: data.new_points,
          stampsRequired: data.stamps_required,
          rewardAvailable: rewardReady,
          rewardName: data.reward_name,
        });
      }
    } catch {
      // Síťový výpadek během požadavku -> fallback do IndexedDB fronty
      if (parsed && parsed.tenantId === staff.tenantId) {
        await queueOffline(trimmed, parsed.cardId, "STAMP");
      } else {
        playErrorBuzzSound();
        setScanOutcome({
          type: "error",
          title: "Výpadek spojení",
          subtitle: "Nepodařilo se uložit sken — zkontrolujte QR kód.",
        });
      }
    } finally {
      processingRef.current = false;
    }
  };

  const handleRedeemReward = async () => {
    if (!rewardPrompt) return;
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cardId: rewardPrompt.cardId,
          actionType: "REDEEM",
        }),
      });
      const data = await res.json();
      if (res.ok) {
        playRewardReadySound();
        setScanOutcome({
          type: "success",
          title: `ODMĚNA UPLATNĚNA: ${rewardPrompt.rewardName}`,
          subtitle: `${rewardPrompt.customerName} • Zůstatek: ${data.new_points} / ${data.stamps_required}`,
        });
        setRewardPrompt(null);
      } else {
        playErrorBuzzSound();
        setScanOutcome({
          type: "error",
          title: "Nelze uplatnit odměnu",
          subtitle: data.error || "Chyba při odečtu razítek.",
        });
      }
    } catch {
      playErrorBuzzSound();
      setScanOutcome({
        type: "error",
        title: "Chyba připojení",
        subtitle: "Uplatnění odměny vyžaduje online spojení se serverem.",
      });
    }
  };

  if (!mounted) return null;

  if (!staff) {
    return (
      <>
        <main className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4 pb-36 sm:pb-24">
          <div className="bg-white rounded-3xl shadow-lg border border-gray-100 p-8 max-w-sm w-full">
            <h1 className="text-2xl font-extrabold text-gray-900 text-center mb-1">
              Přihlášení obsluhy
            </h1>
            <p className="text-sm text-gray-500 text-center mb-6">
              {DEFAULT_BUSINESS_CONFIG.hasPinLogin
                ? "Vyberte provozovnu a zadejte 4místný PIN pokladny"
                : "Vyberte provozovnu pro otevření pokladny"}
            </p>

            <form
              onSubmit={(e) => {
                if (!DEFAULT_BUSINESS_CONFIG.hasPinLogin) {
                  e.preventDefault();
                  const defaultPin = process.env.NEXT_PUBLIC_STAFF_PIN || "1234";
                  setPinInput(defaultPin);
                  fetch("/api/staff/auth", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ tenantId: selectedTenantId, pin: defaultPin }),
                  })
                    .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
                    .then(({ ok, d }) => {
                      if (ok) {
                        setStaff(d.staff);
                        setOfflineKey(d.offlineSigningKey || "");
                        localStorage.setItem("stampify_staff_cache", JSON.stringify(d));
                      } else {
                        setAuthError(d.error || "Nepodařilo se otevřít pokladnu.");
                      }
                    })
                    .catch(() => setAuthError("Chyba připojení k serveru."));
                  return;
                }
                handlePinLogin(e);
              }}
              className="space-y-4"
            >
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-tenant" className="text-sm font-semibold text-gray-700">
                  Provozovna
                </label>
                <select
                  id="pos-tenant"
                  value={selectedTenantId}
                  onChange={(e) => setSelectedTenantId(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-base text-gray-800"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              {DEFAULT_BUSINESS_CONFIG.hasPinLogin && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pos-pin" className="text-sm font-semibold text-gray-700">
                    4místný PIN
                  </label>
                  <input
                    id="pos-pin"
                    type="password"
                    inputMode="numeric"
                    pattern="\d{4}"
                    maxLength={4}
                    required
                    autoComplete="current-password"
                    placeholder="••••"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    className="w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl text-center text-2xl font-mono tracking-[0.6em] focus:outline-none focus:ring-2 focus:ring-orange-500 min-h-[52px]"
                  />
                </div>
              )}

              {authError && (
                <div role="alert" className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading || (DEFAULT_BUSINESS_CONFIG.hasPinLogin && pinInput.length !== 4)}
                className="w-full py-4 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-2xl text-lg shadow transition disabled:opacity-50"
              >
                {authLoading ? "Ověřuji..." : "Otevřít pokladnu"}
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
    <main className="min-h-screen bg-gray-50 pb-36 sm:pb-28 font-sans">
      {/* Horní lišta pokladny */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-gray-900 leading-tight">
              {staff.tenantName} — Kasa
            </h1>
            <p className="text-xs text-gray-500">
              Obsluha: <strong>{staff.staffName}</strong> · Odměna za {staff.stampsRequired} razítek
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-xs font-bold bg-amber-100 text-amber-800 px-2.5 py-1.5 rounded-full">
                <WifiOff className="w-3.5 h-3.5" /> Offline
              </span>
            )}
            {pendingQueue.length > 0 && (
              <button
                type="button"
                onClick={syncOfflineQueue}
                disabled={!isOnline || syncing}
                className="inline-flex items-center gap-1.5 text-xs font-bold bg-blue-600 text-white px-3 py-1.5 rounded-full hover:bg-blue-700 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                Fronta: {pendingQueue.length}
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Odhlásit obsluhu"
              className="p-2 text-gray-500 hover:text-red-600 bg-gray-100 rounded-xl transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <nav aria-label="Navigace pokladny" className="max-w-3xl mx-auto px-4 flex gap-2 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab("scanner")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition ${
              activeTab === "scanner"
                ? "bg-orange-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            <ScanLine className="w-4 h-4" /> 1-Tap Skener
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("customers")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition ${
              activeTab === "customers"
                ? "bg-orange-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            <Users className="w-4 h-4" /> Zákazníci
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("stats")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition ${
              activeTab === "stats"
                ? "bg-orange-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            <BarChart2 className="w-4 h-4" /> Audit skenů
          </button>
        </nav>
      </header>

      <div className="max-w-2xl mx-auto px-4 mt-6">
        {activeTab === "scanner" && (
          <div className="space-y-5">
            {/* Okamžitá optická odezva po skenu */}
            {scanOutcome && (
              <div
                role="status"
                aria-live="polite"
                className={`p-5 rounded-3xl border shadow-md flex items-center gap-4 animate-in fade-in zoom-in-95 duration-200 ${
                  scanOutcome.type === "success"
                    ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                    : scanOutcome.type === "offline"
                    ? "bg-amber-50 border-amber-300 text-amber-950"
                    : "bg-red-50 border-red-300 text-red-950"
                }`}
              >
                {scanOutcome.type === "success" ? (
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 shrink-0 animate-bounce" />
                ) : scanOutcome.type === "offline" ? (
                  <WifiOff className="w-10 h-10 text-amber-600 shrink-0" />
                ) : (
                  <ShieldAlert className="w-10 h-10 text-red-600 shrink-0" />
                )}
                <div className="flex-1">
                  <p className="font-black text-lg leading-tight">{scanOutcome.title}</p>
                  <p className="text-sm opacity-85 mt-0.5">{scanOutcome.subtitle}</p>
                </div>
              </div>
            )}

            {/* Výrazné okno pro uplatnění odměny (např. 10/10) */}
            {rewardPrompt && (
              <div className="bg-gradient-to-br from-purple-700 to-indigo-800 text-white p-6 rounded-3xl shadow-xl border-2 border-purple-300 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-white/15 rounded-2xl">
                    <Gift className="w-8 h-8 text-amber-300" />
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-widest font-bold text-purple-200">
                      Plná kartička ({rewardPrompt.points} / {rewardPrompt.stampsRequired})
                    </p>
                    <h2 className="text-xl font-black">
                      Odměna k dispozici: {rewardPrompt.rewardName}
                    </h2>
                    <p className="text-sm text-purple-100">{rewardPrompt.customerName}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleRedeemReward}
                    className="py-3.5 px-5 bg-emerald-500 hover:bg-emerald-400 text-white font-black rounded-2xl shadow-lg transition active:scale-95 text-base"
                  >
                    Uplatnit odměnu (-{rewardPrompt.stampsRequired})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRewardPrompt(null);
                      setScanOutcome({
                        type: "success",
                        title: "Razítka ponechána na příště",
                        subtitle: `${rewardPrompt.customerName} má uloženo ${rewardPrompt.points} razítek.`,
                      });
                    }}
                    className="py-3.5 px-5 bg-white/15 hover:bg-white/25 text-white font-bold rounded-2xl border border-white/30 transition text-base"
                  >
                    Ponechat na příště (+1 nad rámec)
                  </button>
                </div>
              </div>
            )}

            {/* 1-Tap Kamerový skener */}
            <section className="bg-white rounded-3xl p-5 shadow-sm border border-gray-200 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-gray-900">Rychlý 1-Tap Skener</h2>
                  <p className="text-xs text-gray-500">
                    Namiřte na dynamický QR kód zákazníka — bod se připíše automaticky.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCameraEnabled((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold transition"
                >
                  <Camera className="w-4 h-4" />
                  {cameraEnabled ? "Pozastavit" : "Spustit kameru"}
                </button>
              </div>

              {cameraEnabled && (
                <div className="rounded-2xl overflow-hidden border border-gray-200 bg-black aspect-square max-h-[340px] mx-auto">
                  <Scanner
                    onScan={(result) => {
                      if (result && result.length > 0 && result[0].rawValue) {
                        processScannedToken(result[0].rawValue);
                      }
                    }}
                  />
                </div>
              )}

              {/* Záložní vstup pro čtečku čárových/QR kódů (USB HID / vložení tokenu) */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  processScannedToken(manualToken);
                  setManualToken("");
                }}
                className="flex gap-2 pt-2 border-t border-gray-100"
              >
                <label htmlFor="manual-qr-token" className="sr-only">
                  Vložit QR token ze čtečky
                </label>
                <input
                  id="manual-qr-token"
                  type="text"
                  placeholder="Vložit dynamický QR token (STAMPIFY1|...)"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  className="flex-1 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-mono"
                />
                <button
                  type="submit"
                  className="px-5 py-3 bg-gray-900 hover:bg-black text-white rounded-xl text-sm font-bold transition"
                >
                  Ověřit
                </button>
              </form>
            </section>
          </div>
        )}

        {activeTab === "customers" && (
          <section className="bg-white rounded-3xl p-6 shadow-sm border border-gray-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-gray-900">Zákazníci podniku</h2>
              <input
                type="search"
                placeholder="Hledat jméno nebo ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="px-4 py-2 border border-gray-200 rounded-xl text-sm w-full sm:w-64"
              />
            </div>
            <p className="text-xs text-gray-500">
              Pro připsání razítka naskenujte QR kód zákazníka.
            </p>
            <div className="overflow-x-auto border rounded-2xl">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600 uppercase text-xs">
                  <tr>
                    <th className="p-3">
                      <button
                        type="button"
                        onClick={() => toggleStaffSort("name")}
                        className="inline-flex items-center gap-1 font-bold uppercase hover:text-gray-900"
                      >
                        Jméno{" "}
                        {customerSort.key === "name" ? (customerSort.dir === "asc" ? "↑" : "↓") : "↕"}
                      </button>
                    </th>
                    <th className="p-3">ID karty</th>
                    <th className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => toggleStaffSort("points")}
                        className="inline-flex items-center gap-1 font-bold uppercase hover:text-gray-900"
                      >
                        Razítka{" "}
                        {customerSort.key === "points" ? (customerSort.dir === "asc" ? "↑" : "↓") : "↕"}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {allCustomers
                    .filter((c) => {
                      const q = searchQuery.toLowerCase();
                      return (
                        !q ||
                        (c.customer_name || "").toLowerCase().includes(q) ||
                        (c.id || "").toLowerCase().includes(q)
                      );
                    })
                    .toSorted((a, b) => {
                      if (customerSort.key === "name") {
                        const an = (a.customer_name || "").toLowerCase();
                        const bn = (b.customer_name || "").toLowerCase();
                        return customerSort.dir === "asc" ? an.localeCompare(bn, "cs") : bn.localeCompare(an, "cs");
                      }
                      const ap = Number(a.points || 0);
                      const bp = Number(b.points || 0);
                      return customerSort.dir === "asc" ? ap - bp : bp - ap;
                    })
                    .map((c) => (
                      <tr key={c.id} className="border-t hover:bg-gray-50">
                        <td className="p-3 font-semibold text-gray-800">{c.customer_name || "Zákazník"}</td>
                        <td className="p-3 font-mono text-xs text-gray-500">{c.id}</td>
                        <td className="p-3 text-center">
                          <span className="bg-orange-100 text-orange-800 font-bold px-3 py-1 rounded-full">
                            {c.points} / {staff.stampsRequired}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === "stats" && (
          <section className="bg-white rounded-3xl p-6 shadow-sm border border-gray-200 space-y-4">
            <h2 className="text-xl font-bold text-gray-900">Poslední skeny (Audit log)</h2>
            <div className="overflow-x-auto border rounded-2xl">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600 uppercase text-xs">
                  <tr>
                    <th className="p-3">Čas</th>
                    <th className="p-3">Zákazník</th>
                    <th className="p-3">Akce</th>
                    <th className="p-3">Režim</th>
                  </tr>
                </thead>
                <tbody>
                  {recentScans.map((log) => (
                    <tr key={log.id} className="border-t">
                      <td className="p-3 text-xs text-gray-600">
                        {new Date(log.created_at).toLocaleString("cs-CZ")}
                      </td>
                      <td className="p-3 font-mono text-xs">{log.zakaznik_id}</td>
                      <td className="p-3 font-bold">
                        {log.action_type === "REDEEM" ? (
                          <span className="text-emerald-600">ODMĚNA</span>
                        ) : (
                          <span className="text-blue-600">+1 RAZÍTKO</span>
                        )}
                      </td>
                      <td className="p-3 text-xs">
                        {log.offline_queued ? (
                          <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-semibold">
                            Offline sync
                          </span>
                        ) : (
                          <span className="text-gray-400">Online</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {recentScans.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-gray-400">
                        Zatím žádné naskenované transakce.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </main>
    <ShowcaseCtaBanner />
    </>
  );
}
