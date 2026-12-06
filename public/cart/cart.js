'use strict'; // strict mode, catches common mistakes

const API_BASE = '/api/cart'; // cart API (module 3)
const CATALOG_API = '/api/catalog/products'; // products API (module 2)

let productNames = {}; // product id -> product name

const addForm = document.getElementById('addForm'); // the add form
addForm.addEventListener('submit', addToCart); // run addToCart when the form is submitted

loadProductNames().then(fetchAndDisplayCart); // load names first, then show the cart

async function loadProductNames() { // gets product names from module 2
  const response = await apiFetch(CATALOG_API); // apiFetch from app.js, returns null if the service is down
  if (!response || response.status !== 200) return; // no names, the cart still works
  try {
    const result = await response.json(); // read the JSON reply
    (result.data || []).forEach(p => { productNames[p.id] = p.name; }); // save each name by its id
  } catch (error) {
    console.log('Could not read product names:', error); // bad JSON
  }
}

async function fetchAndDisplayCart() { // gets the cart and shows it in a table
  const container = document.getElementById('cart-list'); // where the table goes
  const totalDiv = document.getElementById('cart-total'); // where the total goes

  try {
    let response = await fetch(API_BASE); // GET /api/cart

    if (response.status === 401) { // check the user is not logged in
      container.innerHTML = '<p>Please <a href="../index.html">log in</a> to see your cart.</p>';
      totalDiv.innerHTML = ''; // clear the total
      return; // stop here
    }

    if (response.status === 503) { // check the cart service is down
      showBanner('The cart service is temporarily unavailable.'); // showBanner from app.js
      container.innerHTML = ''; // clear the list
      return; // stop here
    }

    if (response.status === 200) { // check the request worked
      let result = await response.json(); // read the JSON reply
      container.innerHTML = ''; // clear old content

      if (!result.data || result.data.length === 0) { // check the cart is empty
        container.innerHTML = '<p>Your cart is empty.</p>';
        totalDiv.innerHTML = ''; // clear the total
        return; // stop here
      }

      const table = document.createElement('table'); // create the table
      table.innerHTML = `
        <tr>
          <th>Product</th><th>Unit price</th><th>Qty</th><th>Subtotal</th><th>Actions</th>
        </tr>`; // header row

      result.data.forEach(line => { // one row for each cart line
        const name = productNames[line.product_id]
          ? escapeHtml(productNames[line.product_id])
          : 'Product #' + line.product_id; // show the name, or the id if no name

        const tr = document.createElement('tr'); // create the row
        tr.innerHTML = `
          <td>${name}</td>
          <td>$${Number(line.unit_price).toFixed(2)}</td>
          <td><input type="number" min="1" value="${line.qty}" id="qty-${line.id}"></td>
          <td>$${Number(line.subtotal).toFixed(2)}</td>
          <td>
            <button onclick="updateQty(${line.id})">Update</button>
            <button onclick="removeLine(${line.id})">Remove</button>
          </td>`; // name, price, qty box, subtotal, buttons
        table.appendChild(tr); // add the row to the table
      });

      container.appendChild(table); // show the table on the page
      totalDiv.innerHTML = `<strong>Total: $${Number(result.total).toFixed(2)}</strong>`; // show the total
    } else { // any other status
      console.log('Error: Status', response.status); // log the status
      container.innerHTML = '<p>Error loading cart.</p>';
    }
  } catch (error) { // no connection or bad JSON
    console.log('Error fetching cart:', error);
    container.innerHTML = '<p>Network error or server unavailable.</p>';
  }
}

async function addToCart(e) { // adds a product to the cart
  e.preventDefault(); // stop the page from reloading

  const data = {
    product_id: parseInt(document.getElementById('product_id').value), // product id from the form
    qty: parseInt(document.getElementById('qty').value) // quantity from the form
  };

  if (isNaN(data.product_id) || data.product_id < 1 || isNaN(data.qty) || data.qty < 1) { // check both are numbers >= 1
    showMessage('Please enter a valid product ID and a quantity of at least 1.');
    return; // stop here
  }

  try {
    let response = await fetch(API_BASE, {
      method: 'POST', // POST /api/cart
      headers: { 'Content-Type': 'application/json' }, // we send JSON
      body: JSON.stringify(data) // convert the object to JSON text
    });
    let result = await response.json(); // read the JSON reply

    if (response.status === 201) { // check the item was added
      showMessage('Item added to cart!', true);
      addForm.reset(); // clear the form
      fetchAndDisplayCart(); // refresh the table
    } else if (response.status === 401) { // check not logged in
      showMessage('Please log in first.');
    } else if (response.status === 404) { // check product does not exist
      showMessage('Product not found.');
    } else if (response.status === 422) { // check invalid input
      showMessage('Invalid input: ' + JSON.stringify(result.fields || {}));
    } else { // any other error
      showMessage('Error: ' + (result.error || 'Could not add item'));
    }
  } catch (error) { // no connection or bad JSON
    console.log('Error adding item:', error);
    showMessage('Network error. Check your connection.');
  }
}

async function updateQty(id) { // changes the quantity of one line
  const qty = parseInt(document.getElementById('qty-' + id).value); // new qty from the row's box

  if (isNaN(qty) || qty < 1) { // check qty is a number >= 1
    showMessage('Quantity must be at least 1.');
    return; // stop here
  }

  try {
    let response = await fetch(API_BASE + '/' + id, {
      method: 'PATCH', // PATCH /api/cart/{id}
      headers: { 'Content-Type': 'application/json' }, // we send JSON
      body: JSON.stringify({ qty: qty }) // the new qty as JSON
    });

    if (response.status === 200) { // check the update worked
      showMessage('Quantity updated.', true);
      fetchAndDisplayCart(); // refresh the table
    } else if (response.status === 404) { // check the line is gone
      showMessage('This item is no longer in your cart.');
      fetchAndDisplayCart(); // refresh the table
    } else { // any other error
      let result = await response.json(); // read the error
      showMessage('Error: ' + (result.error || 'Update failed'));
    }
  } catch (error) { // no connection or bad JSON
    console.log('Update error:', error);
    showMessage('Network error during update.');
  }
}

async function removeLine(id) { // removes one line from the cart
  if (!confirm('Remove this item from your cart?')) return; // ask first, stop if the user says no

  try {
    let response = await fetch(API_BASE + '/' + id, { method: 'DELETE' }); // DELETE /api/cart/{id}

    if (response.status === 200) { // check the delete worked
      showMessage('Item removed.', true);
    } else if (response.status === 404) { // check the line was already deleted
      showMessage('Item was already removed.');
    } else { // any other error
      showMessage('Server error. Could not remove item.');
    }
    fetchAndDisplayCart(); // refresh the table
  } catch (error) { // no connection
    console.log('Delete error:', error);
    showMessage('Network error. Please check your connection.');
  }
}

function showMessage(text, isSuccess = false) { // shows a message above the cart
  const msgDiv = document.getElementById('cart-message'); // the message area
  if (msgDiv) { // check the area exists
    msgDiv.innerHTML = `<p style="color: ${isSuccess ? 'green' : 'red'}">${escapeHtml(text)}</p>`; // green for success, red for error
  }
}
