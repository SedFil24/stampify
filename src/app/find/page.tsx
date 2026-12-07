'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function FindCardPage() {
  const [inputId, setInputId] = useState('');
  const router = useRouter();

  useEffect(() => {
    // Pro jistotu kontrolujeme 'loyalty_card_id' (použito dříve) i 'cardId'
    const id = localStorage.getItem('loyalty_card_id') || localStorage.getItem('cardId');
    if (id) {
      router.push(`/${id}`);
    }
  }, [router]);

  const handleFind = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = inputId.trim();
    if (cleanId !== '') {
      router.push(`/${cleanId}`);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4">
      <div className="bg-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.05)] rounded-[2rem] p-10 border border-gray-100/50 flex flex-col items-center max-w-sm mx-auto w-full mt-4 text-center">
        <h1 className="text-3xl font-bold mb-4 text-gray-800 tracking-tight">Hledat kartu</h1>
        <p className="text-gray-500 mb-10 text-sm font-medium">Zadejte svou e-mailovou adresu nebo ID karty</p>
        <form onSubmit={handleFind} className="flex flex-col items-center w-full max-w-sm">
          <input
            type="text"
            placeholder="Vaše ID (např. 12345)"
            value={inputId}
            onChange={(e) => setInputId(e.target.value)}
            className="w-full px-5 py-4 bg-gray-50 border-none ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-600 rounded-xl transition text-lg text-gray-800 placeholder-gray-400 mb-8 text-center font-medium tracking-wide"
          />
          <button
            type="submit"
            className="w-full py-4 px-8 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl text-xl font-semibold shadow-md transition-all active:scale-95 text-center flex justify-center items-center"
          >
            Zobrazit kartu
          </button>
        </form>
        <Link href="/" className="text-gray-400 hover:text-orange-600 font-medium underline mt-10 transition-colors">
          Zpět na začátek
        </Link>
      </div>
    </main>
  );
}