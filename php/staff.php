<?php
require_once 'config.php';
$base_path = get_base_path();
?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Firemní Panel</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
    <!-- Chart.js for stats -->
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <!-- HTML5 Qrcode Scanner -->
    <script src="https://unpkg.com/html5-qrcode"></script>
    <!-- AlpineJS -->
    <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
    <script>
        const SUPABASE_URL = "<?php echo SUPABASE_URL; ?>";
        const SUPABASE_KEY = "<?php echo SUPABASE_KEY; ?>";
    </script>
</head>
<body class="min-h-screen bg-gray-50 pt-10 font-sans" x-data="staffApp()" x-init="initApp()">


    <!-- Hlavní rozhraní panelu -->
    <div class="w-full max-w-4xl mx-auto px-4 flex flex-col items-center">
        <h1 class="text-4xl font-black mb-6 tracking-tight text-gray-800">Firemní Panel</h1>

        <!-- Záložky -->
        <div class="flex space-x-4 mb-8 border-b border-gray-300 w-full max-w-2xl justify-center flex-wrap gap-y-2">
            <button @click="activeTab = 'scanner'"
                :class="activeTab === 'scanner' ? 'border-b-4 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-gray-700'"
                class="pb-2 px-4 text-lg font-semibold transition">
                Pokladna
            </button>
            <button @click="activeTab = 'customers'; fetchCustomers()"
                :class="activeTab === 'customers' ? 'border-b-4 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-gray-700'"
                class="pb-2 px-4 text-lg font-semibold transition">
                Zákazníci
            </button>
            <button @click="activeTab = 'stats'; fetchStats()"
                :class="activeTab === 'stats' ? 'border-b-4 border-blue-500 text-blue-600' : 'text-gray-500 hover:text-gray-700'"
                class="pb-2 px-4 text-lg font-semibold transition">
                Statistiky
            </button>
        </div>

        <!-- Záložka 1: Pokladna -->
        <div x-show="activeTab === 'scanner'" class="w-full max-w-xl">
            <div x-show="feedback" class="text-green-500 mb-4 font-bold text-center" x-text="feedback"></div>
            <div x-show="error" class="text-red-500 mb-4 font-bold text-center" x-text="error"></div>
            
            <div class="flex flex-col items-center gap-6 w-full mb-6">
                <input
                    type="text"
                    x-model="cardId"
                    @keyup.enter="checkCard()"
                    placeholder="Zadejte ID karty"
                    class="w-full max-w-xl py-3 px-4 text-lg border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-center shadow-sm"
                />

                <div class="flex flex-wrap justify-center gap-4 w-full">
                    <button @click="cancel()" class="px-6 py-3 bg-gray-100 hover:bg-gray-200 border border-gray-300 text-gray-700 font-bold rounded-xl transition">
                        Zrušit
                    </button>
                    <button @click="checkCard()" class="px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white font-bold rounded-xl shadow-md transition">
                        Zkontrolovat
                    </button>
                    <button @click="toggleCamera()" class="px-6 py-3 bg-purple-500 hover:bg-purple-600 text-white font-bold rounded-xl shadow-md transition"
                            x-text="showCamera ? 'Vypnout kameru' : 'Zapnout kameru'">
                    </button>
                </div>
            </div>

            <!-- Kamera -->
            <div x-show="showCamera" class="mb-6 w-full rounded overflow-hidden relative border border-gray-200">
                <div id="reader" class="w-full"></div>
            </div>

            <!-- Detail Zákazníka -->
            <div x-show="foundCustomer" class="w-full max-w-md mx-auto mt-8">
                <div :class="foundCustomer && foundCustomer.is_banned ? 'border-red-500 bg-red-50' : (foundCustomer && foundCustomer.points >= 6 ? 'border-purple-200 ring-4 ring-purple-500 shadow-[0_0_40px_rgba(168,85,247,0.6)] bg-purple-50/80' : 'border-purple-200 hover:border-purple-300 hover:shadow-2xl')"
                     class="bg-white p-6 rounded-2xl shadow-xl w-full text-center transition-all duration-300 relative overflow-hidden border">
                    
                    <h2 class="text-2xl font-bold mb-2 text-gray-800 relative z-10" x-text="foundCustomer && (foundCustomer.name || foundCustomer.customer_name)"></h2>
                    
                    <div class="relative z-10 text-xl mb-4 text-gray-600 bg-white/80 py-2 rounded-xl backdrop-blur-sm self-center justify-center flex items-center mx-auto w-max px-4 shadow-sm border border-gray-200">
                        Aktuální body: <span class="font-bold text-black text-2xl ml-2" x-text="foundCustomer && foundCustomer.points"></span>
                    </div>

                    <div x-show="rewardCount > 0" class="relative z-10 text-md font-medium mb-6 text-purple-700 bg-purple-100 py-1.5 px-3 rounded-full flex items-center justify-center mx-auto w-max shadow-sm border border-purple-200"
                         x-text="'🎁 Historicky vybráno odměn: ' + rewardCount">
                    </div>

                    <template x-if="foundCustomer && foundCustomer.is_banned">
                        <div class="mt-4 p-4 bg-red-100 border border-red-400 rounded-xl relative z-10">
                            <div class="flex items-center justify-center gap-2 text-red-700 font-bold text-xl mb-1">
                                ⚠️ TENTO ÚČET JE POZASTAVEN
                            </div>
                            <p class="text-red-600 text-sm">Akce nad účtem jsou blokovány. Zákazník se musí obrátit na podporu.</p>
                        </div>
                    </template>

                    <template x-if="foundCustomer && !foundCustomer.is_banned">
                        <div>
                            <div class="flex gap-2 w-full mb-3 relative z-10">
                                <button @click="addPoint()" :disabled="loading"
                                        class="flex-1 py-4 text-xl font-bold rounded-xl text-white shadow-lg transition bg-green-500 hover:bg-green-600 disabled:bg-gray-400 active:scale-95">
                                    +1 BOD
                                </button>
                                <button @click="removePoint()" :disabled="loading || foundCustomer.points <= 0"
                                        class="w-16 py-4 text-lg font-bold rounded-xl text-gray-500 bg-gray-100 border border-gray-200 hover:bg-gray-200 hover:text-red-500 transition disabled:opacity-50 active:scale-95 flex items-center justify-center"
                                        title="Odebrat přidělený bod (omyl)">
                                    -1
                                </button>
                            </div>

                            <button x-show="foundCustomer.points >= 6" @click="claimReward()" :disabled="loading"
                                    class="w-full relative z-10 py-5 mt-2 text-xl font-black rounded-xl text-white shadow-[0_10px_20px_-10px_rgba(168,85,247,0.7)] transition-all bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 active:scale-95">
                                🎁 VYZVEDNOUT ODMĚNU (-6 bodů)
                            </button>
                        </div>
                    </template>
                </div>
            </div>
        </div>

        <!-- Záložka 2: Zákazníci -->
        <div x-show="activeTab === 'customers'" class="w-full max-w-5xl px-4 mt-4 mb-8" x-cloak>
            <h2 class="text-3xl font-bold mb-6 text-gray-800 text-center border-b pb-4">Seznam zákazníků</h2>
            <div class="mb-6 flex flex-col items-center">
                <input type="text" placeholder="Hledat jméno, e-mail, ID nebo datum" x-model="searchQuery"
                       class="w-full max-w-md px-4 py-3 bg-white border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium" />
            </div>

            <div class="overflow-y-auto overflow-x-auto border rounded-xl max-h-[500px] bg-white">
                <table class="w-full text-left border-collapse relative">
                    <thead>
                        <tr class="bg-gray-100 text-gray-700 uppercase text-sm tracking-wide">
                            <th class="p-4 cursor-pointer sticky top-0 bg-gray-100 z-10 shadow-sm" @click="toggleSort('customer_name')">Jméno <span x-show="sortKey === 'customer_name'" x-text="sortAsc ? '↑' : '↓'"></span></th>
                            <th class="p-4 sticky top-0 bg-gray-100 z-10 shadow-sm">E-mail</th>
                            <th class="p-4 cursor-pointer sticky top-0 bg-gray-100 z-10 shadow-sm" @click="toggleSort('id')">ID karty <span x-show="sortKey === 'id'" x-text="sortAsc ? '↑' : '↓'"></span></th>
                            <th class="p-4 text-center cursor-pointer sticky top-0 bg-gray-100 z-10 shadow-sm" @click="toggleSort('points')">Body <span x-show="sortKey === 'points'" x-text="sortAsc ? '↑' : '↓'"></span></th>
                            <th class="p-4 cursor-pointer sticky top-0 bg-gray-100 z-10 shadow-sm" @click="toggleSort('created_at')">Datum <span x-show="sortKey === 'created_at'" x-text="sortAsc ? '↑' : '↓'"></span></th>
                        </tr>
                    </thead>
                    <tbody>
                        <template x-for="c in filteredCustomers()">
                            <tr class="border-t hover:bg-gray-50 transition">
                                <td class="p-4 font-semibold text-gray-800" x-text="c.name || c.customer_name || 'Neznámý'"></td>
                                <td class="p-4 text-gray-600" x-text="c.email || '—'"></td>
                                <td class="p-4"><span class="font-mono text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded" x-text="c.id"></span></td>
                                <td class="p-4 text-center">
                                    <span class="bg-orange-100 text-orange-800 px-3 py-1 rounded-full font-bold" x-text="c.points"></span>
                                </td>
                                <td class="p-4 text-gray-500 text-sm" x-text="formatDate(c.created_at)"></td>
                            </tr>
                        </template>
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Záložka 3: Statistiky -->
        <div x-show="activeTab === 'stats'" class="w-full max-w-4xl px-4 mt-4 mb-8" x-cloak>
            <h2 class="text-3xl font-bold mb-6 text-center border-b pb-4">Statistiky a Přehledy</h2>
            
            <!-- Ovládací panel filtrů -->
            <div class="bg-white p-4 rounded-xl shadow-sm mb-6 flex flex-col md:flex-row gap-4 items-center justify-between border border-gray-100">
                <div class="flex bg-gray-100 p-1 rounded-lg">
                    <button @click="timeRange = 'today'; renderChart()" :class="timeRange === 'today' ? 'bg-white shadow text-blue-600' : 'text-gray-500'" class="px-4 py-2 rounded-md text-sm font-bold transition">Den</button>
                    <button @click="timeRange = 'week'; renderChart()" :class="timeRange === 'week' ? 'bg-white shadow text-blue-600' : 'text-gray-500'" class="px-4 py-2 rounded-md text-sm font-bold transition">Tento týden</button>
                    <button @click="timeRange = 'month'; renderChart()" :class="timeRange === 'month' ? 'bg-white shadow text-blue-600' : 'text-gray-500'" class="px-4 py-2 rounded-md text-sm font-bold transition">Tento měsíc</button>
                </div>

                <div class="flex items-center gap-3">
                    <button @click="adjustPeriod(-1)"
                            class="p-2 bg-gray-100 hover:bg-gray-200 rounded-xl transition text-gray-600 shadow-sm"
                            title="Předchozí">
                        ◀
                    </button>

                    <div class="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 shadow-sm focus-within:ring-2 focus-within:ring-blue-500 transition min-w-[200px] justify-center relative overflow-hidden">
                        <span>📅</span>
                        <div class="text-sm font-bold text-gray-700 whitespace-nowrap pointer-events-none" x-text="getFormattedRangeLabel()"></div>
                        <input type="date" :value="selectedDate" @change="selectedDate = $event.target.value; renderChart()"
                               class="absolute inset-0 opacity-0 cursor-pointer w-full h-full" />
                    </div>

                    <button @click="adjustPeriod(1)"
                            class="p-2 bg-gray-100 hover:bg-gray-200 rounded-xl transition text-gray-600 shadow-sm"
                            title="Následující">
                        ▶
                    </button>
                </div>
            </div>

            <!-- Moduly statistik -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <!-- Velká bublina s počtem bodů -->
                <div class="bg-white rounded-2xl shadow border-t-4 border-orange-500 h-[340px] flex flex-col justify-center items-center text-center relative overflow-hidden">
                    <div class="text-[7rem] font-black text-orange-600 leading-none drop-shadow-sm mb-4 z-10" x-text="pointsInRange"></div>
                    <p class="text-gray-500 font-bold uppercase tracking-widest text-[12px] z-10 w-full max-w-[200px] leading-relaxed" x-text="getPointsLabel()"></p>
                    
                    <!-- Dekorativní kruhy -->
                    <div class="absolute -bottom-10 -right-10 w-32 h-32 bg-orange-100 rounded-full blur-3xl opacity-50 z-0"></div>
                    <div class="absolute -top-10 -left-10 w-32 h-32 bg-yellow-100 rounded-full blur-3xl opacity-50 z-0"></div>
                </div>

                <!-- Graf -->
                <div class="bg-white p-6 rounded-2xl shadow border-t-4 border-orange-500 h-[340px] flex flex-col overflow-hidden">
                    <h3 class="text-xl font-bold mb-4 text-center text-gray-800">Rozvržení bodů</h3>
                    <div class="flex-1 w-full min-h-0 relative overflow-hidden" x-show="pointsInRange > 0">
                        <canvas id="statsChart"></canvas>
                    </div>
                    <div class="flex-1 flex items-center justify-center text-gray-500 italic" x-show="pointsInRange === 0">
                        Zatím žádná data pro vybrané období
                    </div>
                </div>
            </div>
        </div>
    </div>

    <script>
        function staffApp() {
            let supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
            let qrScanner = null;
            let chartInstance = null;

            return {
                isAuthorized: false,
                activeTab: 'scanner',
                cardId: '',
                foundCustomer: null,
                rewardCount: 0,
                loading: false,
                feedback: '',
                error: '',
                showCamera: false,
                allCustomers: [],
                searchQuery: '',
                sortKey: 'created_at',
                sortAsc: false,
                timeRange: 'today',
                pointsInRange: 0,
                allLogs: [],
                selectedDate: new Date().toISOString().split('T')[0],

                initApp() {
                    this.isAuthorized = true;
                    // Zalogovat přístup
                    supabaseClient.from('system_logs').insert({
                        action_type: 'TERMINAL_OTEVREN',
                        details: 'Barista otevřel obslužný terminál.'
                    }).then();
                },

                async checkCard() {
                    if (!this.cardId.trim()) return;
                    this.error = '';
                    this.foundCustomer = null;
                    const { data, error } = await supabaseClient
                        .from('cards')
                        .select('*')
                        .eq('id', this.cardId.trim())
                        .maybeSingle();

                    if (error || !data) {
                        this.error = 'KARTA NENALEZENA';
                    } else {
                        this.foundCustomer = data;
                        await this.fetchRewardCount(data.id);
                    }
                },

                async fetchRewardCount(id) {
                    const { count } = await supabaseClient
                        .from('points_log')
                        .select('id', { count: 'exact', head: true })
                        .eq('card_id', id)
                        .eq('staff_id', 'REWARD_CLAIMED');
                    this.rewardCount = count || 0;
                },

                async addPoint() {
                    if (!this.foundCustomer) return;
                    this.loading = true;
                    const newPoints = this.foundCustomer.points + 1;

                    const { error } = await supabaseClient
                        .from('cards')
                        .update({ points: newPoints })
                        .eq('id', this.foundCustomer.id);

                    if (!error) {
                        await supabaseClient.from('points_log').insert([{ card_id: this.foundCustomer.id, staff_id: 'ADD_POINT' }]);
                        await supabaseClient.from('system_logs').insert([{ action_type: 'BOD_PRIDAN', card_id: this.foundCustomer.id, details: 'Barista přidal 1 bod.' }]);
                        this.foundCustomer.points = newPoints;
                        this.showFeedback('BOD PŘIPSÁN!');
                    } else {
                        this.error = 'Chyba při připsání bodu.';
                    }
                    this.loading = false;
                },

                async removePoint() {
                    if (!this.foundCustomer || this.foundCustomer.points <= 0) return;
                    if (!confirm('Opravdu chcete zákazníkovi odebrat 1 bod?')) return;
                    this.loading = true;
                    const newPoints = this.foundCustomer.points - 1;

                    const { error } = await supabaseClient
                        .from('cards')
                        .update({ points: newPoints })
                        .eq('id', this.foundCustomer.id);

                    if (!error) {
                        await supabaseClient.from('points_log').insert([{ card_id: this.foundCustomer.id, staff_id: 'REMOVE_POINT' }]);
                        await supabaseClient.from('system_logs').insert([{ action_type: 'BOD_ODEBRAN', card_id: this.foundCustomer.id, details: 'Barista odebral 1 bod.' }]);
                        this.foundCustomer.points = newPoints;
                        this.showFeedback('BOD ODEBRÁN!');
                    } else {
                        this.error = 'Chyba při odebírání bodu.';
                    }
                    this.loading = false;
                },

                async claimReward() {
                    if (!this.foundCustomer || this.foundCustomer.points < 6) return;
                    this.loading = true;
                    const newPoints = this.foundCustomer.points - 6;

                    const { error } = await supabaseClient
                        .from('cards')
                        .update({ points: newPoints })
                        .eq('id', this.foundCustomer.id);

                    if (!error) {
                        await supabaseClient.from('points_log').insert([{ card_id: this.foundCustomer.id, staff_id: 'REWARD_CLAIMED' }]);
                        await supabaseClient.from('system_logs').insert([{ action_type: 'ODMENA_VYDANA', card_id: this.foundCustomer.id, details: 'Zákazník dostal kávu zdarma.' }]);
                        this.foundCustomer.points = newPoints;
                        this.rewardCount++;
                        this.showFeedback('ODMĚNA VYDÁNA!');
                    } else {
                        this.error = 'Chyba při uplatnění odměny.';
                    }
                    this.loading = false;
                },

                showFeedback(msg) {
                    this.feedback = msg;
                    setTimeout(() => { this.feedback = ''; }, 2000);
                },

                cancel() {
                    this.cardId = '';
                    this.foundCustomer = null;
                    this.error = '';
                    this.stopCamera();
                },

                toggleCamera() {
                    this.showCamera = !this.showCamera;
                    if (this.showCamera) {
                        this.$nextTick(() => { this.startCamera(); });
                    } else {
                        this.stopCamera();
                    }
                },

                startCamera() {
                    qrScanner = new Html5Qrcode("reader");
                    qrScanner.start(
                        { facingMode: "environment" },
                        { fps: 10, qrbox: 250 },
                        (decodedText) => {
                            this.cardId = decodedText;
                            this.checkCard();
                            this.stopCamera();
                        },
                        (errorMessage) => {}
                    ).catch((err) => {
                        this.error = 'Kamera nebyla nalezena.';
                        this.showCamera = false;
                    });
                },

                stopCamera() {
                    if (qrScanner) {
                        qrScanner.stop().then(() => {
                            qrScanner = null;
                            this.showCamera = false;
                        }).catch(() => {});
                    }
                },

                async fetchCustomers() {
                    const { data } = await supabaseClient
                        .from('cards')
                        .select('*');
                    if (data) this.allCustomers = data;
                },

                filteredCustomers() {
                    let items = this.allCustomers.filter(c => {
                        const s = this.searchQuery.toLowerCase();
                        const nameMatch = (c.name || c.customer_name || '').toLowerCase().includes(s);
                        const emailMatch = (c.email || '').toLowerCase().includes(s);
                        const idMatch = (c.id || '').toLowerCase().includes(s);
                        const dateMatch = c.created_at ? (() => {
                          const d = new Date(c.created_at);
                          const dateString = `${d.getDate()}.${d.getMonth() + 1}. ${d.getFullYear()} ${d.getHours()}:${d.getMinutes().toString().padStart(2, '0')}`;
                          return dateString.replace(/\s+/g, '').includes(s.replace(/\s+/g, ''));
                        })() : false;
                        return nameMatch || emailMatch || idMatch || dateMatch;
                    });

                    items.sort((a, b) => {
                        let valA = a[this.sortKey];
                        let valB = b[this.sortKey];
                        
                        if (valA === undefined || valA === null) valA = '';
                        if (valB === undefined || valB === null) valB = '';

                        if (typeof valA === 'number' && typeof valB === 'number') {
                            return this.sortAsc ? valA - valB : valB - valA;
                        }

                        valA = String(valA).toLowerCase();
                        valB = String(valB).toLowerCase();
                        if (valA < valB) return this.sortAsc ? -1 : 1;
                        if (valA > valB) return this.sortAsc ? 1 : -1;
                        return 0;
                    });
                    return items;
                },

                toggleSort(key) {
                    if (this.sortKey === key) {
                        this.sortAsc = !this.sortAsc;
                    } else {
                        this.sortKey = key;
                        this.sortAsc = true;
                    }
                },

                formatDate(iso) {
                    if (!iso) return '—';
                    const d = new Date(iso);
                    return d.toLocaleDateString('cs-CZ') + ' ' + d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
                },

                async fetchStats() {
                    const { data } = await supabaseClient
                        .from('points_log')
                        .select('*');
                    if (data) {
                        this.allLogs = data;
                        this.renderChart();
                    }
                },

                getStartAndEndOfRange() {
                    let start = new Date();
                    let end = new Date();
                    const baseDate = this.selectedDate ? new Date(this.selectedDate) : new Date();

                    if (this.timeRange === 'today') {
                        start = new Date(baseDate);
                        start.setHours(0, 0, 0, 0);
                        end = new Date(baseDate);
                        end.setHours(23, 59, 59, 999);
                    } else if (this.timeRange === 'week') {
                        const day = baseDate.getDay() || 7; 
                        start = new Date(baseDate);
                        start.setDate(start.getDate() - (day - 1));
                        start.setHours(0, 0, 0, 0);
                        
                        end = new Date(start);
                        end.setDate(start.getDate() + 6);
                        end.setHours(23, 59, 59, 999);
                    } else if (this.timeRange === 'month') {
                        start = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
                        start.setHours(0, 0, 0, 0);
                        end = new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 0);
                        end.setHours(23, 59, 59, 999);
                    }
                    return { start, end };
                },

                getFormattedRangeLabel() {
                    const { start, end } = this.getStartAndEndOfRange();
                    if (this.timeRange === 'today') {
                        return start.toLocaleDateString('cs-CZ');
                    } else if (this.timeRange === 'week') {
                        return `${start.toLocaleDateString('cs-CZ')} - ${end.toLocaleDateString('cs-CZ')}`;
                    } else {
                        return start.toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric' });
                    }
                },

                getPointsLabel() {
                    const { start, end } = this.getStartAndEndOfRange();
                    if (this.timeRange === 'today') {
                        return this.selectedDate ? `BODŮ ZAPSÁNO (${start.toLocaleDateString('cs-CZ')})` : 'BODŮ DNES';
                    } else if (this.timeRange === 'week') {
                        return this.selectedDate ? `BODŮ ZAPSÁNO (${start.toLocaleDateString('cs-CZ')} - ${end.toLocaleDateString('cs-CZ')})` : 'BODŮ TENTO TÝDEN';
                    } else {
                        return this.selectedDate ? `BODŮ ZAPSÁNO (${start.toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric' })})` : 'BODŮ TENTO MĚSÍC';
                    }
                },

                adjustPeriod(delta) {
                    const { start } = this.getStartAndEndOfRange();
                    const d = new Date(start);

                    if (this.timeRange === 'today') {
                        d.setDate(d.getDate() + delta);
                    } else if (this.timeRange === 'week') {
                        d.setDate(d.getDate() + (delta * 7));
                    } else if (this.timeRange === 'month') {
                        d.setMonth(d.getMonth() + delta);
                    }
                    
                    const year = d.getFullYear();
                    const month = String(d.getMonth() + 1).padStart(2, '0');
                    const day = String(d.getDate()).padStart(2, '0');
                    this.selectedDate = `${year}-${month}-${day}`;
                    this.renderChart();
                },

                renderChart() {
                    const { start: dateStart, end: dateEnd } = this.getStartAndEndOfRange();
                    const isDailyView = this.timeRange === 'today';

                    const dailyStatsMap = {};
                    const hourlyStats = { morning: 0, afternoon: 0, evening: 0 };
                    let count = 0;

                    this.allLogs.forEach(log => {
                        if (log.staff_id !== 'ADD_POINT') return;
                        
                        const d = new Date(log.earned_at || log.created_at);
                        if (isNaN(d.getTime())) return;

                        let isIncluded = false;
                        if (isDailyView) {
                            isIncluded = (d.toLocaleDateString('cs-CZ') === dateStart.toLocaleDateString('cs-CZ'));
                        } else {
                            isIncluded = (d >= dateStart && d <= dateEnd);
                        }

                        if (isIncluded) {
                            count++;
                            
                            const hour = d.getHours();
                            if (hour < 14) hourlyStats.morning++;
                            else if (hour >= 14 && hour < 18) hourlyStats.afternoon++;
                            else hourlyStats.evening++;

                            let dayName = d.toLocaleDateString('cs-CZ', { weekday: 'short' });
                            dayName = dayName.replace('.', '').toLowerCase().trim();
                            
                            const dateKey = this.timeRange === 'week' ? dayName : d.toLocaleDateString('cs-CZ');
                            dailyStatsMap[dateKey] = (dailyStatsMap[dateKey] || 0) + 1;
                        }
                    });

                    // Trigger Alpine DOM update synchronously
                    this.pointsInRange = count;

                    // Execute ChartJS inside nextTick so the canvas is rendered
                    this.$nextTick(() => {
                        const canvas = document.getElementById('statsChart');
                        if (!canvas) return;
                        const ctx = canvas.getContext('2d');
                        if (chartInstance) {
                            chartInstance.destroy();
                        }

                        let labels = [];
                        let datasetData = [];

                        if (isDailyView) {
                            labels = ['10:00 - 14:00 (Dopoledne)', '14:00 - 18:00 (Odpoledne)', '18:00 - 22:00 (Večer)'];
                            datasetData = [hourlyStats.morning, hourlyStats.afternoon, hourlyStats.evening];
                        } else if (this.timeRange === 'week') {
                            labels = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];
                            labels.forEach(day => {
                                datasetData.push(dailyStatsMap[day] || 0);
                            });
                        } else {
                            const daysInMonth = new Date(dateStart.getFullYear(), dateStart.getMonth() + 1, 0).getDate();
                            for (let i = 0; i < daysInMonth; i++) {
                                const date = new Date(dateStart);
                                date.setDate(i + 1);
                                const stringKeyCs = date.toLocaleDateString('cs-CZ');
                                const label = date.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
                                labels.push(label);
                                datasetData.push(dailyStatsMap[stringKeyCs] || 0);
                            }
                        }

                        chartInstance = new Chart(ctx, {
                            type: 'bar',
                            data: {
                                labels: labels,
                                datasets: [{
                                    label: 'Připsané body',
                                    data: datasetData,
                                    backgroundColor: '#f97316',
                                    borderRadius: 6
                                }]
                            },
                            options: {
                                responsive: true,
                                maintainAspectRatio: false,
                                scales: {
                                    y: {
                                        beginAtZero: true,
                                        ticks: { stepSize: 1 }
                                    }
                                }
                            }
                        });
                    });
                }
            };
        }
    </script>
</body>
</html>
