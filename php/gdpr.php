<?php require_once 'config.php'; 
$base_path = get_base_path();
?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Zásady zpracování osobních údajů</title>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="min-h-screen p-4 md:p-8 bg-gray-50 flex justify-center font-sans">
    <div class="max-w-2xl w-full bg-white rounded-3xl shadow-sm border border-gray-100 p-8 md:p-12">
        <a href="register.php" class="inline-flex items-center text-orange-600 hover:text-orange-700 font-medium mb-8 transition-colors">
            ← Zpět na registraci
        </a>
        
        <h1 class="text-3xl font-bold text-gray-900 mb-6">Zásady zpracování osobních údajů</h1>
        
        <div class="space-y-6 text-gray-600 leading-relaxed">
            <section>
                <h2 class="text-xl font-semibold text-gray-800 mb-3">1. Jaké údaje shromažďujeme?</h2>
                <p>
                    Pro účely našeho věrnostního programu shromažďujeme pouze údaje nezbytně nutné k vašemu zapojení. Konkrétně se jedná o:
                </p>
                <ul class="list-disc pl-5 mt-2 space-y-1">
                    <li>Vaše jméno nebo přezdívku (pro oslovení).</li>
                    <li>Počet získaných věrnostních bodů a historii uplatněných kódů.</li>
                    <li>Váš e-mail (pouze pokud se jej rozhodnete dobrovolně zadat pro ochranu bodů nebo zasílání novinek).</li>
                </ul>
            </section>

            <section>
                <h2 class="text-xl font-semibold text-gray-800 mb-3">2. Proč tyto údaje zpracováváme?</h2>
                <p>
                    Údaje zpracováváme výhradně za účelem správy vašeho věrnostního účtu – tedy abychom mohli evidovat vaše body, zajistit odměny za vaši loajalitu a chránit váš účet před ztrátou.
                </p>
            </section>

            <section>
                <h2 class="text-xl font-semibold text-gray-800 mb-3">3. Kdo má k údajům přístup?</h2>
                <p>
                    K vašim údajům má přístup pouze provozovatel tohoto podniku. Žádné osobní údaje neprodáváme ani neposkytujeme třetím stranám za účelem marketingu. Vaše data jsou uložena v zabezpečené databázi.
                </p>
            </section>

            <section>
                <h2 class="text-xl font-semibold text-gray-800 mb-3">4. Vaše práva</h2>
                <p>
                    Máte právo kdykoliv požádat o:
                </p>
                <ul class="list-disc pl-5 mt-2 space-y-1">
                    <li>Přístup k vašim osobním údajům.</li>
                    <li>Opravu nepřesných nebo neaktuálních údajů.</li>
                    <li>Kompletní smazání vašeho účtu a všech s ním spojených dat (právo být zapomenut).</li>
                </ul>
                <p class="mt-2 text-sm bg-gray-50 p-4 rounded-xl border border-gray-100">
                    Pro uplatnění těchto práv stačí informovat obsluhu přímo v našem podniku.
                </p>
            </section>
        </div>
    </div>
</body>
</html>
