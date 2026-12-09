
async function logoutUser() {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/auth/login.html';
}

const logoutBtn = document.getElementById('logout-btn');
if (logoutBtn) logoutBtn.addEventListener('click', logoutUser);