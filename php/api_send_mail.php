<?php
// Suppress warnings to guarantee valid JSON response
error_reporting(0);
ini_set('display_errors', 0);

require_once 'config.php';

header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);
$subject = isset($input['subject']) ? trim($input['subject']) : '';
$message = isset($input['message']) ? trim($input['message']) : '';
$targetEmails = isset($input['targetEmails']) ? $input['targetEmails'] : null;
$isHtml = isset($input['isHtml']) ? $input['isHtml'] : false;

if (empty($subject) || empty($message)) {
    http_response_code(400);
    echo json_encode(['error' => 'Subject and message are required']);
    exit;
}

if (!is_array($targetEmails) || empty($targetEmails)) {
    http_response_code(400);
    echo json_encode(['error' => 'No recipients specified']);
    exit;
}

$sentCount = 0;
$successEmails = [];
$errors = [];

foreach ($targetEmails as $email) {
    if (filter_var($email, FILTER_VALIDATE_EMAIL)) {
        
        $unsubscribeUrl = "http://" . $_SERVER['HTTP_HOST'] . "/php/unsubscribe.php?email=" . urlencode($email);
        $bodyContent = $isHtml ? $message : nl2br(htmlspecialchars($message));
        
        $htmlMessage = "
        <div style='font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;'>
            <div style='padding: 20px 0;'>
                " . $bodyContent . "
            </div>
            
            <hr style='border: none; border-top: 1px solid #eaeaea; margin: 30px 0;'>
            
            <div style='font-size: 12px; color: #888; text-align: center;'>
                <p style='margin: 0 0 5px 0;'><strong style='color: #555;'>Kavárna Stampify</strong></p>
                <p style='margin: 0 0 5px 0;'>Fiktivní ulice 123, 110 00 Praha 1</p>
                <p style='margin: 0 0 15px 0;'>Telefon: +420 123 456 789</p>
                <p style='margin: 0;'>
                    Tento e-mail jste obdrželi v rámci našeho věrnostního programu.<br>
                    Pokud již nechcete dostávat tyto e-maily, můžete se <a href='{$unsubscribeUrl}' style='color: #888; text-decoration: underline;'>odhlásit z odběru zde</a>.
                </p>
            </div>
        </div>
        ";

        if (send_smtp_email($email, $subject, $htmlMessage)) {
            $sentCount++;
            $successEmails[] = $email;
        } else {
            $errors[] = $email;
        }
    }
}

echo json_encode([
    'success' => $sentCount > 0,
    'sentCount' => $sentCount,
    'recipients' => $successEmails,
    'errors' => $errors
]);
exit;

function send_smtp_email($to, $subject, $message) {
    $host = SMTP_HOST;
    $port = SMTP_PORT;
    $user = SMTP_USER;
    $pass = SMTP_PASS;
    $from = SMTP_FROM;
    $from_name = SMTP_FROM_NAME;

    // Fall back to default PHP mail() if SMTP host is empty
    if (empty($host)) {
        $headers = "MIME-Version: 1.0\r\n";
        $headers .= "Content-Type: text/html; charset=UTF-8\r\n";
        $headers .= "From: " . ($from_name ? "=?UTF-8?B?".base64_encode($from_name)."?= <$from>" : $from) . "\r\n";
        return @mail($to, "=?UTF-8?B?".base64_encode($subject)."?=", $message, $headers);
    }

    try {
        $context = stream_context_create([
            'ssl' => [
                'verify_peer' => false,
                'verify_peer_name' => false,
                'allow_self_signed' => true
            ]
        ]);

        $remote = ($port == 465) ? 'ssl://' . $host : $host;
        // Suppress warning on connection failure using @
        $socket = @stream_socket_client($remote . ':' . $port, $errno, $errstr, 10, STREAM_CLIENT_CONNECT, $context);
        
        if (!$socket) {
            return false;
        }

        read_smtp_response($socket);
        fwrite($socket, "EHLO " . ($_SERVER['SERVER_NAME'] ?? 'localhost') . "\r\n");
        read_smtp_response($socket);

        if ($port == 587) {
            fwrite($socket, "STARTTLS\r\n");
            read_smtp_response($socket);
            if (!@stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                fclose($socket);
                return false;
            }
            fwrite($socket, "EHLO " . ($_SERVER['SERVER_NAME'] ?? 'localhost') . "\r\n");
            read_smtp_response($socket);
        }

        if (!empty($user) && !empty($pass)) {
            fwrite($socket, "AUTH LOGIN\r\n");
            read_smtp_response($socket);
            fwrite($socket, base64_encode($user) . "\r\n");
            read_smtp_response($socket);
            fwrite($socket, base64_encode($pass) . "\r\n");
            read_smtp_response($socket);
        }

        fwrite($socket, "MAIL FROM:<$from>\r\n");
        read_smtp_response($socket);
        fwrite($socket, "RCPT TO:<$to>\r\n");
        read_smtp_response($socket);

        fwrite($socket, "DATA\r\n");
        read_smtp_response($socket);

        $headers = "MIME-Version: 1.0\r\n";
        $headers .= "Content-Type: text/html; charset=UTF-8\r\n";
        $headers .= "To: <$to>\r\n";
        $headers .= "From: " . ($from_name ? "=?UTF-8?B?".base64_encode($from_name)."?= <$from>" : "<$from>") . "\r\n";
        $headers .= "Subject: =?UTF-8?B?" . base64_encode($subject) . "?=\r\n";
        $headers .= "\r\n";

        fwrite($socket, $headers . $message . "\r\n.\r\n");
        read_smtp_response($socket);

        fwrite($socket, "QUIT\r\n");
        fclose($socket);
        return true;
    } catch (Exception $e) {
        return false;
    }
}
function read_smtp_response($socket) {
    $resp = "";
    while (substr($resp, 3, 1) != ' ') {
        $resp = fgets($socket, 256);
        if ($resp === false) break;
    }
    return $resp;
}
?>
