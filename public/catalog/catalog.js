// catalog page script
// Step 1: load products and show them as cards
// Step 2: category filter + search
// Step 3: each card has a link to product.html?id=...

// Step 2.1: fill the category dropdown from GET /api/catalog/categories
async function loadCategories() {
  const res = await apiFetch('/api/catalog/categories');
  if (!res) return;

  const body = await res.json();
  if (!res.ok || !body.data) return;   // the filter just stays on "All categories"

  const select = document.getElementById('category-filter');
  body.data.forEach((c) => {
    // value = category id (this is what we send to the API), text = category name
    select.innerHTML += `<option value="${c.id}">${escapeHtml(c.name)}</option>`;
  });
}

async function loadCatalog() {
  // Step 2.2: read what the user chose in the filter and the search box
  const categoryId = document.getElementById('category-filter').value;
  const q = document.getElementById('search-box').value.trim();

  // Step 2.3: build the URL, add each parameter only if the user filled it
  let url = '/api/catalog/products';
  const params = [];
  if (categoryId !== '') {
    params.push('category_id=' + categoryId);
  }
  if (q !== '') {
    params.push('q=' + encodeURIComponent(q));   // encodeURIComponent makes spaces/symbols safe for a URL
  }
  if (params.length > 0) {
    url += '?' + params.join('&');
  }

  // Step 1.1: call the API with apiFetch (from app.js, it shows a banner on 503 / network errors)
  const res = await apiFetch(url);
  if (!res) return;   // apiFetch already showed the banner

  // Step 1.2: read the JSON, the products are inside body.data (see the contract)
  const body = await res.json();
  const list = document.getElementById('catalog-list');

  // Step 1.3: if the server sent an error, show a message and stop
  if (!res.ok || !body.data) {
    list.innerHTML = '<p>Could not load the products.</p>';
    return;
  }

  // Step 1.4: no products case
  if (body.data.length === 0) {
    list.innerHTML = '<p>No products found.</p>';
    return;
  }

  // Step 1.5: build one card per product
  // escapeHtml (from app.js) makes sure the name cannot inject HTML into the page
  list.innerHTML = body.data.map((p) =>
    `<div class="card">
       <h3>${escapeHtml(p.name)}</h3>
       <p>Price: $${Number(p.price).toFixed(2)}</p>

       <p>In stock: ${p.stock}</p>
       <p>
        <a href="product.html?id=${p.id}">View details</a>
       </p>

       <button type="button" class="quick-add-btn"
               data-id="${Number(p.id)}"
               ${Number(p.stock) <= 0 ? 'disabled' : ''}>
         Add to cart
       </button>

       <p class="quick-add-message" role="status"></p>

     </div>`
  ).join('');


  list.querySelectorAll('.quick-add-btn').forEach(button => {
    button.addEventListener('click', () => {
      addToCartFromCatalog(button);
    });
  });
}

// Add one product directly from the catalog
async function addToCartFromCatalog(button) {
  const productId = Number(button.dataset.id);
  const message = button.parentElement.querySelector('.quick-add-message');

  button.disabled = true;
  message.textContent = '';

  const res = await apiFetch('/api/cart', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      product_id: productId,
      qty: 1
    })
  });

  button.disabled = false;

  if (!res) {
    message.textContent = 'Could not confirm addition. Check your cart.';
    message.className = 'quick-add-message error';
    return;
  }

  if (res.status === 201) {
    message.textContent = 'Product added to cart successfully.';
    message.className = 'quick-add-message success';
  } else if (res.status === 401) {
    message.textContent = 'Please log in first.';
    message.className = 'quick-add-message error';
  } else if (res.status === 404) {
    message.textContent = 'Product not found.';
    message.className = 'quick-add-message error';
  } else if (res.status === 422) {
    message.textContent = 'Cannot add this quantity to the cart.';
    message.className = 'quick-add-message error';
  } else {
    message.textContent = 'Could not add product to cart.';
    message.className = 'quick-add-message error';
  }
}

// Step 2.4: reload the products when the user changes something
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('category-filter').addEventListener('change', loadCatalog);
  document.getElementById('search-btn').addEventListener('click', loadCatalog);
  // also search when pressing Enter inside the search box
  document.getElementById('search-box').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      loadCatalog();
    }
  });

  // Step 1.6: first load (categories for the dropdown + all products)
  loadCategories();
  loadCatalog();
});