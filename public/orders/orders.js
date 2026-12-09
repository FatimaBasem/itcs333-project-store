(function () {
  const page = document.body.dataset.page;

  function esc(str) {
    if (typeof window.escapeHtml === 'function') {
      return window.escapeHtml(String(str ?? ''));
    }
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showErr(msg) {
    if (typeof window.showBanner === 'function') {
      window.showBanner(msg);
      return;
    }
    const el = document.getElementById('error-banner');
    if (el) {
      el.style.display = 'block';
      el.textContent = msg;
    }
  }

  function clearErr() {
    if (typeof window.hideBanner === 'function') {
      window.hideBanner();
      return;
    }
    const el = document.getElementById('error-banner');
    if (el) {
      el.style.display = 'none';
      el.textContent = '';
    }
  }

  function friendlyError(code, status, data) {
    if (status === 401 || code === 'AUTH_REQUIRED') {
      return 'Authentication required. Please log in first.';
    }
    if (code === 'CART_EMPTY') {
      return 'Your cart is empty. Add items before placing an order.';
    }
    if (code === 'INSUFFICIENT_STOCK') {
      const pid = data && data.product_id ? ` (Product ID: ${data.product_id})` : '';
      return `Insufficient stock for one or more items${pid}.`;
    }
    if (status === 403 || code === 'FORBIDDEN') {
      return 'You do not have permission to view this order.';
    }
    if (status === 404 || code === 'NOT_FOUND') {
      return 'Order not found.';
    }
    return 'An unexpected error occurred while processing your request.';
  }

  async function callApi(path, options = {}) {
    clearErr();
    const res =
      typeof window.apiFetch === 'function'
        ? await window.apiFetch(path, options)
        : await fetch(path, { credentials: 'include', ...options });

    if (!res) {
      return { ok: false, status: 503, data: null };
    }

    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }

    if (!res.ok) {
      const code = data && data.error ? data.error : null;
      showErr(friendlyError(code, res.status, data));
      if (res.status === 401 || code === 'AUTH_REQUIRED') {
        setTimeout(() => {
          window.location.href = '../auth/login.html';
        }, 900);
      }
      return { ok: false, status: res.status, data };
    }

    return { ok: true, status: res.status, data };
  }

  async function initCheckout() {
    const btn = document.getElementById('place-order-btn');
    const statusBox = document.getElementById('checkout-status');
    if (!btn) return;

    btn.addEventListener('click', async () => {
      btn.disabled = true;
      if (statusBox) statusBox.textContent = '';

      const result = await callApi('/api/orders', { method: 'POST' });
      if (!result.ok) {
        btn.disabled = false;
        return;
      }

      const orderId = result.data && result.data.id ? encodeURIComponent(result.data.id) : '';
      if (statusBox) statusBox.textContent = 'Order placed successfully! Redirecting...';
      setTimeout(() => {
        window.location.href = orderId ? `./order.html?id=${orderId}` : './index.html';
      }, 600);
    });
  }

  async function initOrdersList() {
    const container = document.getElementById('orders-container');
    if (!container) return;

    const result = await callApi('/api/orders', { method: 'GET' });
    if (!result.ok) {
      container.innerHTML = '';
      return;
    }

    const orders = Array.isArray(result.data && result.data.data) ? result.data.data : [];
    if (orders.length === 0) {
      container.innerHTML =
        '<p>No orders found yet. <a class="btn-link" href="../catalog/index.html">Browse Catalog</a></p>';
      return;
    }

    const rows = orders
      .map((o) => {
        const id = Number(o.id);
        const total = Number(o.total).toFixed(2);
        const createdAt = esc(o.created_at);
        return `
          <tr>
            <td>#${id}</td>
            <td>$${total}</td>
            <td>${createdAt}</td>
            <td><a class="btn-link" href="./order.html?id=${encodeURIComponent(id)}">View Details</a></td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Total</th>
            <th>Created At</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  async function initOrderDetail() {
    const container = document.getElementById('order-detail-container');
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');

    if (!id || !/^\d+$/.test(id)) {
      container.innerHTML = '';
      showErr('Invalid order ID in URL.');
      return;
    }

    const result = await callApi(`/api/orders/${encodeURIComponent(id)}`, { method: 'GET' });
    if (!result.ok || !result.data) {
      container.innerHTML = '';
      return;
    }

    const order = result.data;
    const items = Array.isArray(order.items) ? order.items : [];

    const itemRows = items
      .map((item) => {
        const pid = Number(item.product_id);
        const qty = Number(item.qty);
        const price = Number(item.unit_price).toFixed(2);
        const subtotal = (qty * Number(item.unit_price)).toFixed(2);
        return `
          <tr>
            <td>#${pid}</td>
            <td>${qty}</td>
            <td>$${price}</td>
            <td>$${subtotal}</td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="meta">
        <p><strong>Order ID:</strong> #${Number(order.id)}</p>
        <p><strong>User ID:</strong> ${Number(order.user_id)}</p>
        <p><strong>Total:</strong> $${Number(order.total).toFixed(2)}</p>
        <p><strong>Created At:</strong> ${esc(order.created_at)}</p>
      </div>
      <table>
        <thead>
          <tr>
            <th>Product ID</th>
            <th>Quantity</th>
            <th>Unit Price</th>
            <th>Subtotal</th>
          </tr>
        </thead>
        <tbody>
          ${itemRows || '<tr><td colspan="4">No items in this order.</td></tr>'}
        </tbody>
      </table>
    `;
  }

  if (page === 'checkout') {
    initCheckout();
  } else if (page === 'orders-list') {
    initOrdersList();
  } else if (page === 'order-detail') {
    initOrderDetail();
  }
})();
