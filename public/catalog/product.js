// product page script
// Step 3: show one product and add it to the cart

async function loadProduct() {
  const box = document.getElementById('product-detail');

  // Step 3.1: read the id from the URL (product.html?id=1)
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');

  // if there is no id, or it is not a number, there is nothing to load
  if (id === null || isNaN(Number(id))) {
    box.innerHTML = '<p>Product not found.</p><p><a href="index.html">Back to catalog</a></p>';
    return;
  }

  // Step 3.2: call GET /api/catalog/products/{id}
  const res = await apiFetch('/api/catalog/products/' + id);
  if (!res) return;   // apiFetch already showed the banner

  // Step 3.3: the contract sends 404 when the product does not exist
  if (res.status === 404) {
    box.innerHTML = '<p>Product not found.</p><p><a href="index.html">Back to catalog</a></p>';
    return;
  }
  if (!res.ok) {
    box.innerHTML = '<p>Could not load the product.</p>';
    return;
  }

  // here the product is the JSON itself, NOT inside "data"
  const p = await res.json();

  // Step 3.4: show the details + the add to cart row
  // if the stock is 0, the button is disabled
  const soldOut = p.stock <= 0;
  box.innerHTML =
    `<div class="card">
       <h2>${escapeHtml(p.name)}</h2>
       <p>Price: $${Number(p.price).toFixed(2)}</p>
       <p>In stock: ${p.stock}</p>
       <div class="cart-row">
         <input id="qty" type="number" min="1" max="${p.stock}" value="1" ${soldOut ? 'disabled' : ''}>
         <button id="add-btn" type="button" ${soldOut ? 'disabled' : ''}>Add to cart</button>
       </div>
       <div id="cart-message"></div>
     </div>
     <p><a href="index.html">Back to catalog</a></p>`;

  document.getElementById('add-btn').addEventListener('click', () => addToCart(p.id));
}

// Step 3.5: POST /api/cart  (this endpoint belongs to the cart module, see contracts/cart.md)
async function addToCart(productId) {
  const msg = document.getElementById('cart-message');
  const qty = Number(document.getElementById('qty').value);

  // simple check before sending (the server checks again with a 422)
  if (!Number.isInteger(qty) || qty < 1) {
    msg.textContent = 'Please enter a quantity of 1 or more.';
    return;
  }

  const res = await apiFetch('/api/cart', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product_id: productId, qty: qty }),
  });
  if (!res) return;   // 503 or network error, the banner is already shown

  // Step 3.6: show a message for each status code from the contract
  if (res.status === 201) {
    msg.textContent = 'Added to cart.';
  } else if (res.status === 401) {
    msg.innerHTML = 'Please <a href="/auth/login.html">log in</a> first.';
  } else if (res.status === 404) {
    msg.textContent = 'This product does not exist anymore.';
  } else if (res.status === 422) {
    msg.textContent = 'Invalid quantity.';
  } else {
    msg.textContent = 'Something went wrong, please try again later.';
  }
}

document.addEventListener('DOMContentLoaded', loadProduct);