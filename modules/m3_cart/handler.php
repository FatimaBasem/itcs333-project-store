<?php
declare(strict_types=1); // PHP checks the types strictly

$rest   = $GLOBALS['__route']['rest'] ?? ''; // part of the URL after /api/cart ("" or "/5")
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET'; // GET, POST, PATCH or DELETE

$conn  = db(); // PDO connection from src/db.php
$input = json_body(); // JSON body sent by fetch(), as an array

$id = null; // cart line id, stays null if the URL has no id
$idPart = ltrim($rest, '/'); // "/5" becomes "5"
if ($idPart !== '' && is_numeric($idPart) && (int) $idPart > 0) { // check the id is a positive number
    $id = (int) $idPart; // convert "5" to 5
}

function cart_require_login(): int // returns the logged-in user id
{
    if (!isset($_SESSION['user_id']) || empty($_SESSION['user_id'])) { // check the user is logged in
        send_error(401, 'AUTH_REQUIRED'); // not logged in, stop here
    }
    return (int) $_SESSION['user_id']; // user id saved by the login module
}

function cart_line(array $row): array // builds one cart line for the JSON reply
{
    $qty   = (int) $row['qty']; // quantity as integer
    $price = (float) $row['price']; // price as decimal

    return [
        'id'         => (int) $row['id'], // cart line id
        'product_id' => (int) $row['product_id'], // product id
        'qty'        => $qty, // quantity
        'unit_price' => $price, // price of one item
        'subtotal'   => round($price * $qty, 2), // price * qty, rounded to 2 decimals
    ];
}

function cart_find_line(PDO $conn, int $lineId, int $userId) // gets one cart line of this user
{
    $stmt = $conn->prepare(
        "SELECT cart_items.id, cart_items.product_id, cart_items.qty, products.price
         FROM cart_items, products
         WHERE cart_items.product_id = products.id
           AND cart_items.id = ?
           AND cart_items.user_id = ?"
    ); // join to get the price, only if the line belongs to this user
    $stmt->execute([$lineId, $userId]); // fill the ? with the line id and user id
    return $stmt->fetch(PDO::FETCH_ASSOC); // the row, or false if not found
}

function cart_validate_qty($value): int // checks the quantity and returns it as integer
{
    if (!isset($value) || !is_numeric($value) || (int) $value < 1) { // check qty is a number >= 1
        send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]); // invalid qty, stop here
    }
    return (int) $value; // valid qty
}

try { // catch any database error
    switch (true) { // run the first case whose condition is true

        case $method === 'GET' && $rest === '': { // list my cart
            $userId = cart_require_login(); // must be logged in

            $stmt = $conn->prepare(
                "SELECT cart_items.id, cart_items.product_id, cart_items.qty, products.price
                 FROM cart_items, products
                 WHERE cart_items.product_id = products.id
                   AND cart_items.user_id = ?
                 ORDER BY cart_items.id"
            ); // only this user's lines, with the product price
            $stmt->execute([$userId]); // fill the ? with the user id

            $lines = []; // all cart lines
            $total = 0; // cart total

            while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) { // read rows one by one
                $line    = cart_line($row); // build the line
                $lines[] = $line; // add it to the list
                $total  += $line['subtotal']; // add to the cart total
            }

            send_json(200, ['data' => $lines, 'total' => round($total, 2)]); // send the cart as JSON
        }

        case $method === 'POST' && $rest === '': { // add a product to the cart
            $userId = cart_require_login(); // must be logged in

            $productId = $input['product_id'] ?? null; // product id from the request
            if (!isset($productId) || !is_numeric($productId) || (int) $productId < 1) { // check product_id is valid
                send_error(422, 'VALIDATION', ['fields' => ['product_id' => 'required']]); // invalid product id, stop here
            }
            $productId = (int) $productId; // convert to integer
            $qty = cart_validate_qty($input['qty'] ?? null); // check the quantity

            $stmt = $conn->prepare("SELECT id, price FROM products WHERE id = ?"); // find the product
            $stmt->execute([$productId]); // fill the ? with the product id
            $product = $stmt->fetch(PDO::FETCH_ASSOC); // the product, or false

            if (!$product) { // product does not exist
                send_error(404, 'PRODUCT_NOT_FOUND'); // stop here
            }

            $stmt = $conn->prepare("SELECT id, qty FROM cart_items WHERE user_id = ? AND product_id = ?"); // is this product already in my cart?
            $stmt->execute([$userId, $productId]); // fill the ? with user id and product id
            $existing = $stmt->fetch(PDO::FETCH_ASSOC); // the existing line, or false

            if ($existing) { // product already in the cart
                $lineId = (int) $existing['id']; // keep the same line id
                $qty    = (int) $existing['qty'] + $qty; // add the new qty to the old qty

                $stmt = $conn->prepare("UPDATE cart_items SET qty = ? WHERE id = ? AND user_id = ?"); // update only this line
                $stmt->execute([$qty, $lineId, $userId]); // fill the ? with new qty, line id and user id
            } else { // product not in the cart yet
                $lineId = db_insert_and_get_id($conn, 'cart_items', [
                    'user_id'    => $userId, // owner of the line
                    'product_id' => $productId, // the product
                    'qty'        => $qty, // the quantity
                ]); // insert a new line and get its id
            }

            send_json(201, cart_line([
                'id'         => $lineId, // line id
                'product_id' => $productId, // product id
                'qty'        => $qty, // quantity
                'price'      => $product['price'], // product price
            ])); // 201 = created
        }

        case $method === 'PATCH' && $id !== null: { // change the qty of one line
            $userId = cart_require_login(); // must be logged in
            $qty    = cart_validate_qty($input['qty'] ?? null); // check the new quantity

            $row = cart_find_line($conn, $id, $userId); // get the line
            if (!$row) { // line not found or not mine
                send_error(404, 'NOT_FOUND'); // stop here
            }

            $stmt = $conn->prepare("UPDATE cart_items SET qty = ? WHERE id = ? AND user_id = ?"); // update only this line
            $stmt->execute([$qty, $id, $userId]); // fill the ? with qty, line id and user id

            $row['qty'] = $qty; // return the new qty
            send_json(200, cart_line($row)); // send the updated line
        }

        case $method === 'DELETE' && $id !== null: { // remove one line
            $userId = cart_require_login(); // must be logged in

            $row = cart_find_line($conn, $id, $userId); // get the line
            if (!$row) { // line not found or not mine
                send_error(404, 'NOT_FOUND'); // stop here
            }

            $stmt = $conn->prepare("DELETE FROM cart_items WHERE id = ? AND user_id = ?"); // delete only this line
            $stmt->execute([$id, $userId]); // fill the ? with line id and user id

            send_json(200, ['deleted' => true]); // confirm the delete
        }

        default: // any other request
            send_error(404, 'NOT_FOUND'); // unknown route
    }
} catch (PDOException $e) { // database error
    send_error(500, 'SERVER_ERROR'); // send the error
}
