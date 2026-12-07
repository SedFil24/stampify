<?php require_once 'config.php'; 
$base_path = get_base_path();
?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Nová věrnostní karta</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
    <script>
        const SUPABASE_URL = "<?php echo SUPABASE_URL; ?>";
        const SUPABASE_KEY = "<?php echo SUPABASE_KEY; ?>";
    </script>
</head>
<body class="min-h-screen flex flex-col items-center justify-center p-4 bg-gray-50 font-sans">
    <div class="bg-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.05)] rounded-[2rem] p-10 border border-gray-100/50 flex flex-col items-center max-w-md mx-auto w-full mt-4">
        <h1 class="text-3xl font-bold mb-8 text-gray-800 tracking-tight text-center">
            Nová věrnostní karta
        </h1>
        
        <!-- Pot pro roboty -->
        <input 
            type="text" 
            id="honeypot" 
            name="honeypot" 
            style="display: none;" 
            tabindex="-1" 
            autocomplete="off" 
        />

        <div class="w-full mb-6">
            <input
                id="nameInput"
                type="text"
                placeholder="Tvoje jméno (nebo přezdívka)"
                class="w-full px-5 py-4 bg-gray-50 border-none ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-600 rounded-xl transition text-lg text-gray-800 placeholder-gray-400"
            />
        </div>
        
        <div class="w-full flex items-start mb-10 text-left bg-gray-50 p-5 rounded-xl">
            <input
                type="checkbox"
                id="gdpr"
                class="mt-1 w-5 h-5 text-orange-600 rounded border-gray-300 focus:ring-orange-500 mr-3 flex-shrink-0 cursor-pointer"
            />
            <label for="gdpr" class="text-sm text-gray-600 font-medium cursor-pointer leading-relaxed">
                Souhlasím se <a href="gdpr.php" target="_blank" class="text-orange-600 underline hover:text-orange-700">zpracováním údajů</a> pro účely věrnostního programu
            </label>
        </div>
        
        <button
            id="submitBtn"
            class="w-full py-4 px-8 rounded-2xl text-xl font-semibold shadow-md transition-all active:scale-95 text-center flex justify-center items-center bg-gray-100 text-gray-400 cursor-not-allowed shadow-none"
            disabled
        >
            Vytvořit kartu
        </button>
    </div>

    <script>
        const BASE_PATH = "<?php echo $base_path; ?>";
        const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

        const nameInput = document.getElementById('nameInput');
        const gdprCheckbox = document.getElementById('gdpr');
        const submitBtn = document.getElementById('submitBtn');
        const honeypotInput = document.getElementById('honeypot');

        function updateButtonState() {
            const hasName = nameInput.value.trim() !== "";
            const hasGdpr = gdprCheckbox.checked;
            
            if (hasName && hasGdpr) {
                submitBtn.classList.remove('bg-gray-100', 'text-gray-400', 'cursor-not-allowed', 'shadow-none');
                submitBtn.classList.add('bg-orange-600', 'hover:bg-orange-700', 'text-white');
                submitBtn.disabled = false;
            } else {
                submitBtn.classList.remove('bg-orange-600', 'hover:bg-orange-700', 'text-white');
                submitBtn.classList.add('bg-gray-100', 'text-gray-400', 'cursor-not-allowed', 'shadow-none');
                submitBtn.disabled = true;
            }
        }

        nameInput.addEventListener('input', updateButtonState);
        gdprCheckbox.addEventListener('change', updateButtonState);

        submitBtn.addEventListener('click', async () => {
            const name = nameInput.value.trim();
            const gdpr = gdprCheckbox.checked;

            if (!name) {
                alert("Prosím, vyplňte své jméno.");
                return;
            }
            if (!gdpr) {
                alert("Prosím, potvrďte souhlas se zpracováním údajů.");
                return;
            }

            submitBtn.disabled = true;
            submitBtn.innerText = "Vytvářím kartu...";

            const newCardId = Math.floor(10000 + Math.random() * 90000).toString();

            // Bot check (honeypot)
            if (honeypotInput.value !== "") {
                setTimeout(() => {
                    localStorage.setItem("cardId", newCardId);
                    window.location.href = `card.php?id=${newCardId}`;
                }, 500);
                return;
            }

            const { data, error } = await supabaseClient
                .from("cards")
                .insert({ id: newCardId, customer_name: name, points: 0 })
                .select();

            if (error) {
                console.error("Supabase chyba:", error);
                alert("Chyba při vytváření karty: " + (error.message || "Neznámá chyba"));
                submitBtn.disabled = false;
                submitBtn.innerText = "Vytvořit kartu";
            } else if (data && data.length > 0) {
                // Zalogovat akci do system_logs
                await supabaseClient.from('system_logs').insert({
                    action_type: 'KARTA_VYTVORENA',
                    card_id: newCardId,
                    details: `Zákazník ${name || 'Neznámý'} získal novou kartu.`
                });
                const newId = data[0].id;
                localStorage.setItem("cardId", newId);
                window.location.href = `card.php?id=${newId}`;
            }
        });
    </script>
</body>
</html>
