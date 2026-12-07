<?php require_once 'config.php'; 
$base_path = get_base_path();
?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Hledat kartu</title>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4 font-sans">
    <div class="bg-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.05)] rounded-[2rem] p-10 border border-gray-100/50 flex flex-col items-center max-w-sm mx-auto w-full mt-4 text-center">
        <h1 class="text-3xl font-bold mb-4 text-gray-800 tracking-tight">Hledat kartu</h1>
        <p class="text-gray-500 mb-10 text-sm font-medium">Zadejte své ID karty</p>
        <form method="POST" action="card.php" class="flex flex-col items-center w-full max-w-sm">
            <input
                id="inputId"
                name="id"
                type="text"
                placeholder="Vaše ID (např. 12345)"
                required
                class="w-full px-5 py-4 bg-gray-50 border-none ring-1 ring-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-600 rounded-xl transition text-lg text-gray-800 placeholder-gray-400 mb-8 text-center font-medium tracking-wide"
            />
            <button
                type="submit"
                class="w-full py-4 px-8 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl text-xl font-semibold shadow-md transition-all active:scale-95 text-center flex justify-center items-center"
            >
                Zobrazit kartu
            </button>
        </form>
        <a href="../" class="text-gray-400 hover:text-orange-600 font-medium underline mt-10 transition-colors">
            Zpět na začátek
        </a>
    </div>

    <script>
        // Check if card exists in localStorage on load — POST via hidden form
        window.addEventListener('DOMContentLoaded', () => {
            const id = localStorage.getItem('loyalty_card_id') || localStorage.getItem('cardId');
            if (id) {
                const form = document.createElement('form');
                form.method = 'POST';
                form.action = 'card.php';
                const input = document.createElement('input');
                input.type = 'hidden';
                input.name = 'id';
                input.value = id;
                form.appendChild(input);
                document.body.appendChild(form);
                form.submit();
            }
        });
    </script>
</body>
</html>
