<?php
declare(strict_types=1);

/**
 * m1_auth — register, login, logout, current user.
 * Contract: contracts/auth.md
 * Routing context comes from $GLOBALS['__route'] (set by public/api.php).
 */

$rest   = $GLOBALS['__route']['rest'] ?? '';   // path after /api/auth, e.g. '/login'
$method = http_method();                       // GET or POST
$pdo    = db();                                // database connection (src/db.php)

switch (true) {

    // ---------- POST /api/auth/register : create a new user ----------
    case $method === 'POST' && $rest === '/register':
        $input    = json_body();
        $username = trim((string) ($input['username'] ?? ''));
        $password = (string) ($input['password'] ?? '');
        $is_admin = empty($input['is_admin']) ? 0 : 1;   // optional, defaults to 0

        // Validation: both fields are required -> 422
        $fields = [];
        if ($username === '') { $fields['username'] = 'required'; }
        if ($password === '') { $fields['password'] = 'required'; }
        if (!empty($fields)) {
            send_error(422, 'VALIDATION', ['fields' => $fields]);
        }

        // Username must be unique -> 409
        $stmt = $pdo->prepare("SELECT id FROM users WHERE username = ?");
        $stmt->execute([$username]);
        if ($stmt->fetch(PDO::FETCH_ASSOC)) {
            send_error(409, 'USERNAME_TAKEN');
        }

        // Store only the hash of the password, never the password itself
        $id = db_insert_and_get_id($pdo, 'users', [
            'username'      => $username,
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            'is_admin'      => $is_admin,
        ]);
        send_json(201, ['id' => $id, 'username' => $username, 'is_admin' => $is_admin]);
        break;

    // ---------- POST /api/auth/login : start a session ----------
    case $method === 'POST' && $rest === '/login':
        $input    = json_body();
        $username = trim((string) ($input['username'] ?? ''));
        $password = (string) ($input['password'] ?? '');

        // Find the user by username (prepared statement prevents SQL injection)
        $stmt = $pdo->prepare("SELECT * FROM users WHERE username = ?");
        $stmt->execute([$username]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        // Same error for wrong username and wrong password -> 401
        if (!$user || !password_verify($password, $user['password_hash'])) {
            send_error(401, 'INVALID_CREDENTIALS');
        }

        // New session id after login (prevents session fixation)
        session_regenerate_id(true);
        // Other modules read these to know who is logged in
        $_SESSION['user_id']  = (int) $user['id'];
        $_SESSION['username'] = $user['username'];

        send_json(200, [
            'id'       => (int) $user['id'],
            'username' => $user['username'],
            'is_admin' => (int) $user['is_admin'],
            'token'    => session_id(),
        ]);
        break;

    // ---------- POST /api/auth/logout : end the session ----------
    case $method === 'POST' && $rest === '/logout':
        $_SESSION = [];       // clear session data
        session_destroy();    // destroy the session itself
        send_json(200, ['ok' => true]);
        break;

    // ---------- GET /api/auth/me : current logged-in user ----------
    case $method === 'GET' && $rest === '/me':
        // No user_id in the session -> not logged in
        if (empty($_SESSION['user_id'])) {
            send_error(401, 'AUTH_REQUIRED');
        }
        $stmt = $pdo->prepare("SELECT id, username, is_admin FROM users WHERE id = ?");
        $stmt->execute([(int) $_SESSION['user_id']]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        // User was deleted after login -> treat as not logged in
        if (!$user) {
            send_error(401, 'AUTH_REQUIRED');
        }
        send_json(200, [
            'id'       => (int) $user['id'],
            'username' => $user['username'],
            'is_admin' => (int) $user['is_admin'],
        ]);
        break;

    // ---------- anything else ----------
    default:
        send_error(404, 'NOT_FOUND');
}