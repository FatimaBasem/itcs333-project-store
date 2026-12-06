document.addEventListener('DOMContentLoaded', init);

function init() {
  const registerForm = document.getElementById('register-form');
  if (registerForm) registerForm.addEventListener('submit', handleRegister);

  const loginForm = document.getElementById('login-form');
  if (loginForm) loginForm.addEventListener('submit', handleLogin);
}

function showMessage(text) {
  const box = document.getElementById('message');
  box.textContent = text;
  box.style.color = 'red';
}

async function handleRegister(e) {
  e.preventDefault();

  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;
  const confirm  = document.getElementById('confirm').value;

  if (username === '' || password === '') {
    showMessage('Please fill all fields');
    return;
  }
  if (password !== confirm) {
    showMessage('Passwords do not match');
    return;
  }

  const res = await apiFetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username, password: password })
  });
  if (!res) return;

  if (res.status === 201) {
    window.location.href = 'login.html';
  } else if (res.status === 409) {
    showMessage('Username is already taken');
  } else {
    showMessage('Something went wrong, try again');
  }
}

async function handleLogin(e) {
  e.preventDefault();

  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;

  if (username === '' || password === '') {
    showMessage('Please fill all fields');
    return;
  }

  const res = await apiFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username, password: password })
  });
  if (!res) return;

  if (res.status === 200) {
    window.location.href = '../index.html';
  } else if (res.status === 401) {
    showMessage('Wrong username or password');
  } else {
    showMessage('Something went wrong, try again');
  }
}