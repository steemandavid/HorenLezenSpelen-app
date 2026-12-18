<?php
// Feedback on the lesson material (SPEC §4.17). Behind the same basic auth as the app.
// POST {les, deel, lesInDeel, piece, title, presets[], measures, text, version}: one line is added to
// data/feedback.jsonl (not readable over the web: data/.htaccess), with an id, the time and the account.
// GET ?les=N: the remarks of this account on lesson N (newest first), to show under the form.
// Meant to be read later by tools/feedback.py (download, worked off by an LLM, status open/fixed).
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

$dir = __DIR__ . '/data';
if (!is_dir($dir) && !@mkdir($dir, 0700)) fail(500, 'datamap');
$file = "$dir/feedback.jsonl";

// shorten without breaking a UTF-8 character (mbstring is not always there)
function cut(string $s, int $max): string {
    if (function_exists('mb_substr')) return mb_substr($s, 0, $max);
    return preg_match('/^.{0,' . $max . '}/us', $s, $m) ? $m[0] : substr($s, 0, $max);
}
$str = fn($v, int $max): string => cut(is_string($v) ? trim($v) : '', $max);

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $body = (string)file_get_contents('php://input');
    if (strlen($body) > 100_000) fail(413, 'te groot');
    $in = json_decode($body, true);
    if (!is_array($in)) fail(400, 'json');
    $presets = array_values(array_slice(array_filter(is_array($in['presets'] ?? null) ? $in['presets'] : [], 'is_string'), 0, 30));
    $e = [
        'id' => bin2hex(random_bytes(6)),
        'time' => date('c'),
        'user' => $user,
        'les' => (int)($in['les'] ?? 0),
        'deel' => (int)($in['deel'] ?? 0),
        'lesInDeel' => (int)($in['lesInDeel'] ?? 0),
        'piece' => $str($in['piece'] ?? '', 120),
        'title' => $str($in['title'] ?? '', 200),
        'presets' => array_map(fn($p) => cut($p, 200), $presets),
        'measures' => $str($in['measures'] ?? '', 200),
        'text' => $str($in['text'] ?? '', 5000),
        'version' => $str($in['version'] ?? '', 80),
        'status' => 'open',
    ];
    if (!$e['presets'] && $e['text'] === '') fail(400, 'leeg');
    $fh = fopen($file, 'a');
    if (!$fh || !flock($fh, LOCK_EX)) fail(500, 'bestand');
    fwrite($fh, json_encode($e, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
    fflush($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
    echo json_encode(['ok' => true, 'id' => $e['id']]);
    exit;
}
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') fail(405, 'method');
$les = (int)($_GET['les'] ?? 0);
$out = [];
foreach (is_file($file) ? (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: []) : [] as $line) {
    $e = json_decode($line, true);
    if (is_array($e) && ($e['user'] ?? '') === $user && (int)($e['les'] ?? -1) === $les) $out[] = $e;
}
echo json_encode(['entries' => array_reverse($out)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
