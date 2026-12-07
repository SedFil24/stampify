<?php
require_once 'config.php';
// Support both POST (from find form) and GET (from QR code / direct link)
$card_id = isset($_POST['id']) ? $_POST['id'] : (isset($_GET['id']) ? $_GET['id'] : '');
$card_id = preg_replace('/[^0-9]/', '', $card_id); // only digits allowed
if (empty($card_id)) {
    header('Location: find.php');
    exit;
}
$base_path = get_base_path();
?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Tvá věrnostní karta</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
    <script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js"></script>
    <!-- AlpineJS for easy reactivity -->
    <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
    <script>
        const SUPABASE_URL = "<?php echo SUPABASE_URL; ?>";
        const SUPABASE_KEY = "<?php echo SUPABASE_KEY; ?>";
        const CARD_ID = "<?php echo $card_id; ?>";
        const BASE_PATH = "<?php echo $base_path; ?>";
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

        <!-- Sekce Pozvi kamaráda -->
        <div class="w-full bg-gray-50 p-6 rounded-2xl mt-6 border border-gray-100 text-left shadow-sm">
            <h3 class="font-semibold text-base mb-4 text-gray-800 flex items-center">
                <span class="mr-2 text-lg">🤝</span> Pozvi kamaráda
            </h3>
            <p class="text-xs text-gray-500 mb-4 leading-relaxed">
                Sdílej kód s kamarády a získejte výhody, nebo zadej kód od kamaráda.
            </p>

            <!-- Výchozí stav se 2 tlačítky -->
            <div class="flex flex-col gap-3" x-show="!customer.inviteCode && !customer.referredByCode && !showInputForCode">
                <button @click="generateCode()" :disabled="generatingCode"
                        class="w-full py-3 px-4 rounded-xl text-sm font-semibold shadow-sm transition-all active:scale-95 text-center flex justify-center items-center bg-orange-600 hover:bg-orange-700 text-white disabled:bg-gray-300">
                    <span x-text="generatingCode ? 'Generuji...' : 'Vygenerovat kód'"></span>
                </button>
                <button @click="showInputForCode = true"
                        class="w-full py-3 px-4 rounded-xl text-sm font-semibold shadow-sm transition-all active:scale-95 text-center flex justify-center items-center bg-white border border-gray-200 text-gray-700 hover:bg-gray-50">
                    Mám kód
                </button>
            </div>

            <!-- Stavy po interakci -->
            <div class="space-y-5" x-show="customer.inviteCode || showInputForCode || customer.referredByCode">
                <!-- Vlastní kód -->
                <div x-show="customer.inviteCode">
                    <p class="text-sm text-gray-500 mb-2 font-medium">Tvůj zvací kód</p>
                    <div class="flex items-center gap-2">
                        <div class="bg-white border border-gray-200 rounded-xl px-4 py-3 font-mono text-xl tracking-widest text-gray-800 grow text-center font-bold shadow-inner" x-text="customer.inviteCode"></div>
                        <button @click="copyCode(customer.inviteCode)"
                                class="p-3 bg-orange-100 hover:bg-orange-200 text-orange-600 rounded-xl transition-colors border border-orange-200 flex-shrink-0">
                            📋
                        </button>
                    </div>
                    <!-- Počet zvaných kamarádů -->
                    <div x-show="inviteCount > 0" class="mt-3">
                        <p class="text-sm text-green-600 font-medium bg-green-50 p-2.5 rounded-xl border border-green-100 flex items-center gap-2">
                            <span>🎉</span>
                            <span x-text="'Tvůj kód už ' + (inviteCount === 1 ? 'využil' : (inviteCount >= 2 && inviteCount <= 4 ? 'využili' : 'využilo')) + ' ' + inviteCount + ' ' + (inviteCount === 1 ? 'kamarád' : (inviteCount >= 2 && inviteCount <= 4 ? 'kamarádi' : 'kamarádů')) + '!'"></span>
                        </p>
                    </div>
                </div>

                <div x-show="!customer.inviteCode && showInputForCode && !customer.referredByCode">
                    <button @click="generateCode()" :disabled="generatingCode"
                            class="w-full py-3 px-4 rounded-xl text-sm font-semibold shadow-sm bg-orange-600 hover:bg-orange-700 text-white disabled:bg-gray-300">
                        Vygenerovat můj kód
                    </button>
                </div>

                <!-- Uplatnění cizího kódu -->
                <div class="pt-4 border-t border-gray-200" x-show="!customer.referredByCode && (showInputForCode || customer.inviteCode)">
                    <p class="text-sm text-gray-500 mb-2 font-medium">Máš kód od kamaráda?</p>
                    <div class="flex gap-2">
                        <input type="text" x-model="friendCodeInput" @input="friendCodeInput = friendCodeInput.toUpperCase()"
                               placeholder="6MÍSTNÝ" maxLength="6"
                               class="flex-1 min-w-0 bg-white border border-gray-200 rounded-xl px-4 py-2 text-gray-800 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-orange-500 uppercase font-mono tracking-widest text-sm" />
                        <button @click="useCode()" :disabled="usingCode || friendCodeInput.length !== 6"
                                class="px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-900 disabled:bg-gray-300 text-white font-semibold text-sm transition-colors whitespace-nowrap active:scale-95 shadow-sm">
                            <span x-text="usingCode ? 'Ověřuji...' : 'Využít'"></span>
                        </button>
                    </div>
                </div>

                <div class="pt-4 border-t border-gray-200" x-show="customer.referredByCode">
                    <p class="text-sm text-green-600 font-medium bg-green-50 p-3 rounded-xl border border-green-100 flex items-center gap-2">
                        <span>✓ Využil/a jsi kód:</span>
                        <span class="font-mono bg-white px-2 py-0.5 rounded border border-green-200" x-text="customer.referredByCode"></span>
                    </p>
                </div>
            </div>
        </div>

        <!-- E-mailové zabezpečení -->
        <div class="w-full bg-gray-50 p-6 rounded-2xl mt-4 border border-gray-100 text-left" x-show="customer.points > 0 && !customer.customer_email">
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

        <div class="w-full max-w-sm mx-auto mb-4 mt-4 px-1" x-show="customer.customer_email">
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
                generatingCode: false,
                usingCode: false,
                showInputForCode: false,
                friendCodeInput: '',
                inviteCount: 0,
                email: '',
                newsletterConsent: false,
                loading: false,

                async initApp() {
                    localStorage.setItem('cardId', CARD_ID);
                    await this.fetchCustomer();
                    
                    // Zalogovat otevření
                    supabaseClient.from('system_logs').insert({
                        action_type: 'KARTA_OTEVRENA',
                        card_id: CARD_ID,
                        details: `Zákazník (ID: ${CARD_ID}) si zobrazil svou kartičku.`
                    }).then();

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

                        if (data.inviteCode) {
                            await this.fetchInviteCount(data.inviteCode);
                        }
                    } else {
                        window.location.href = 'find.php';
                    }
                },

                async fetchInviteCount(code) {
                    const { count } = await supabaseClient
                        .from('cards')
                        .select('id', { count: 'exact', head: true })
                        .eq('referredByCode', code);
                    if (count !== null) this.inviteCount = count;
                },

                updatePointsVisual(newData) {
                    if (this.prevPoints !== null && newData.points > this.prevPoints) {
                        // Play sound or sound trigger
                        try {
                            const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                            const osc = audioCtx.createOscillator();
                            const gain = audioCtx.createGain();
                            osc.connect(gain);
                            gain.connect(audioCtx.destination);
                            osc.frequency.setValueAtTime(830, audioCtx.currentTime); // Ding!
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

                async generateCode() {
                    this.generatingCode = true;
                    let newCode = '';
                    let isUnique = false;
                    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

                    while (!isUnique) {
                        newCode = '';
                        for (let i = 0; i < 6; i++) {
                            newCode += chars.charAt(Math.floor(Math.random() * chars.length));
                        }
                        
                        const { data } = await supabaseClient
                            .from('cards')
                            .select('id')
                            .eq('inviteCode', newCode)
                            .maybeSingle();
                            
                        if (!data) {
                            isUnique = true;
                        }
                    }

                    const { error } = await supabaseClient
                        .from('cards')
                        .update({ inviteCode: newCode })
                        .eq('id', CARD_ID);

                    if (error) {
                        alert('Chyba při generování kódu: ' + error.message);
                    } else {
                        this.customer.inviteCode = newCode;
                        await supabaseClient.from('system_logs').insert({
                            action_type: 'KOD_VYTVOREN',
                            card_id: CARD_ID,
                            details: `Vygenerován nový kód: ${newCode}`
                        });
                    }
                    this.generatingCode = false;
                },

                async useCode() {
                    if (this.customer.inviteCode === this.friendCodeInput) {
                        alert('Nemůžete využít svůj vlastní kód.');
                        return;
                    }

                    this.usingCode = true;
                    const { data: inviter, error: inviterError } = await supabaseClient
                        .from('cards')
                        .select('id, points')
                        .eq('inviteCode', this.friendCodeInput)
                        .maybeSingle();

                    if (inviterError || !inviter) {
                        alert('Tento kód neexistuje nebo je neplatný.');
                        this.usingCode = false;
                        return;
                    }

                    const newCustomerPoints = Math.min((this.customer.points || 0) + 2, 6);
                    const newInviterPoints = Math.min((inviter.points || 0) + 1, 6);

                    const { error } = await supabaseClient
                        .from('cards')
                        .update({ referredByCode: this.friendCodeInput, points: newCustomerPoints })
                        .eq('id', CARD_ID);

                    if (!error) {
                        await supabaseClient
                            .from('cards')
                            .update({ points: newInviterPoints })
                            .eq('id', inviter.id);

                        // Zapsat body do historického logu pro oba
                        await supabaseClient.from('points_log').insert([
                            { card_id: CARD_ID,    staff_id: 'REFERRAL_BONUS',  earned_at: new Date().toISOString() },
                            { card_id: CARD_ID,    staff_id: 'REFERRAL_BONUS',  earned_at: new Date().toISOString() },
                            { card_id: inviter.id, staff_id: 'REFERRAL_REWARD', earned_at: new Date().toISOString() },
                        ]);

                        this.customer.referredByCode = this.friendCodeInput;
                        this.customer.points = newCustomerPoints;
                        this.pointsNeeded = 6 - newCustomerPoints;
                        
                        await supabaseClient.from('system_logs').insert({
                            action_type: 'KOD_POUZIT',
                            card_id: CARD_ID,
                            details: `Použit kód pozvánky ${this.friendCodeInput}. Zákazník získal 2 body, autor kódu 1 bod.`
                        });

                        alert('Kód byl úspěšně uplatněn! Získáváte 2 body.');
                    } else {
                        alert('Chyba při uplatnění kódu: ' + error.message);
                    }
                    this.usingCode = false;
                },

                copyCode(code) {
                    navigator.clipboard.writeText(code);
                    alert('Kód byl zkopírován!');
                },

                async saveEmail() {
                    if (!this.email.includes('@')) return;
                    this.loading = true;
                    const { error } = await supabaseClient
                        .from('cards')
                        .update({ customer_email: this.email, newsletter_consent: this.newsletterConsent })
                        .eq('id', CARD_ID);

                    if (!error) {
                        this.customer.customer_email = this.email;
                        this.customer.newsletter_consent = this.newsletterConsent;
                        alert('Zabezpečeno, děkujeme!');
                        
                        await supabaseClient.from('system_logs').insert({
                            action_type: 'EMAIL_PRIDAN',
                            card_id: CARD_ID,
                            details: `E-mail nastaven na ${this.email}. Newsletter souhlas: ${this.newsletterConsent}`
                        });

                        // Odeslat uvítací e-mail s odkazem
                        const cardLink = window.location.href;
                        const welcomeMessage = `
                            <h2 style="color: #f97316; margin-top:0;">Vítejte ve Stampify! 🎉</h2>
                            <p>Děkujeme za přidání e-mailu k vaší věrnostní kartičce. Odteď už ji nikdy neztratíte!</p>
                            <p>Vaši kartičku s aktuálním stavem bodů najdete vždy na tomto odkazu:</p>
                            <div style="text-align: center; margin: 25px 0;">
                                <a href="${cardLink}" style="background-color: #f97316; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Otevřít moji kartičku</a>
                            </div>
                            <p>Těšíme se na vaši další návštěvu!</p>
                        `;

                        try {
                            await fetch('api_send_mail.php', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    subject: 'Vítejte v našem věrnostním programu! ☕',
                                    message: welcomeMessage,
                                    targetEmails: [this.email],
                                    isHtml: true
                                })
                            });
                        } catch (e) {
                            console.error("Email send failed", e);
                        }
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
