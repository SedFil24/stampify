<?php
// Supabase Configuration
define('SUPABASE_URL', 'https://kljatayjhfgbwosowitc.supabase.co');
define('SUPABASE_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtsamF0YXlqaGZnYndvc293aXRjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ0Nzk1NDcsImV4cCI6MjEwMDA1NTU0N30.1LVTsqkSPFoKwpVqDpl6tpZxjBPTfzYDQtaE5iPH5Xs');

// Security PINs
define('STAFF_PIN', '1234');
define('ADMIN_PIN', '9999');

// SMTP Settings for Newsletter
define('SMTP_HOST', 'smtp.gmail.com');
define('SMTP_PORT', 587);
define('SMTP_USER', 'sporilovkebab@gmail.com');
define('SMTP_PASS', 'uuolndahsoevymcg');
define('SMTP_FROM', 'sporilovkebab@gmail.com');
define('SMTP_FROM_NAME', 'Stampify');

// Base path - always points to site root (not the php/ subfolder)
// Strategy: strip the /php/filename.php suffix from SCRIPT_NAME to get the site root
function get_base_path() {
    $script = $_SERVER['SCRIPT_NAME'];
    // Remove /php/filename.php from the end to get the root
    $path = preg_replace('|/php/[^/]+\.php$|', '/', $script);
    // If no /php/ was in path, just return dirname
    if ($path === $script) {
        $path = rtrim(dirname($script), '/\\') . '/';
    }
    return $path;
}
?>
