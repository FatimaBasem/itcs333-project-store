<?php
declare(strict_types=1);

/**
 * ITCS333 Project starter — m5_admin handler (module under construction).
 * Implement the endpoints in contracts/ for your module.
 * The routing context is in $GLOBALS['__route'] ('area', 'rest', 'uri').
 * Use db() from src/db.php and the helpers in src/http.php.
 */

$rest = $GLOBALS['__route']['rest'] ?? '';
$pdo = db();

// Check if the user is logged in
if (empty($_SESSION['user_id'])) {
    send_error(401, 'AUTH_REQUIRED');
}

$user_id = (int) $_SESSION['user_id'];

// Check admin permission
$stmt = $pdo->prepare(
    'SELECT is_admin FROM users WHERE id = ?'
);

$stmt->execute([$user_id]);
$user = $stmt->fetch();

if (!$user || (int) $user['is_admin'] !== 1) {
    send_error(403, 'FORBIDDEN');
}

// Validate product information
function m5_validate_product(array $body): array
{
    $fields = [];

    if (!is_string($body['name'] ?? null) ||
        trim($body['name']) === '') {
        $fields['name'] = 'required';
    }

    if (!isset($body['price']) ||
        !is_numeric($body['price']) ||
        (float) $body['price'] < 0) {
        $fields['price'] = 'must be >= 0';
    }

    if (isset($body['stock']) &&
        (!is_numeric($body['stock']) ||
        (float) $body['stock'] < 0)) {
        $fields['stock'] = 'must be >= 0';
    }

    if (empty($body['category_id']) ||
        !is_numeric($body['category_id'])) {
        $fields['category_id'] = 'required';
    }

    return $fields;
}


// Record admin activities
function m5_log_action(PDO $pdo, int $admin_id, string $action): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO admin_log (admin_id, action, created_at)
         VALUES (?, ?, ?)'
    );

    $stmt->execute([
        $admin_id,
        $action,
        gmdate('Y-m-d\TH:i:s\Z')
    ]);
}

$method = http_method();

if ($method === 'POST' && $rest === '/products') {
    $body = json_body();
    $fields = m5_validate_product($body);

    if (!empty($fields)) {
        send_error(422, 'VALIDATION', [
            'fields' => $fields
        ]);
    }
     // Prepare product data
    $product = [
        'category_id' => (int) $body['category_id'],
        'name' => trim($body['name']),
        'price' => (float) $body['price'],
        'stock' => (int) ($body['stock'] ?? 0)
    ];

    // Insert the product and record the admin action
    $pdo->beginTransaction();

    try {
        $id = db_insert_and_get_id($pdo, 'products', $product);

        m5_log_action($pdo, $user_id, 'create_product:' . $id);

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
    // Return the created product
    $product['id'] = $id;

    send_json(201, $product);
}

// Update an existing product
if ($method === 'PUT' &&
    preg_match('#^/products/(\d+)$#', $rest, $matches)) {

    $id = (int) $matches[1];

    // Check if the product exists
    $stmt = $pdo->prepare(
        'SELECT * FROM products WHERE id = ?'
    );

    $stmt->execute([$id]);

    if (!$stmt->fetch()) {
        send_error(404, 'NOT_FOUND');
    }

    // Validate the new product data
    $body = json_body();
    $fields = m5_validate_product($body);

    if (!empty($fields)) {
        send_error(422, 'VALIDATION', [
            'fields' => $fields
        ]);
    }

       // Update the product and record the admin action
    $pdo->beginTransaction();

    try {
        $stmt = $pdo->prepare(
            'UPDATE products
             SET category_id = ?, name = ?, price = ?, stock = ?
             WHERE id = ?'
        );

        $stmt->execute([
            (int) $body['category_id'],
            trim($body['name']),
            (float) $body['price'],
            (int) ($body['stock'] ?? 0),
            $id
        ]);

        m5_log_action($pdo, $user_id, 'update_product:' . $id);

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
    // Retrieve the updated product
    $stmt = $pdo->prepare(
        'SELECT * FROM products WHERE id = ?'
    );

    $stmt->execute([$id]);
    $product = $stmt->fetch();

    send_json(200, [
        'id' => (int) $product['id'],
        'category_id' => (int) $product['category_id'],
        'name' => $product['name'],
        'price' => (float) $product['price'],
        'stock' => (int) $product['stock']
    ]);
}

// Delete an existing product
if ($method === 'DELETE' &&
    preg_match('#^/products/(\d+)$#', $rest, $matches)) {

    $id = (int) $matches[1];

    // Delete the product and record the admin action
    $pdo->beginTransaction();

    try {
        $stmt = $pdo->prepare(
            'DELETE FROM products WHERE id = ?');

        try {
            $stmt->execute([$id]);
        } catch (PDOException $e) {
            $sqlState = (string) $e->getCode();

            if ($sqlState === '23503' ||
                ($sqlState === '23000' &&
                stripos($e->getMessage(), 'foreign key constraint') !== false)) {

                $pdo->rollBack();
                send_error(409, 'PRODUCT_IN_USE');
       }
            throw $e;
       }
        // Check if a product was deleted
        if ($stmt->rowCount() === 0) {
            $pdo->rollBack();
            send_error(404, 'NOT_FOUND');
        }

        m5_log_action($pdo, $user_id, 'delete_product:' . $id);

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    // Return success response
    send_json(200, ['deleted' => true]);
}

// Generate sales report
if ($method === 'GET' && $rest === '/reports/sales') {

    $stmt = $pdo->query(
        'SELECT order_id, user_id, total, created_at
         FROM v_sales ORDER BY order_id'
    );

    $rows = $stmt->fetchAll();

    $data = [];
    $revenue = 0;

    foreach ($rows as $row) {
        $data[] = [
            'order_id' => (int) $row['order_id'],
            'user_id' => (int) $row['user_id'],
            'total' => (float) $row['total'],
            'created_at' => $row['created_at']
        ];

        $revenue += (float) $row['total'];
    }

    send_json(200, [
        'data' => $data,
        'revenue' => round($revenue, 2)
    ]);
}

// Handle unknown API routes
send_error(404, 'NOT_FOUND');