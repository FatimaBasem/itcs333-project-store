
// Wait until the page is loaded, then connect the forms to their handlers
document.addEventListener('DOMContentLoaded', init);

function init() {
  // The same file is used by both pages, so only connect the form that exists
  const registerForm = document.getElementById('register-form');
  if (registerForm) registerForm.addEventListener('submit', handleRegister);

  const loginForm = document.getElementById('login-form');
  if (loginForm) loginForm.addEventListener('submit', handleLogin);
}

// Show an error message under the form 
function showMessage(text) {
  const box = document.getElementById('message');
  box.textContent = text;
  box.style.color = 'red';
}

// ---------- Register form ----------
async function handleRegister(e) {
  e.preventDefault();   // stop the page from reloading on submit

  // Read the values from the form fields
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;
  const confirm  = document.getElementById('confirm').value;

  // Check the fields before sending anything to the server
  if (username === '' || password === '') {
    showMessage('Please fill all fields');
    return;
  }
  if (password !== confirm) {
    showMessage('Passwords do not match');
    return;
  }

  // Send the data as JSON to POST /api/auth/register
  const res = await apiFetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username, password: password })
  });
  if (!res) return;   // apiFetch returns null when the service is down (it shows a banner)

  // Check the status code of the response
  if (res.status === 201) {
    window.location.href = 'login.html';          // account created -> go to login
  } else if (res.status === 409) {
    showMessage('Username is already taken');
  } else {
    showMessage('Something went wrong, try again');
  }
}

// ---------- Login form ----------
async function handleLogin(e) {
  e.preventDefault();   // stop the page from reloading on submit

  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;

  if (username === '' || password === '') {
    showMessage('Please fill all fields');
    return;
  }

  // Send the data as JSON to POST /api/auth/login
  const res = await apiFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username, password: password })
  });
  if (!res) return;

  if (res.status === 200) {
    window.location.href = '../index.html';       // logged in -> go to the home page
  } else if (res.status === 401) {
    showMessage('Wrong username or password');
  } else {
    showMessage('Something went wrong, try again');
  }
}