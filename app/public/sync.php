<?php
// Sync between devices (SPEC §4.13). Behind the same basic auth as the app: the login decides whose
// data it is. One JSON file per account in data/ (not readable over the web: data/.htaccess).
// POST {entries: {key: {t, d}}}: per key the newest (t) wins. Answer: all entries of the account.
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function fail(int $code, string $msg): void {
    http_response_code($code);
    echo json_encode(['error' => $msg]);
    exit;
}

$user = (string)($_SERVER['REMOTE_USER'] ?? $_SERVER['PHP_AUTH_USER'] ?? $_SERVER['REDIRECT_REMOTE_USER'] ?? '');
if ($user === '' && PHP_SAPI === 'cli-server') $user = (string)getenv('HLS_DEV_USER'); // local tests only
$user = strtolower($user);
if (!preg_match('/^[a-z0-9_-]{1,32}$/', $user)) fail(401, 'login');
if (!in_array($_SERVER['REQUEST_METHOD'] ?? '', ['GET', 'POST'], true)) fail(405, 'method');

$dir = __DIR__ . '/data';
if (!is_dir($dir) && !@mkdir($dir, 0700)) fail(500, 'datamap');
$file = "$dir/$user.json";
$fh = fopen($file, 'c+');
if (!$fh || !flock($fh, LOCK_EX)) fail(500, 'bestand');
$raw = stream_get_contents($fh);
$state = $raw ? json_decode($raw, true) : null;
$entries = is_array($state) && is_array($state['entries'] ?? null) ? $state['entries'] : [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = file_get_contents('php://input');
    if (strlen((string)$body) > 4_000_000) fail(413, 'te groot');
    $in = json_decode((string)$body, true);
    if (!is_array($in)) fail(400, 'json');
    $changed = false;
    foreach (($in['entries'] ?? []) as $k => $e) {
        if (!is_string($k) || !str_starts_with($k, 'hls:') || strlen($k) > 200) continue;
        if (!is_array($e) || !is_numeric($e['t'] ?? null) || !is_string($e['d'] ?? null)) continue;
        $t = (float)$e['t'];
        if (!isset($entries[$k]) || $t > (float)$entries[$k]['t']) {
            $entries[$k] = ['t' => $t, 'd' => $e['d']];
            $changed = true;
        }
    }
    if ($changed) {
        $json = json_encode(['entries' => $entries], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (strlen($json) > 20_000_000) fail(413, 'te groot');
        // a backup copy per day, kept 14 days
        $bak = "$dir/$user-" . date('Y-m-d') . '.bak.json';
        if ($raw && !file_exists($bak)) @file_put_contents($bak, $raw);
        foreach (glob("$dir/$user-*.bak.json") ?: [] as $old) {
            if (filemtime($old) < time() - 14 * 86400) @unlink($old);
        }
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, $json);
        fflush($fh);
    }
}
flock($fh, LOCK_UN);
fclose($fh);
echo json_encode(['entries' => (object)$entries, 'now' => round(microtime(true) * 1000)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
