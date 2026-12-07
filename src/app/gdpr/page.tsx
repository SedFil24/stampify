"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Trash2 } from "lucide-react";

export default function GDPRPage() {
  const [cardId, setCardId] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("cardId") || localStorage.getItem("loyalty_card_id");
    if (saved) setCardId(saved);
  }, []);

  const handleErase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardId.trim()) return;
    if (!window.confirm(`Opravdu chcete trvale smazat kartu ${cardId} a veškerá osobní data?`)) return;

    setDeleting(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/gdpr", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId: cardId.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        if (localStorage.getItem("cardId") === cardId.trim()) {
          localStorage.removeItem("cardId");
        }
        setStatusMessage("Vaše karta a osobní údaje byly trvale smazány.");
        setCardId("");
      } else {
        setStatusMessage("Chyba: " + (data.error || "Výmaz se nezdařil."));
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="min-h-screen p-4 md:p-8 bg-gray-50 flex justify-center">
      <div className="max-w-2xl w-full bg-white rounded-3xl shadow-sm border border-gray-100 p-8 md:p-12">
        <Link href="/register" className="inline-flex items-center text-orange-600 hover:text-orange-700 font-medium mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Zpět na registraci
        </Link>

        <h1 className="text-3xl font-bold text-gray-900 mb-6">Zásady zpracování osobních údajů (GDPR)</h1>

        <div className="space-y-6 text-gray-600 leading-relaxed">
          <section>
            <h2 className="text-xl font-semibold text-gray-800 mb-3">1. Jaké údaje shromažďujeme?</h2>
            <ul className="list-disc pl-5 mt-2 space-y-1">
              <li>Vaše jméno nebo přezdívku.</li>
              <li>Počet získaných věrnostních razítek a auditní log skenování (`scan_logs`).</li>
              <li>Váš e-mail a souhlas s newsletterem (pouze při dobrovolném zadání).</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-800 mb-3">2. Vaše práva (Export & Výmaz)</h2>
            <p className="mb-4">
              Podle čl. 15, 17 a 20 GDPR můžete níže kdykoliv stáhnout kopii svých dat nebo svůj účet okamžitě smazat.
            </p>

            <form onSubmit={handleErase} className="bg-gray-50 p-5 rounded-2xl border border-gray-200 space-y-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="gdpr-card-id" className="text-sm font-semibold text-gray-700">
                  ID vaší věrnostní karty
                </label>
                <input
                  id="gdpr-card-id"
                  type="text"
                  required
                  placeholder="Např. 12345"
                  value={cardId}
                  onChange={(e) => setCardId(e.target.value)}
                  className="px-4 py-3 bg-white border border-gray-300 rounded-xl text-base text-gray-800"
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href={cardId.trim() ? `/api/gdpr?cardId=${encodeURIComponent(cardId.trim())}` : "#"}
                  aria-disabled={!cardId.trim()}
                  onClick={(e) => {
                    if (!cardId.trim()) e.preventDefault();
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition ${
                    cardId.trim()
                      ? "bg-gray-800 hover:bg-black text-white"
                      : "bg-gray-200 text-gray-400 cursor-not-allowed"
                  }`}
                >
                  <Download className="w-4 h-4" />
                  Exportovat data (JSON)
                </a>

                <button
                  type="submit"
                  disabled={deleting || !cardId.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-semibold transition disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  {deleting ? "Mažu..." : "Smazat všechna data"}
                </button>
              </div>

              {statusMessage && (
                <p role="status" className="text-sm font-semibold text-gray-800 bg-white p-3 rounded-xl border">
                  {statusMessage}
                </p>
              )}
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
