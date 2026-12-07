<?php
require_once 'config.php';
$card_id = isset($_GET['id']) ? $_GET['id'] : '';
if (empty($card_id)) {
    header('Location: php/find.php');
    exit;
}
$base_path = get_base_path();
?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Tvá věrnostní karta (DEMO)</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
    <script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js"></script>
    <!-- AlpineJS for easy reactivity -->
    <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
    <script>
        const SUPABASE_URL = "<?php echo SUPABASE_URL; ?>";
        const SUPABASE_KEY = "<?php echo SUPABASE_KEY; ?>";
        const CARD_ID = "<?php echo $card_id; ?>";
    </script>
    <style>
        .perspective-1000 { perspective: 1000px; }
        .preserve-3d { transform-style: preserve-3d; }
        .backface-hidden { backface-visibility: hidden; }
        .rotate-y-180 { transform: rotateY(180deg); }
    </style>
</head>
<body class="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4 font-sans" 
      x-data="cardApp()" 
      x-init="initApp()">

    <div x-show="!loaded" class="text-xl font-medium text-gray-500">Načítám...</div>

    <div x-show="loaded" x-cloak class="w-full max-w-sm mx-auto flex flex-col items-center">
        <!-- DEMO Banner -->
        <div class="bg-red-600 text-white w-full max-w-sm mx-auto py-2 rounded-xl text-center font-bold tracking-widest text-sm shadow-md mb-2 relative">
            ⚠️ DEMO VERZE ⚠️
        </div>

        <!-- Zrcadlová Karta s animací otočení -->
        <div class="perspective-1000 w-full h-[400px] cursor-pointer" @click="flipped = !flipped">
            <div class="w-full h-full relative preserve-3d transition-transform duration-700" 
                 :style="flipped ? 'transform: rotateY(180deg)' : ''">
                 
                <!-- Přední strana karty -->
                <div class="absolute inset-0 p-8 flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#ea580c] to-[#c2410c] shadow-[0_20px_50px_-12px_rgba(234,88,12,0.4)] rounded-3xl border border-orange-500/50 backface-hidden text-white text-center">
                    <!-- Jemná plastová textura -->
                    <div class="absolute inset-0 opacity-10 mix-blend-overlay pointer-events-none" 
                         style="background-image: url('data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22noiseFilter%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.65%22 numOctaves=%223%22 /%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23noiseFilter)%22/%3E%3C/svg%3E')"></div>
                    
                    <div>
                        <h1 class="text-3xl font-bold mb-3 tracking-tight z-10 drop-shadow-sm" x-text="'Ahoj, ' + (customer.customer_name || 'Zákazníku') + '!'"></h1>
                        
                        <template x-if="pointsNeeded > 0">
                            <p class="inline-block text-white/90 text-sm mb-6 font-bold z-10 bg-white/20 px-4 py-2 rounded-full backdrop-blur-sm" 
                               x-text="'Už jen ' + pointsNeeded + ' ' + (pointsNeeded === 1 ? 'bod' : (pointsNeeded >= 2 && pointsNeeded <= 4 ? 'body' : 'bodů')) + ' do tvé odměny!'"></p>
                        </template>
                        <template x-if="pointsNeeded <= 0">
                            <p class="inline-block text-white/90 text-sm mb-6 font-bold z-10 bg-green-500/80 px-4 py-2 rounded-full backdrop-blur-sm shadow-sm">
                                Vyzvedni si odměnu! 🎉
                            </p>
                        </template>
                    </div>

                    <!-- Progress Bar -->
                    <div class="w-full bg-white/20 rounded-full h-3 mb-8 z-10 relative">
                        <div class="h-full bg-orange-400 rounded-full transition-all duration-500" 
                             :style="'width: ' + Math.min((customer.points / 6) * 100, 100) + '%'"></div>
                    </div>

                    <!-- Mřížka bodů -->
                    <div class="grid grid-cols-3 gap-5 mb-8 w-full z-10 px-2">
                        <template x-for="(icon, i) in ['⭐', '⭐', '⭐', '⭐', '⭐', '🎁']">
                            <div class="relative w-full aspect-square flex items-center justify-center">
                                <div class="absolute inset-0 rounded-full border-2 border-dashed border-white/40 bg-white/5 flex items-center justify-center overflow-hidden">
                                    <span class="text-4xl opacity-30 grayscale" x-show="i >= customer.points" x-text="icon"></span>
                                </div>
                                <div class="relative z-10 w-[90%] h-[90%] bg-white rounded-full flex items-center justify-center shadow-lg border-[3px] border-orange-200" 
                                     x-show="i < customer.points"
                                     x-transition:enter="transition ease-out duration-300 transform"
                                     x-transition:enter-start="scale-0 rotate-45"
                                     x-transition:enter-end="scale-100 rotate-0">
                                    <span class="text-4xl drop-shadow-md pb-1" x-text="icon"></span>
                                </div>
                            </div>
                        </template>
                    </div>

                    <p class="text-white/80 text-xs font-semibold uppercase tracking-widest z-10 opacity-80">
                        Tvá razítková karta
                    </p>
                </div>

                <!-- Zadní strana karty (QR Kód) -->
                <div class="absolute inset-0 p-8 flex flex-col items-center justify-center bg-white shadow-md rounded-3xl border border-gray-100 rotate-y-180 backface-hidden">
                    <div class="bg-white p-4 rounded-xl shadow-inner border border-gray-200">
                        <img :src="'https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=' + customer.id" alt="QR Code" class="w-40 h-40">
                    </div>
                    <p class="mt-4 text-md font-mono font-bold text-gray-500 uppercase tracking-widest bg-gray-50 px-4 py-1.5 rounded-lg border border-gray-100" x-text="customer.id"></p>
                    <p class="text-gray-400 text-xs font-medium mt-3">Ukaž tento kód u pokladny</p>
                </div>
            </div>
        </div>

        <p class="text-gray-400 text-xs mt-3 text-center">Tip: Kliknutím na kartu ji otočíte</p>

        <!-- E-mailové zabezpečení -->
        <div class="w-full bg-gray-50 p-6 rounded-2xl mt-4 border border-gray-100 text-left" x-show="customer.points > 0 && !customer.email">
            <h3 class="font-semibold text-base mb-2 text-gray-800 flex items-center">
                <span class="mr-2 text-lg">⚠️</span> Chraňte své body
            </h3>
            <p class="mb-6 text-sm font-normal text-gray-500 leading-relaxed">
                Přidejte e-mail, abyste nepřišli o vaši kartu při ztrátě odkazu.
            </p>
            <input type="email" placeholder="Váš e-mail" x-model="email"
                   class="w-full px-5 py-4 bg-white border-none ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-600 rounded-xl transition text-base text-gray-800 mb-5 font-medium" />
            
            <div class="flex items-start mb-8 p-1">
                <input type="checkbox" id="newsletter" x-model="newsletterConsent"
                       class="mt-0.5 w-5 h-5 text-orange-600 rounded border-gray-300 focus:ring-orange-500 mr-3 flex-shrink-0 cursor-pointer" />
                <label for="newsletter" class="text-sm font-medium text-gray-600 cursor-pointer leading-tight">
                    Chci být informován o novinkách.
                </label>
            </div>
            
            <button @click="saveEmail()" :disabled="loading || !email.includes('@')"
                    class="w-full py-4 px-8 rounded-2xl text-lg font-semibold shadow-md text-white bg-orange-600 hover:bg-orange-700 disabled:bg-gray-100 disabled:text-gray-400">
                <span x-text="loading ? 'Ukládám...' : 'Zabezpečit kartu'"></span>
            </button>
        </div>

        <div class="w-full max-w-sm mx-auto mb-4 mt-4 px-1" x-show="customer.email">
            <div class="bg-white/80 border border-gray-100 rounded-2xl p-5 flex flex-col gap-3 shadow-sm text-sm backdrop-blur-sm">
                <p class="text-gray-700 font-bold text-left">Předplatné e-mailů</p>
                <div class="flex items-center justify-between mt-1">
                    <span class="text-gray-500 font-medium">Zasílat novinky a odměny</span>
                    <label class="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" class="sr-only peer" :checked="customer.newsletter_consent" @change="toggleNewsletter($event.target.checked)" />
                        <div class="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-500"></div>
                    </label>
                </div>
            </div>
        </div>

        <!-- Patička -->
        <footer class="w-full max-w-sm mx-auto mt-8 mb-8 text-center flex flex-col items-center">
            <h3 class="text-zinc-500 font-semibold mb-3 text-sm uppercase tracking-widest">Kde nás najdete</h3>
            <div class="flex flex-col items-center gap-2 w-full text-zinc-500 text-sm">
                <div class="flex items-center justify-center gap-2 bg-white/60 p-3 rounded-xl border border-gray-100 w-full shadow-sm">
                    📍 <span class="font-medium">Vzorová ulice 123, Město</span>
                </div>
                <div class="flex items-center justify-center gap-2 bg-white/60 p-3 rounded-xl border border-gray-100 w-full shadow-sm">
                    🕒 <span class="font-medium">Po - Ne: 10:00 - 22:00</span>
                </div>
                <a href="tel:+420123456789" class="flex items-center justify-center gap-2 bg-white/60 p-3 rounded-xl border border-gray-100 w-full shadow-sm hover:text-orange-600 transition-colors">
                    📞 <span class="font-medium">+420 123 456 789</span>
                </a>
            </div>
        </footer>
    </div>

    <script>
        function cardApp() {
            const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
            return {
                loaded: false,
                flipped: false,
                customer: null,
                pointsNeeded: 6,
                prevPoints: null,
                email: '',
                newsletterConsent: false,
                loading: false,

                async initApp() {
                    localStorage.setItem('cardId', CARD_ID);
                    await this.fetchCustomer();

                    // Realtime updates
                    supabaseClient
                        .channel('card-changes')
                        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'cards', filter: `id=eq.${CARD_ID}` }, payload => {
                            if (payload.new) {
                                this.updatePointsVisual(payload.new);
                            }
                        })
                        .subscribe();
                },

                async fetchCustomer() {
                    const { data, error } = await supabaseClient
                        .from('cards')
                        .select('*')
                        .eq('id', CARD_ID)
                        .single();

                    if (!error && data) {
                        this.customer = data;
                        this.pointsNeeded = 6 - (data.points || 0);
                        this.prevPoints = data.points;
                        this.loaded = true;
                    } else {
                        window.location.href = 'find';
                    }
                },

                updatePointsVisual(newData) {
                    if (this.prevPoints !== null && newData.points > this.prevPoints) {
                        try {
                            const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                            const osc = audioCtx.createOscillator();
                            const gain = audioCtx.createGain();
                            osc.connect(gain);
                            gain.connect(audioCtx.destination);
                            osc.frequency.setValueAtTime(830, audioCtx.currentTime);
                            gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
                            osc.start();
                            osc.stop(audioCtx.currentTime + 0.15);
                        } catch (e) {}

                        confetti({
                            particleCount: 150,
                            spread: 80,
                            origin: { y: 0.6 },
                            colors: ['#ea580c', '#ffffff', '#f59e0b', '#fb923c']
                        });
                    }
                    this.customer = newData;
                    this.pointsNeeded = 6 - (newData.points || 0);
                    this.prevPoints = newData.points;
                },

                async saveEmail() {
                    if (!this.email.includes('@')) return;
                    this.loading = true;
                    const { error } = await supabaseClient
                        .from('cards')
                        .update({ email: this.email, newsletter_consent: this.newsletterConsent })
                        .eq('id', CARD_ID);

                    if (!error) {
                        this.customer.email = this.email;
                        this.customer.newsletter_consent = this.newsletterConsent;
                        alert('Zabezpečeno, děkujeme!');
                    } else {
                        alert('Chyba při ukládání: ' + error.message);
                    }
                    this.loading = false;
                },

                async toggleNewsletter(checked) {
                    this.customer.newsletter_consent = checked;
                    await supabaseClient
                        .from('cards')
                        .update({ newsletter_consent: checked })
                        .eq('id', CARD_ID);
                }
            };
        }
    </script>
</body>
</html>
