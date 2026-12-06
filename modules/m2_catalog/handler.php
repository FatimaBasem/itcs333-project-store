<?php
declare(strict_types=1);

// m2_catalog handler (Catalog module: products + categories)
// Contract: contracts/catalog.md

// Step 1: get the route info that api.php gives us
// $rest is the part after /api/catalog, for example "/categories" or "/products/3"
$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();   // helper from src/http.php
$pdo = db();               // helper from src/db.php (PDO connection)

// Step 2: helper that builds one product exactly like the contract shape
// (id, category_id, name, price, stock) with the right types
function format_product(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'category_id' => (int) $row['category_id'],
        'name' => $row['name'],
        'price' => (float) $row['price'],   // price must be a number not a string
        'stock' => (int) $row['stock'],
    ];
}

// Step 3: GET /api/catalog/categories
if ($method === 'GET' && $rest === '/categories') {
    // simple query, ordered by id so the result is always in the same order
    $stmt = $pdo->query('SELECT id, name FROM categories ORDER BY id');
    $rows = $stmt->fetchAll();

    // cast id to int because the DB can return it as a string
    $data = [];
    foreach ($rows as $row) {
        $data[] = [
            'id' => (int) $row['id'],
            'name' => $row['name'],
        ];
    }

    // the contract wants { "data": [ ... ] }
    send_json(200, ['data' => $data]);
}

// Step 4: GET /api/catalog/products  (optional ?category_id=N and ?q=text)
if ($method === 'GET' && $rest === '/products') {
    // start with a query that always matches, then add conditions only if needed
    $sql = 'SELECT id, category_id, name, price, stock FROM products WHERE 1=1';
    $params = [];

    // Step 4.1: filter by category (param_id returns a positive int or null)
    $categoryId = param_id($_GET['category_id'] ?? null);
    if ($categoryId !== null) {
        $sql .= ' AND category_id = ?';
        $params[] = $categoryId;
    }

    // Step 4.2: search by name
    $q = trim($_GET['q'] ?? '');
    if ($q !== '') {
        $sql .= ' AND name LIKE ?';
        $params[] = '%' . $q . '%';   // % on both sides = "contains"
    }

    $sql .= ' ORDER BY id';

    // Step 4.3: run it with a prepared statement and format every row
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    $data = [];
    foreach ($stmt->fetchAll() as $row) {
        $data[] = format_product($row);
    }

    send_json(200, ['data' => $data]);
}

// Step 5: GET /api/catalog/products/{id}
// preg_match checks that the path looks like /products/ + digits only
// and saves the number in $matches[1]
if ($method === 'GET' && preg_match('#^/products/(\d+)$#', $rest, $matches)) {
    $id = (int) $matches[1];

    // Step 5.1: look for this product (prepared statement again)
    $stmt = $pdo->prepare('SELECT id, category_id, name, price, stock FROM products WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();

    // Step 5.2: fetch() returns false when nothing is found, so we send 404
    if (!$row) {
        send_error(404, 'NOT_FOUND');
    }

    // Step 5.3: the contract returns the product directly, NOT inside "data"
    send_json(200, format_product($row));
}

// Step 6: any other route is not found
send_error(404, 'NOT_FOUND');