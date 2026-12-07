<?php
require_once 'config.php';

$email = isset($_GET['email']) ? trim($_GET['email']) : '';

if (empty($email) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    die("Neplatný e-mail.");
}
?>
<!DOCTYPE html>
<html lang="cs">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Odhlášení z newsletteru</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
    <script>
        const SUPABASE_URL = "<?php echo SUPABASE_URL; ?>";
        const SUPABASE_KEY = "<?php echo SUPABASE_KEY; ?>";
        const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

        async function unsubscribe() {
            const email = "<?php echo htmlspecialchars($email); ?>";
            document.getElementById('status').innerText = 'Odhlašuji...';
            
            const { error } = await supabaseClient
                .from('cards')
                .update({ newsletter_consent: false })
                .eq('customer_email', email);

            if (!error) {
                document.getElementById('status').innerText = 'Úspěšně jste byli odhlášeni ze zasílání newsletterů.';
            } else {
                document.getElementById('status').innerText = 'Chyba: ' + error.message;
            }
        }
        
        window.onload = unsubscribe;
    </script>
</head>
<body class="bg-gray-50 flex flex-col items-center justify-center min-h-screen p-4 text-center">
    <div class="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 max-w-md w-full">
        <div class="text-4xl mb-4">📧</div>
        <h1 class="text-2xl font-bold text-gray-800 mb-2">Odhlášení z odběru</h1>
        <p class="text-gray-600 font-medium" id="status">Prosím čekejte...</p>
        <a href="index.php" class="inline-block mt-8 text-orange-600 font-bold hover:underline">Zpět na domovskou stránku</a>
    </div>
</body>
</html>
