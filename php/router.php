<?php
// Simple router for PHP built-in web server to mimic Apache .htaccess rewrites

$uri = decode_url_path();

// Strip directory prefix if running from a parent folder (e.g. /php/register -> /register)
$scriptName = $_SERVER['SCRIPT_NAME'];
$baseDir = dirname($scriptName);
if ($baseDir !== '/' && $baseDir !== '\\' && strpos($uri, $baseDir) === 0) {
    $uri = substr($uri, strlen($baseDir));
}

// Ensure leading slash
if (strpos($uri, '/') !== 0) {
    $uri = '/' . $uri;
}

// If the file exists, serve it as-is
if (file_exists(__DIR__ . $uri) && !is_dir(__DIR__ . $uri)) {
    return false;
}

// Redirect dynamic numeric IDs to card.php (pretty URLs like /12345)
if (preg_match('/^\/([0-9]+)\/?$/', $uri, $matches)) {
    $_GET['id'] = $matches[1];
    include __DIR__ . '/card.php';
    return true;
}

// Redirect demo numeric IDs to demo_card.php (pretty URLs like /demo/12345)
if (preg_match('/^\/demo\/([0-9]+)\/?$/', $uri, $matches)) {
    $_GET['id'] = $matches[1];
    include __DIR__ . '/demo_card.php';
    return true;
}

// Support extensionless PHP files (like /register loading register.php)
$phpFile = __DIR__ . $uri . '.php';
if (file_exists($phpFile)) {
    include $phpFile;
    return true;
}

return false;

function decode_url_path() {
    return urldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
}
?>
