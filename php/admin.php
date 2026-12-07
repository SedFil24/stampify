<?php
require_once 'config.php';
$base_path = get_base_path();
?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Administrace podniku</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
    <!-- Chart.js -->
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <!-- AlpineJS -->
    <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.x.x/dist/cdn.min.js"></script>
    <script>
        const SUPABASE_URL = "<?php echo SUPABASE_URL; ?>";
        const SUPABASE_KEY = "<?php echo SUPABASE_KEY; ?>";
    </script>
</head>
<body class="min-h-screen bg-gray-50 text-gray-800 p-8 pb-32 font-sans" x-data="adminApp()" x-init="initApp()">


    <!-- Administrace -->
    <div class="max-w-4xl mx-auto">
        <div class="flex items-center mb-8 gap-4 justify-between">
            <h1 class="text-4xl font-extrabold tracking-tight text-gray-800">Přehled podniku</h1>
        </div>

        <!-- Rychlý přehled -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div class="bg-white p-6 rounded-2xl shadow-sm text-center border border-gray-100">
                <span class="text-gray-500 text-sm uppercase font-bold tracking-wider">Celkem Zákazníků</span>
                <div class="text-4xl font-black text-gray-800 mt-2" x-text="totalCustomers"></div>
            </div>
            <div class="bg-white p-6 rounded-2xl shadow-sm text-center border border-gray-100">
                <span class="text-gray-500 text-sm uppercase font-bold tracking-wider">Rozdané Odměny</span>
                <div class="text-4xl font-black text-green-600 mt-2" x-text="totalRewards"></div>
            </div>
        </div>

        <!-- Ovládací panel filtrů pro Graf -->
        <div class="bg-white p-4 rounded-xl shadow-sm mb-6 flex flex-col md:flex-row gap-4 items-center justify-between border border-gray-100">
            <div class="flex bg-gray-100 p-1 rounded-lg">
                <button @click="timeRange = 'today'; renderChart()"
                        :class="timeRange === 'today' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'"
                        class="px-4 py-2 rounded-md text-sm font-bold transition">
                    Den
                </button>
                <button @click="timeRange = 'week'; renderChart()"
                        :class="timeRange === 'week' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'"
                        class="px-4 py-2 rounded-md text-sm font-bold transition">
                    Tento týden
                </button>
                <button @click="timeRange = 'month'; renderChart()"
                        :class="timeRange === 'month' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'"
                        class="px-4 py-2 rounded-md text-sm font-bold transition">
                    Tento měsíc
                </button>
            </div>

            <!-- Navigace v čase a Kalendář -->
            <div class="flex items-center gap-3">
                <button @click="adjustPeriod(-1)"
                        class="p-2 bg-gray-100 hover:bg-gray-200 rounded-xl transition text-gray-600 shadow-sm"
                        title="Předchozí">
                    ◀
                </button>

                <div class="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 shadow-sm focus-within:ring-2 focus-within:ring-blue-500 transition min-w-[200px] justify-center relative overflow-hidden">
                    <span class="text-gray-400">📅</span>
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

        <!-- Graf aktivity -->
        <div class="bg-white p-6 rounded-2xl shadow mb-8 border border-gray-100">
            <h3 class="text-xl font-bold flex items-center gap-2 mb-6 text-gray-800">📊 Vývoj aktivity</h3>
            <div class="h-64 relative">
                <canvas id="activityChart"></canvas>
            </div>
        </div>

        <!-- Ztracení zákazníci a podezřelá aktivita -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
            <!-- Modul 1: Ztracení zákazníci -->
            <div class="bg-white p-6 rounded-2xl shadow border-t-4 border-red-500">
                <h3 class="text-xl font-bold text-red-600 mb-2">👥 Ztracení zákazníci</h3>
                <p class="text-gray-600 mb-6 text-sm">Zákazníci s alespoň 1 bodem, kteří u vás nebyli více než 14 dní.</p>
                <div class="space-y-3 max-h-[250px] overflow-y-auto pr-1">
                    <template x-for="c in lostCustomers">
                        <div class="border p-3 rounded-xl flex items-center justify-between bg-white text-sm">
                            <div>
                                <div class="font-bold text-gray-800" x-text="c.name || c.customer_name || 'Karta ' + c.id"></div>
                                <div class="text-xs text-gray-500 font-medium" x-text="'Naposledy: ' + formatDateShort(c.lastActivity)"></div>
                            </div>
                            <div class="text-xs text-red-500 font-bold bg-red-50 px-2.5 py-1 rounded-lg border border-red-100" x-text="c.points + ' / 6 bodů'"></div>
                        </div>
                    </template>
                    <div x-show="lostCustomers.length === 0" class="text-gray-400 italic text-center py-4">Žádní ztracení zákazníci.</div>
                </div>
            </div>

            <!-- Modul 2: Podezřelá aktivita -->
            <div class="bg-white p-6 rounded-2xl shadow border-t-4 border-yellow-500">
                <h3 class="text-xl font-bold text-yellow-600 mb-2">⚠️ Podezřelá aktivita</h3>
                <p class="text-gray-600 mb-6 text-sm">Zákazníci, kteří získali více než 3 body během jednoho dne.</p>
                <div class="space-y-3 max-h-[250px] overflow-y-auto pr-1">
                    <template x-for="act in suspiciousActivities">
                        <div class="border p-3 rounded-xl flex items-center justify-between bg-white text-sm">
                            <div>
                                <div class="font-bold text-gray-800" x-text="act.name + ' (' + act.card_id + ')'"></div>
                                <div class="text-xs text-gray-500 font-medium" x-text="'Datum: ' + act.date"></div>
                            </div>
                            <div class="text-xs text-red-600 font-bold bg-red-50 px-2.5 py-1 rounded-lg border border-red-100" x-text="act.count + ' bodů za den'"></div>
                        </div>
                    </template>
                    <div x-show="suspiciousActivities.length === 0" class="text-gray-400 italic text-center py-4">Vše vypadá v pořádku.</div>
                </div>
            </div>
        </div>
        <!-- Systémové záznamy (Logy) -->
        <div class="bg-white p-6 rounded-2xl shadow mb-8 border border-gray-100">
            <div class="flex justify-between items-center mb-6">
                <h3 class="text-xl font-bold flex items-center gap-2 text-gray-800">📜 Systémový deník (Log)</h3>
                <button @click="fetchLogs()" class="text-sm font-bold text-blue-600 hover:underline">Aktualizovat</button>
            </div>
            <div class="overflow-y-auto border rounded-xl max-h-[300px] bg-gray-50">
                <table class="w-full text-left text-sm">
                    <thead>
                        <tr class="bg-gray-100 text-gray-700 sticky top-0 shadow-sm">
                            <th class="p-3 font-semibold">Čas</th>
                            <th class="p-3 font-semibold">Akce</th>
                            <th class="p-3 font-semibold">Zákazník (Karta)</th>
                            <th class="p-3 font-semibold w-1/2">Detail</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-gray-200 bg-white">
                        <template x-for="log in systemLogs">
                            <tr class="hover:bg-gray-50 transition">
                                <td class="p-3 text-xs text-gray-500 whitespace-nowrap" x-text="formatDate(log.created_at)"></td>
                                <td class="p-3 font-bold text-gray-700 text-xs">
                                    <span class="px-2 py-1 bg-gray-100 rounded-md border border-gray-200" x-text="log.action_type"></span>
                                </td>
                                <td class="p-3 font-mono text-xs text-blue-600" x-text="log.card_id || '—'"></td>
                                <td class="p-3 text-gray-600 text-xs" x-text="log.details"></td>
                            </tr>
                        </template>
                        <tr x-show="systemLogs.length === 0">
                            <td colspan="4" class="p-6 text-center text-gray-400 italic">Deník je prázdný.</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Seznam zákazníků -->
        <div class="bg-white p-6 rounded-2xl shadow mt-8 border border-gray-100">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
                <h3 class="text-xl font-bold text-gray-800">
                    📋 Seznam zákazníků <span class="text-gray-500 text-sm font-medium ml-1" x-text="'(celkem: ' + totalCustomers + ')'"></span>
                </h3>
                <input type="text" placeholder="Hledat (jméno, ID)..." x-model="searchQuery"
                       class="px-4 py-2 border rounded-xl text-sm w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>

            <div class="overflow-y-auto overflow-x-auto border rounded-xl max-h-[500px]">
                <table class="w-full text-left border-collapse text-sm">
                    <thead>
                        <tr class="bg-gray-100 text-gray-700">
                            <th class="p-3 border-b cursor-pointer" @click="toggleSort('created_at')">Datum <span x-show="sortKey === 'created_at'" x-text="sortAsc ? '↑' : '↓'"></span></th>
                            <th class="p-3 border-b cursor-pointer" @click="toggleSort('customer_name')">Jméno <span x-show="sortKey === 'customer_name'" x-text="sortAsc ? '↑' : '↓'"></span></th>
                            <th class="p-3 border-b">ID karty</th>
                            <th class="p-3 border-b text-center cursor-pointer" @click="toggleSort('points')">Body <span x-show="sortKey === 'points'" x-text="sortAsc ? '↑' : '↓'"></span></th>
                            <th class="p-3 border-b text-center">Status</th>
                            <th class="p-3 border-b text-center">Akce</th>
                        </tr>
                    </thead>
                    <tbody>
                        <template x-for="c in filteredCustomers()">
                            <tr class="hover:bg-gray-50 transition border-b border-gray-100" :class="c.is_banned ? 'bg-gray-50 text-gray-400' : ''">
                                <td class="p-3" x-text="formatDateShort(c.created_at)"></td>
                                <td class="p-3 font-semibold">
                                    <button @click="openCustomer(c)" class="text-left hover:text-orange-600 hover:underline transition font-semibold" x-text="c.name || c.customer_name || '—'"></button>
                                </td>
                                <td class="p-3"><span class="font-mono text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded" x-text="c.id"></span></td>
                                <td class="p-3 text-center font-bold" x-text="c.points"></td>
                                <td class="p-3 text-center">
                                    <span :class="c.is_banned ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'"
                                          class="font-bold px-2 py-0.5 rounded text-xs"
                                          x-text="c.is_banned ? 'Blokován' : 'Aktivní'"></span>
                                </td>
                                <td class="p-3 text-center">
                                    <div class="flex justify-center gap-2">
                                        <button @click="toggleBan(c.id, c.is_banned)" 
                                                :class="c.is_banned ? 'bg-green-500 hover:bg-green-600' : 'bg-gray-200 hover:bg-gray-300 text-gray-700'"
                                                class="px-2 py-1 rounded text-xs font-bold text-white transition">
                                            <span x-text="c.is_banned ? 'Odblokovat' : 'Blokovat'"></span>
                                        </button>
                                        <button @click="deleteCustomer(c.id)" class="px-2 py-1 rounded text-xs font-bold text-white bg-red-500 hover:bg-red-600 transition">
                                            Smazat
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        </template>
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Hromadný newsletter -->
        <div class="bg-white p-6 rounded-2xl shadow mt-8 border border-gray-100">
            <h3 class="text-xl font-bold mb-4">📢 Hromadný e-mail</h3>
            <div class="space-y-4">
                <div>
                    <label class="block text-gray-700 font-bold mb-2 text-sm">Cílová skupina</label>
                    <select x-model="newsletterTarget" class="w-full p-3 border rounded-xl bg-gray-50 text-gray-800 font-medium">
                        <option value="all">Všichni zákazníci s e-mailem</option>
                        <option value="almost_reward">Krok od odměny (přesně 5 bodů)</option>
                    </select>
                </div>
                <div>
                    <label class="block text-gray-700 font-bold mb-2 text-sm">Předmět</label>
                    <input type="text" x-model="newsletterSubject" placeholder="Předmět zprávy" class="w-full p-3 border rounded-xl" />
                </div>
                <div>
                    <label class="block text-gray-700 font-bold mb-2 text-sm">Obsah e-mailu</label>
                    <textarea x-model="newsletterMessage" placeholder="Zde napište text newsletteru..." class="w-full p-3 border rounded-xl h-32"></textarea>
                </div>
                <button @click="sendNewsletter()" :disabled="sendingMail"
                        class="py-3 px-6 rounded-xl text-white font-bold transition bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300">
                    <span x-text="sendingMail ? 'Odesílám...' : 'Odeslat newsletter 🚀'"></span>
                </button>
            </div>

            <!-- Historie odeslaných e-mailů -->
            <div class="mt-8 border-t pt-6 border-gray-100">
                <h3 class="text-lg font-bold mb-4 text-gray-800">Historie odeslaných e-mailů</h3>
                <div class="overflow-y-auto border rounded-xl max-h-[300px]">
                    <table class="w-full text-left border-collapse text-sm">
                        <thead>
                            <tr class="bg-gray-100 text-gray-700">
                                <th class="p-3 border-b">Datum</th>
                                <th class="p-3 border-b">Předmět</th>
                                <th class="p-3 border-b text-center">Příjemců</th>
                                <th class="p-3 border-b text-center">Detail</th>
                            </tr>
                        </thead>
                        <tbody>
                            <template x-for="item in newsletterHistory">
                                <tr class="border-b hover:bg-gray-50 transition">
                                    <td class="p-3 text-gray-600 whitespace-nowrap" x-text="formatDate(item.sent_at || item.created_at)"></td>
                                    <td class="p-3 font-semibold text-gray-800" x-text="item.subject"></td>
                                    <td class="p-3 text-center font-bold text-gray-700" x-text="item.recipients ? item.recipients.length : 0"></td>
                                    <td class="p-3 text-center">
                                        <button @click="selectedNewsletter = item"
                                                class="px-3 py-1.5 bg-blue-100 text-blue-700 text-xs font-bold rounded-lg hover:bg-blue-200 transition">
                                            Zobrazit
                                        </button>
                                    </td>
                                </tr>
                            </template>
                            <tr x-show="newsletterHistory.length === 0">
                                <td colspan="4" class="p-6 text-center text-gray-500">Zatím nebyl odeslán žádný newsletter.</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal: Detail zákazníka -->
    <div x-show="selectedCustomer" x-cloak
         class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
         @click.self="selectedCustomer = null">
        <div class="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto" x-show="selectedCustomer" x-transition>
            <template x-if="selectedCustomer">
            <div class="p-8">
                <!-- Hlavicka -->
                <div class="flex justify-between items-start mb-6">
                    <div>
                        <h2 class="text-2xl font-black text-gray-800" x-text="selectedCustomer.name || selectedCustomer.customer_name"></h2>
                        <p class="text-gray-400 text-sm mt-1">ID karty: <span class="font-mono bg-gray-100 px-2 py-0.5 rounded" x-text="selectedCustomer.id"></span></p>
                        <p class="text-gray-400 text-sm" x-show="selectedCustomer.customer_email">📧 <span x-text="selectedCustomer.customer_email"></span></p>
                        <p class="text-gray-400 text-sm">📅 Registrace: <span x-text="formatDateShort(selectedCustomer.created_at)"></span></p>
                    </div>
                    <button @click="selectedCustomer = null" class="text-gray-400 hover:text-gray-700 text-2xl font-bold">✕</button>
                </div>

                <!-- Body - vizualni kartička -->
                <div class="bg-orange-50 border border-orange-200 rounded-2xl p-5 mb-6">
                    <p class="text-sm font-semibold text-orange-500 uppercase tracking-wider mb-3">Aktuální body</p>
                    <div class="flex gap-2 mb-2">
                        <template x-for="i in 5">
                            <div :class="i <= selectedCustomer.points ? 'bg-orange-500' : 'bg-gray-200'"
                                 class="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-lg transition-all">
                                <span x-text="i <= selectedCustomer.points ? '★' : ''"></span>
                            </div>
                        </template>
                    </div>
                    <p class="text-orange-700 font-bold text-lg"><span x-text="selectedCustomer.points"></span> / 5 bodů</p>
                </div>

                <!-- Statistiky -->
                <div class="grid grid-cols-2 gap-3 mb-6">
                    <div class="bg-gray-50 rounded-xl p-3 text-center">
                        <p class="text-2xl font-black text-gray-800" x-text="customerStats.visits"></p>
                        <p class="text-xs text-gray-500 mt-1">Návštěv celkem</p>
                    </div>
                    <div class="bg-green-50 rounded-xl p-3 text-center">
                        <p class="text-2xl font-black text-green-600" x-text="customerStats.rewards"></p>
                        <p class="text-xs text-gray-500 mt-1">Odměn vyplaceno</p>
                    </div>
                </div>

                <!-- Posledni navsteva -->
                <div class="mb-4">
                    <p class="text-xs text-gray-400 uppercase font-semibold mb-1">Poslední návštěva</p>
                    <p class="font-semibold text-gray-700" x-text="customerStats.lastVisit || 'Žádná aktivita'"></p>
                </div>

                <!-- Historie bodu -->
                <div class="mb-4">
                    <p class="text-xs text-gray-400 uppercase font-semibold mb-2">Historie bodů</p>
                    <div class="space-y-1 max-h-48 overflow-y-auto pr-1">
                        <template x-for="log in customerStats.history">
                            <div class="flex justify-between items-center py-1.5 px-3 rounded-lg"
                                 :class="log.staff_id === 'REWARD_CLAIMED' ? 'bg-green-50' : 'bg-gray-50'">
                                <span :class="log.staff_id === 'REWARD_CLAIMED' ? 'text-green-600 font-bold' : log.staff_id === 'REFERRAL_BONUS' ? 'text-blue-600 font-semibold' : log.staff_id === 'REFERRAL_REWARD' ? 'text-purple-600 font-semibold' : 'text-gray-600'">
                                    <span x-text="log.staff_id === 'REWARD_CLAIMED' ? '🎁 Odměna vyzvednuta' : log.staff_id === 'REFERRAL_BONUS' ? '🤝 Bod z pozvání kamaráda' : log.staff_id === 'REFERRAL_REWARD' ? '⭐ Bonus za pozvání' : '⭐ Bod přidán'"></span>
                                </span>
                                <span class="text-xs text-gray-400 ml-2 shrink-0" x-text="formatDate(log.earned_at || log.created_at)"></span>
                            </div>
                        </template>
                        <div x-show="customerStats.history.length === 0" class="text-gray-400 italic text-sm text-center py-4">Žádná aktivita.</div>
                    </div>
                </div>

                <!-- Pozvani kamaradi -->
                <div class="border-t border-gray-100 pt-4">
                    <p class="text-xs text-gray-400 uppercase font-semibold mb-2">👥 Pozvání kamarádi</p>
                    <div x-show="customerStats.referredBy">
                        <p class="text-sm text-gray-500 mb-2">Byl pozván zákazníkem: <span class="font-mono bg-gray-100 px-2 py-0.5 rounded text-gray-700 font-bold" x-text="customerStats.referredBy"></span></p>
                    </div>
                    <div x-show="customerStats.referrals.length > 0">
                        <p class="text-sm text-gray-500 mb-1">Jeho kód použili (<span x-text="customerStats.referrals.length"></span>):</p>
                        <div class="flex flex-wrap gap-2">
                            <template x-for="rid in customerStats.referrals">
                                <span class="font-mono text-xs bg-blue-50 text-blue-700 border border-blue-100 px-2 py-1 rounded-lg" x-text="rid"></span>
                            </template>
                        </div>
                    </div>
                    <div x-show="!customerStats.referredBy && customerStats.referrals.length === 0" class="text-gray-400 italic text-sm">Žádná pozvání.</div>
                </div>
            </div>
            </template>
        </div>
    </div>

    <!-- Modal pro náhled newsletteru -->
    <div x-show="selectedNewsletter" x-cloak class="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 relative">
            <button @click="selectedNewsletter = null"
                    class="absolute top-4 right-4 text-gray-400 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-full w-8 h-8 flex items-center justify-center transition">
                ✕
            </button>
            <h2 class="text-2xl font-bold mb-1" x-text="selectedNewsletter && selectedNewsletter.subject"></h2>
            <p class="text-xs text-gray-400 mb-6" x-text="'Odesláno: ' + (selectedNewsletter && formatDate(selectedNewsletter.sent_at || selectedNewsletter.created_at))"></p>
            
            <div class="bg-gray-50 p-4 rounded-xl border border-gray-100 text-sm leading-relaxed mb-6 max-h-[40vh] overflow-y-auto whitespace-pre-line"
                 x-text="selectedNewsletter && selectedNewsletter.content"></div>

            <h4 class="font-bold text-xs uppercase tracking-wider text-gray-400 mb-2">Příjemci</h4>
            <div class="max-h-[150px] overflow-y-auto border rounded-xl p-3 bg-white text-xs text-gray-600 flex flex-wrap gap-1.5">
                <template x-for="email in (selectedNewsletter && selectedNewsletter.recipients ? selectedNewsletter.recipients : [])">
                    <span class="bg-gray-100 px-2 py-1 rounded border" x-text="email"></span>
                </template>
            </div>
        </div>
    </div>

    <script>
        function adminApp() {
            let supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
            let chartInstance = null;

            return {
                isAuthorized: false,
                totalCustomers: 0,
                totalRewards: 0,
                customers: [],
                logs: [],
                lostCustomers: [],
                suspiciousActivities: [],
                searchQuery: '',
                sortKey: 'created_at',
                sortAsc: false,
                newsletterTarget: 'all',
                newsletterSubject: '',
                newsletterMessage: '',
                sendingMail: false,
                newsletterHistory: [],
                systemLogs: [],
                selectedNewsletter: null,
                selectedCustomer: null,
                customerStats: { totalPoints: 0, rewards: 0, visits: 0, lastVisit: null, history: [] },
                timeRange: 'week',
                selectedDate: new Date().toISOString().split('T')[0],

                initApp() {
                    this.isAuthorized = true;
                    this.fetchData();
                    this.fetchLogs();
                    
                    // Zalogovat otevření
                    supabaseClient.from('system_logs').insert({
                        action_type: 'ADMIN_OTEVREN',
                        details: 'Administrátor otevřel ovládací panel.'
                    }).then(() => this.fetchLogs());
                },
                
                async fetchLogs() {
                    const { data } = await supabaseClient.from('system_logs').select('*').order('created_at', { ascending: false }).limit(50);
                    this.systemLogs = data || [];
                },

                openCustomer(c) {
                    this.selectedCustomer = c;
                    const cLogs = this.logs
                        .filter(l => l.card_id === c.id)
                        .sort((a, b) => new Date(b.earned_at || b.created_at) - new Date(a.earned_at || a.created_at));
                    const rewards = cLogs.filter(l => l.staff_id === 'REWARD_CLAIMED').length;
                    const visits = cLogs.filter(l => l.staff_id !== 'REWARD_CLAIMED').length;
                    const lastLog = cLogs.find(l => l.staff_id !== 'REWARD_CLAIMED');
                    // Referrals: kdo pouzil jejich kod
                    const referrals = this.customers
                        .filter(x => x.referredByCode && c.inviteCode && x.referredByCode === c.inviteCode)
                        .map(x => x.id);
                    // Kdo pozval tohoto zakaznika
                    const referrer = c.referredByCode
                        ? (this.customers.find(x => x.inviteCode === c.referredByCode)?.id || c.referredByCode)
                        : null;
                    this.customerStats = {
                        totalPoints: visits,
                        rewards,
                        visits,
                        lastVisit: lastLog ? this.formatDate(lastLog.earned_at || lastLog.created_at) : null,
                        history: cLogs,
                        referrals,
                        referredBy: referrer
                    };
                },

                async fetchData() {
                    const { count: customerCount } = await supabaseClient.from('cards').select('*', { count: 'exact', head: true });
                    const { count: rewardCount } = await supabaseClient.from('points_log').select('*', { count: 'exact', head: true }).eq('staff_id', 'REWARD_CLAIMED');
                    this.totalCustomers = customerCount || 0;
                    this.totalRewards = rewardCount || 0;

                    const { data: customersData } = await supabaseClient.from('cards').select('*');
                    const { data: logsData } = await supabaseClient.from('points_log').select('*');
                    const { data: newsletterData } = await supabaseClient.from('newsletter_history').select('*').order('sent_at', { ascending: false });

                    this.customers = customersData || [];
                    this.logs = logsData || [];
                    this.newsletterHistory = newsletterData || [];

                    this.processStats();
                    this.renderChart();
                },

                processStats() {
                    const fourteenDaysAgo = new Date();
                    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

                    this.lostCustomers = this.customers.filter(c => {
                        if (c.points === 0 || c.points >= 6) return false;
                        
                        const userLogs = this.logs.filter(l => l.card_id === c.id);
                        let lastActivity = new Date(c.created_at);
                        if (userLogs.length > 0) {
                            userLogs.sort((a,b) => new Date(b.created_at || b.earned_at).getTime() - new Date(a.created_at || a.earned_at).getTime());
                            const lastL = userLogs[0];
                            lastActivity = new Date(lastL.earned_at || lastL.created_at);
                        }
                        c.lastActivity = lastActivity;
                        return lastActivity < fourteenDaysAgo;
                    });

                    const addLogs = this.logs.filter(l => l.staff_id === 'ADD_POINT');
                    const activityMap = {};

                    addLogs.forEach(log => {
                        const logDate = new Date(log.earned_at || log.created_at);
                        if (isNaN(logDate.getTime())) return;
                        
                        const dateStr = logDate.toLocaleDateString('en-CA');
                        const key = `${log.card_id}_${dateStr}`;
                        if (!activityMap[key]) {
                            const parts = dateStr.split('-');
                            const czechDate = parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : dateStr;
                            activityMap[key] = { count: 0, date: czechDate, card_id: log.card_id };
                        }
                        activityMap[key].count++;
                    });

                    this.suspiciousActivities = Object.values(activityMap)
                        .filter(act => act.count > 3)
                        .map(act => {
                            const c = this.customers.find(user => user.id === act.card_id);
                            act.name = c ? (c.customer_name || 'Neznámý') : 'Neznámý';
                            return act;
                        });
                },

                filteredCustomers() {
                    let items = this.customers.filter(c => {
                        const s = this.searchQuery.toLowerCase();
                        return (c.customer_name || '').toLowerCase().includes(s) || c.id.includes(s);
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

                formatDateShort(iso) {
                    if (!iso) return '—';
                    const d = new Date(iso);
                    return d.toLocaleDateString('cs-CZ');
                },

                formatDate(iso) {
                    if (!iso) return '—';
                    const d = new Date(iso);
                    return d.toLocaleDateString('cs-CZ') + ' ' + d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
                },

                async toggleBan(id, isBanned) {
                    const confirmMsg = isBanned ? 'Opravdu chcete ODBLOKOVAT tohoto zákazníka?' : 'Opravdu chcete ZABLOKOVAT tohoto zákazníka?';
                    if (!confirm(confirmMsg)) return;

                    const { error } = await supabaseClient
                        .from('cards')
                        .update({ is_banned: !isBanned })
                        .eq('id', id);

                    if (!error) {
                        const c = this.customers.find(user => user.id === id);
                        if (c) c.is_banned = !isBanned;
                        
                        await supabaseClient.from('system_logs').insert({
                            action_type: !isBanned ? 'ZAKAZNIK_ZABLOKOVAN' : 'ZAKAZNIK_ODBLOKOVAN',
                            card_id: id,
                            details: `Status zákazníka (ID: ${id}) změněn na ${!isBanned ? 'Zablokován' : 'Aktivní'}.`
                        });
                    }
                },

                async deleteCustomer(id) {
                    if (!confirm('Opravdu chcete TRVALE SMAZAT tohoto zákazníka a všechny jeho body?')) return;

                    const { error } = await supabaseClient
                        .from('cards')
                        .delete()
                        .eq('id', id);

                    if (!error) {
                        this.customers = this.customers.filter(user => user.id !== id);
                        this.totalCustomers--;
                        this.processStats();
                        
                        await supabaseClient.from('system_logs').insert({
                            action_type: 'ZAKAZNIK_SMAZAN',
                            card_id: id,
                            details: `Zákazník (ID: ${id}) byl trvale smazán z databáze.`
                        });
                    } else {
                        alert('Chyba při mazání: ' + error.message);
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

                async sendNewsletter() {
                    if (!this.newsletterSubject.trim() || !this.newsletterMessage.trim()) {
                        alert('Vyplňte prosím předmět i zprávu.');
                        return;
                    }

                    let recipients = [];
                    let confirmText = '';

                    if (this.newsletterTarget === 'almost_reward') {
                        const targets = this.customers.filter(c => c.points === 5 && c.customer_email && c.newsletter_consent !== false);
                        recipients = targets.map(c => c.customer_email);
                        confirmText = `Opravdu chcete odeslat tento e-mail ${recipients.length} zákazníkům, kterým chybí 1 bod do odměny?`;
                    } else {
                        recipients = this.customers.filter(c => c.customer_email && c.newsletter_consent !== false).map(c => c.customer_email);
                        confirmText = `Opravdu chcete odeslat hromadný e-mail všem odběratelům (${recipients.length} adres)?`;
                    }

                    if (recipients.length === 0) {
                        alert('Nenalezeni žádní zákazníci s e-mailem a souhlasem v této skupině.');
                        return;
                    }

                    if (!confirm(confirmText)) return;

                    this.sendingMail = true;

                    try {
                        const response = await fetch('api_send_mail.php', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                subject: this.newsletterSubject,
                                message: this.newsletterMessage,
                                targetEmails: recipients
                            })
                        });

                        const resText = await response.text();
                        let resData = {};
                        try {
                            resData = JSON.parse(resText);
                        } catch(e) {
                            console.error("Failed to parse JSON response: ", resText);
                            alert("Chyba při odesílání. Odpověď ze serveru:\n\n" + resText);
                            throw new Error("Neplatná odpověď serveru.");
                        }

                        if (resData.success || resData.sentCount > 0) {
                            alert('E-maily úspěšně odeslány (' + resData.sentCount + ' adres).');
                            
                            // Safe insertion
                            const recipientsToLog = Array.isArray(resData.recipients) ? resData.recipients : recipients;
                            await supabaseClient.from('newsletter_history').insert([{
                                subject: this.newsletterSubject,
                                content: this.newsletterMessage,
                                recipients: recipientsToLog
                            }]);

                            const { data: newHistory } = await supabaseClient.from('newsletter_history').select('*').order('sent_at', { ascending: false });
                            if (newHistory) this.newsletterHistory = newHistory;

                            await supabaseClient.from('system_logs').insert({
                                action_type: 'NEWSLETTER_ODESLAN',
                                details: `Odeslán hromadný e-mail '${this.newsletterSubject}' pro ${resData.sentCount} příjemců.`
                            });

                            this.newsletterSubject = '';
                            this.newsletterMessage = '';
                        } else {
                            alert('Chyba při odesílání: ' + (resData.error || 'Neznámá chyba'));
                        }
                    } catch (e) {
                        console.error("Detailed Error in sendNewsletter:", e);
                        alert('Chyba při odesílání: ' + e.message);
                    } finally {
                        this.sendingMail = false;
                    }
                },

                renderChart() {
                    const { start: dateStart, end: dateEnd } = this.getStartAndEndOfRange();
                    const isDailyView = this.timeRange === 'today';

                    const dailyStatsMap = {};
                    const hourlyStats = { morning: 0, afternoon: 0, evening: 0 };
                    let count = 0;

                    this.logs.forEach(log => {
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
                        const ctx = document.getElementById('activityChart').getContext('2d');
                        if (chartInstance) chartInstance.destroy();

                        let labels = [];
                        let pointsData = [];
                        let rewardsData = [];

                        if (isDailyView) {
                            labels = ['Do 14:00', '14 - 18', 'Od 18:00'];
                            pointsData = [hourlyStats.morning, hourlyStats.afternoon, hourlyStats.evening];
                            rewardsData = [0, 0, 0]; 
                        } else if (this.timeRange === 'week') {
                            labels = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];
                            labels.forEach(day => {
                                pointsData.push(dailyStatsMap[day] || 0);
                                rewardsData.push(0);
                            });
                        } else {
                            const daysInMonth = new Date(dateStart.getFullYear(), dateStart.getMonth() + 1, 0).getDate();
                            for (let i = 0; i < daysInMonth; i++) {
                                const date = new Date(dateStart);
                                date.setDate(i + 1);
                                const stringKeyCs = date.toLocaleDateString('cs-CZ');
                                const label = date.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
                                labels.push(label);
                                pointsData.push(dailyStatsMap[stringKeyCs] || 0);
                                rewardsData.push(0);
                            }
                        }

                        chartInstance = new Chart(ctx, {
                            type: 'bar',
                            data: {
                                labels: labels,
                                datasets: [
                                    {
                                        label: 'Připsané body',
                                        data: pointsData,
                                        backgroundColor: '#3b82f6',
                                        borderRadius: 4,
                                        stack: 'Stack 0'
                                    }
                                ]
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
