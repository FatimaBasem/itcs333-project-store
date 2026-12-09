
async function logoutUser() {
  // Send a logout request to the server
  await apiFetch('/api/auth/logout', { method: 'POST' });

  // Redirect the user to the login page
  window.location.href = '/auth/login.html';
}

// Connect the logout button to its handler
const logoutBtn = document.getElementById('logout-btn');
if (logoutBtn) logoutBtn.addEventListener('click', logoutUser);