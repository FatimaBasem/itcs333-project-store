'use strict';

// Run when the HTML page is ready
document.addEventListener('DOMContentLoaded', initAdmin);

// Display a status message
function adminMessage(message, type = '') {
    const status = document.getElementById('status-message');

    status.textContent = message;
    status.className = type;
}

// Check admin access
async function initAdmin() {
    const res = await apiFetch('/api/auth/me');

    if (!res) {
        adminMessage('Unable to check admin access.', 'error');
        return;
    }

    if (res.status === 401) {
        adminMessage('Please log in first.', 'error');
        return;
    }

    if (!res.ok) {
        adminMessage('Unable to check admin access.', 'error');
        return;
    }

    const user = await res.json();

    if (Number(user.is_admin) !== 1) {
        adminMessage('Access denied. Admins only.', 'error');
        return;
    }

    adminMessage('Welcome, ' + user.username, 'success');

    const sections = document.querySelectorAll('main section');

    for (const section of sections) {
        section.hidden = false;
    }


    if (await loadAdminCatalog()) {

        document.getElementById('product-form')
            .addEventListener('submit', saveAdminProduct);

        document.getElementById('cancel-edit')
            .addEventListener('click', resetAdminForm);

        document.getElementById('product-fields').disabled = false;
    }


    // Enable sales report refresh
    const refreshButton = document.getElementById('refresh-sales');

    refreshButton.addEventListener('click', loadAdminSales);
    refreshButton.disabled = false;

    await loadAdminSales();

}

// Load categories from the Catalog API
async function loadAdminCategories() {
    const res = await apiFetch('/api/catalog/categories');

    if (!res || !res.ok) {
        adminMessage('Could not load categories.', 'error');
        return false;
    }

    const body = await res.json();
    const select = document.getElementById('category');

    select.innerHTML = '<option value="">Select Category</option>';

    for (const category of body.data) {
        const option = document.createElement('option');

        option.value = category.id;
        option.textContent = category.name;

        select.appendChild(option);
    }

    return true;
}


// Load products from the Catalog API
async function loadAdminProducts() {
    const res = await apiFetch('/api/catalog/products');

    if (!res || !res.ok) {
        adminMessage('Could not load products.', 'error');
        return false;
    }

    const body = await res.json();
    const rows = document.getElementById('product-rows');

    rows.innerHTML = '';

    document.getElementById('total-products').textContent =
        body.data.length;

    for (const product of body.data) {
        const row = document.createElement('tr');

        const values = [
            product.id,
            product.name,
            product.category_id,
            '$' + Number(product.price).toFixed(2),
            product.stock
        ];

        for (const value of values) {
            const cell = document.createElement('td');
            cell.textContent = value;
            row.appendChild(cell);
        }

        const actions = document.createElement('td');

        // Edit button
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.textContent = 'Edit';

        editButton.addEventListener('click', function () {
            editAdminProduct(product);
        });

        // Delete button
        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.textContent = 'Delete';
        deleteButton.className = 'delete-btn';

        deleteButton.addEventListener('click', function () {
            deleteAdminProduct(product.id);
        });

        actions.appendChild(editButton);
        actions.appendChild(deleteButton);

        row.appendChild(actions);

        rows.appendChild(row);
    }

    return true;
}


// Load admin catalog data
async function loadAdminCatalog() {
    try {
        const categoriesLoaded = await loadAdminCategories();
        const productsLoaded = await loadAdminProducts();

        return categoriesLoaded && productsLoaded;
    } catch (error) {
        adminMessage('Could not load catalog data.', 'error');
        return false;
    }
}

// Add or update a product
async function saveAdminProduct(event) {
    event.preventDefault();

    const product = {
        category_id: Number(document.getElementById('category').value),
        name: document.getElementById('name').value.trim(),
        price: Number(document.getElementById('price').value),
        stock: Number(document.getElementById('stock').value)
    };

    const id = document.getElementById('product-id').value;

    const url = id
        ? '/api/admin/products/' + id
        : '/api/admin/products';

    const method = id ? 'PUT' : 'POST';

    const res = await apiFetch(url, {
        method: method,
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(product)
    });

    if (!res) {
        adminMessage('Could not confirm save. Refresh and check.', 'error');
        return;
    }

    if (res.status === 422) {
        adminMessage('Invalid product information.', 'error');
        return;
    }

    if (!res.ok) {
        adminMessage('Could not save product.', 'error');
        return;
    }

    resetAdminForm();

    if (await loadAdminCatalog()) {
        adminMessage(
            id ? 'Product updated successfully.' : 'Product added successfully.',
            'success'
        );
    } else {
        adminMessage('Product saved, but the catalog could not be refreshed.', 'error');
    }
}

// Reset the product form
function resetAdminForm() {
    document.getElementById('product-form').reset();
    document.getElementById('product-id').value = '';
    document.getElementById('form-title').textContent = 'Add Product';
}

// Fill the form with existing product data
function editAdminProduct(product) {
    document.getElementById('product-id').value = product.id;
    document.getElementById('name').value = product.name;
    document.getElementById('category').value = product.category_id;
    document.getElementById('price').value = product.price;
    document.getElementById('stock').value = product.stock;

    document.getElementById('form-title').textContent = 'Edit Product';

    window.scrollTo(0, 0);
}

// Delete a product
async function deleteAdminProduct(id) {

    if (!confirm('Are you sure you want to delete this product?')) {
        return;
    }

    const res = await apiFetch('/api/admin/products/' + id, {
        method: 'DELETE'
    });

    if (!res) {
        adminMessage('Could not confirm deletion. Refresh and check.', 'error');
        return;
    }

    if (res.status === 404) {
        adminMessage('Product not found.', 'error');
        return;
    }

    if (res.status === 409) {
        adminMessage(
            'This product is in orders or carts and cannot be deleted.',
            'error'
        );
        return;
    }

    if (!res.ok) {
        adminMessage('Could not delete product.', 'error');
        return;
    }

    try {
        const body = await res.json();

        if (body.deleted !== true) {
            adminMessage('Could not delete product.', 'error');
            return;
        }
    } catch (error) {
        adminMessage('Could not confirm deletion.', 'error');
        return;
    }

    resetAdminForm();

    if (await loadAdminCatalog()) {
        adminMessage('Product deleted successfully.', 'success');
    } else {
        adminMessage('Product deleted, but the catalog could not be refreshed.', 'error');
    }
}

// Load the sales report
async function loadAdminSales() {
    const res = await apiFetch('/api/admin/reports/sales');

    if (!res || !res.ok) {
        adminMessage('Could not load sales report.', 'error');
        return false;
    }

    const body = await res.json();
    const rows = document.getElementById('sales-rows');

    rows.innerHTML = '';

    document.getElementById('total-revenue').textContent =
        '$' + Number(body.revenue).toFixed(2);

    for (const sale of body.data) {
        const row = document.createElement('tr');

        const values = [
            sale.order_id,
            sale.user_id,
            '$' + Number(sale.total).toFixed(2),
            sale.created_at
        ];

        for (const value of values) {
            const cell = document.createElement('td');
            cell.textContent = value;
            row.appendChild(cell);
        }

        rows.appendChild(row);
    }

    if (body.data.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');

        cell.colSpan = 4;
        cell.textContent = 'No sales records yet.';

        row.appendChild(cell);
        rows.appendChild(row);
    }

    return true;
}