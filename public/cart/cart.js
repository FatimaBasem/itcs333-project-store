'use strict'; // strict mode, catches common mistakes

const API_BASE = '/api/cart'; // cart API (module 3)
const CATALOG_API = '/api/catalog/products'; // products API (module 2)

let productNames = {}; // product id -> product name

const checkoutBtn = document.getElementById('checkout-btn'); // the checkout button
if (checkoutBtn) checkoutBtn.addEventListener('click', checkout); // run checkout when the button is clicked

if (document.getElementById('cart-body')) { // only on the cart page
  loadProductNames().then(fetchAndDisplayCart); // load names first, then show the cart
}

async function loadProductNames() { // gets product names from module 2
  const response = await apiFetch(CATALOG_API); // apiFetch from app.js, returns null if the service is down
  if (!response || response.status !== 200) return; // no names, the cart still works
  const result = await response.json(); // read the JSON reply
  (result.data || []).forEach(p => { productNames[p.id] = p.name; }); // save each name by its id
}

function showEmpty(html) { // hides the table and shows a text instead
  document.getElementById('cart-body').innerHTML = ''; // remove old rows
  document.getElementById('cart-table').hidden = true; // hide the table
  const emptyP = document.getElementById('cart-empty'); // the "empty" paragraph
  emptyP.innerHTML = html; // put the text in it
  emptyP.hidden = false; // show it
  document.getElementById('cart-total').textContent = '0.00'; // reset the total
  checkoutBtn.disabled = true; // nothing to check out
}

async function fetchAndDisplayCart() { // gets the cart and shows it in the table
  const response = await apiFetch(API_BASE); // GET /api/cart
  if (!response) return showEmpty(''); // service down: apiFetch already showed the banner

  if (response.status === 401) { // the user is not logged in
    return showEmpty('Please <a href="../auth/login.html">log in</a> to see your cart.');
  }
  if (response.status !== 200) { // any other problem
    return showMessage('Error loading cart.');
  }

  const result = await response.json(); // read the JSON reply
  if (result.data.length === 0) { // the cart is empty
    return showEmpty('Your cart is empty.');
  }

  const tbody = document.getElementById('cart-body'); // where the rows go
  tbody.innerHTML = ''; // clear old rows

  result.data.forEach(line => { // one row for each cart line
    const name = productNames[line.product_id]
      ? escapeHtml(productNames[line.product_id])
      : 'Product #' + Number(line.product_id); // show the name, or the id if no name

    const tr = document.createElement('tr'); // create the row
    tr.innerHTML = `
      <td>${name}</td>
      <td>${Number(line.unit_price).toFixed(2)}</td>
      <td><input type="number" min="1" value="${Number(line.qty)}"></td>
      <td>${Number(line.subtotal).toFixed(2)}</td>
      <td>
        <button class="update-btn" data-id="${Number(line.id)}">Update</button>
        <button class="remove-btn" data-id="${Number(line.id)}">Remove</button>
      </td>`; // the line id is saved on each button in data-id

    tr.querySelector('.update-btn').addEventListener('click', updateQty); // Update button -> updateQty
    tr.querySelector('.remove-btn').addEventListener('click', removeLine); // Remove button -> removeLine
    tbody.appendChild(tr); // add the row to the table body
  });

  document.getElementById('cart-table').hidden = false; // show the table
  document.getElementById('cart-empty').hidden = true; // hide the "empty" text
  document.getElementById('cart-total').textContent = Number(result.total).toFixed(2); // only the number
  checkoutBtn.disabled = false; // cart has items, allow checkout
}

async function addToCart(productId, qty = 1) { // adds a product (call it from the catalog page's "Add to cart" button)
  const response = await apiFetch(API_BASE, {
    method: 'POST', // POST /api/cart
    headers: { 'Content-Type': 'application/json' }, // we send JSON
    body: JSON.stringify({ product_id: parseInt(productId), qty: parseInt(qty) }) // the data as JSON
  });
  if (!response) return; // service down, banner already shown

  if (response.status === 201) { // the item was added
    showMessage('Item added to cart!', true);
    if (document.getElementById('cart-body')) fetchAndDisplayCart(); // refresh the table if we are on the cart page
  } else {
    showMessage('Could not add the item.');
  }
}

async function updateQty(e) { // changes the quantity of one line
  const id = e.target.dataset.id; // the line id from the button's data-id
  const qty = parseInt(e.target.closest('tr').querySelector('input').value); // the qty box in the same row

  if (isNaN(qty) || qty < 1) { // check qty is a number >= 1
    return showMessage('Quantity must be at least 1.');
  }

  const response = await apiFetch(API_BASE + '/' + id, {
    method: 'PATCH', // PATCH /api/cart/{id}
    headers: { 'Content-Type': 'application/json' }, // we send JSON
    body: JSON.stringify({ qty: qty }) // the new qty as JSON
  });
  if (!response) return; // service down, banner already shown

  if (response.status === 200) showMessage('Quantity updated.', true);
  else showMessage('Could not update the quantity.');
  fetchAndDisplayCart(); // refresh the table
}

async function removeLine(e) { // removes one line from the cart
  const id = e.target.dataset.id; // the line id from the button's data-id
  if (e.target.dataset.confirm !== 'yes') { // first click: ask on the button itself
    e.target.dataset.confirm = 'yes'; // remember that the user clicked once
    e.target.textContent = 'Sure?'; // change the button text
    return; // stop here, wait for the second click
  }

  const response = await apiFetch(API_BASE + '/' + id, { method: 'DELETE' }); // DELETE /api/cart/{id}

  if (!response) return; // service down, banner already shown

  if (response.status === 200) showMessage('Item removed.', true);
  else showMessage('Could not remove the item.');
  fetchAndDisplayCart(); // refresh the table
}

async function checkout() { // turns the cart into an order (module 4)
  checkoutBtn.disabled = true; // stop double clicks while we wait
  const response = await apiFetch('/api/orders', { method: 'POST' }); // POST /api/orders
  if (!response) { checkoutBtn.disabled = false; return; } // orders module down, banner already shown

  if (response.status === 201) { // the order was placed
    const result = await response.json(); // read the order
    showMessage('Order #' + result.id + ' placed! Total: ' + Number(result.total).toFixed(2) + ' $', true);
  } else {
    showMessage('Checkout failed. Please try again.');
  }
  fetchAndDisplayCart(); // refresh: empty after a good order
}

function showMessage(text, isSuccess = false) { // success -> green box, error -> red banner
  const msgDiv = document.getElementById('cart-msg'); // the green message box
  if (isSuccess) { // success message
    hideBanner(); // hide an old error (hideBanner is in app.js)
    msgDiv.textContent = text; // put the text in the box
    msgDiv.style.display = 'block'; // show it (the CSS hides it by default)
    setTimeout(() => { msgDiv.style.display = 'none'; }, 3000); // hide it again after 3 seconds
  } else { // error message
    msgDiv.style.display = 'none'; // hide an old success message
    showBanner(text); // red banner (showBanner is in app.js)
  }
}
