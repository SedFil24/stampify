<?php require_once 'config.php'; 
$base_path = get_base_path();
?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>stampify - věrnostní kartičky</title>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4 font-sans">
    <div class="bg-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.08)] rounded-[2rem] p-10 border border-gray-100/50 flex flex-col items-center flex-grow-0 text-center max-w-xl mx-auto w-full mt-4">
        <!-- Logo / Brand name -->
        <div class="mb-6">
            <span class="text-5xl md:text-6xl font-black text-orange-600 tracking-tight">stampify</span>
        </div>

        <h1 class="text-2xl md:text-3xl font-bold mb-4 text-gray-800 tracking-tight">
            věrnostní program pro váš podnik
        </h1>
        <p class="text-lg md:text-xl mb-10 text-gray-400 font-medium">
            Prozkoumat věrnostní program
        </p>

        <div class="flex flex-col items-center gap-6 w-full max-w-sm px-2">
            <a href="php/register.php" class="w-full py-4 px-8 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl text-xl font-semibold shadow-md transition-all active:scale-95 text-center inline-block">
                Chci věrnostní kartu
            </a>
            
            <a href="php/find.php" class="text-gray-400 hover:text-orange-600 underline font-semibold text-lg transition">
                Už mám kartu
            </a>
        </div>

        <div class="mt-10 pt-6 border-t border-gray-100 w-full text-center">
            <p class="text-sm text-gray-400">Máte zájem? Napište nám na
                <a href="mailto:info@stampify.cz" class="text-orange-600 hover:text-orange-700 font-semibold transition">info@stampify.cz</a>
            </p>
        </div>

        <div class="mt-6 flex gap-3 justify-center">
            <a href="php/staff.php" class="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-700 rounded-xl text-sm font-semibold transition">
                🧾 K pokladně
            </a>
            <a href="php/admin.php" class="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-700 rounded-xl text-sm font-semibold transition">
                ⚙️ Admin
            </a>
        </div>
    </div>
</body>
</html>
