/**
 * Login page (login.html).
 * Replaces the old "choose a role" buttons with a real email + password login.
 * The server decides the role; the page only redirects to the right home page.
 */
import { api, isMockBackend } from '../core/api.js';
import { DEMO_ACCOUNTS } from '../core/mock-backend.js';
import { el } from '../core/dom.js';
import { redirectAfterLogin, setupPasswordToggles, setBusy } from './auth-shared.js';

const form = document.getElementById('loginForm');
const errorBox = document.getElementById('loginError');
const infoBox = document.getElementById('loginInfo');
const submitBtn = document.getElementById('loginBtn');

function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
}

function showDemoAccounts() {
    if (!isMockBackend) return;
    const list = document.getElementById('demoAccountList');
    for (const account of DEMO_ACCOUNTS) {
        list.append(el('li', {},
            el('span', { class: 'text-capitalize', text: `${account.role}: ` }),
            el('code', { text: account.email }), ' / ', el('code', { text: account.password })
        ));
    }
    document.getElementById('demoAccounts').hidden = false;
}

let ready = false;

async function onSubmit(event) {
    event.preventDefault();
    if (!ready) return;
    showError('');
    form.classList.add('was-validated');
    if (!form.checkValidity()) return;

    setBusy(submitBtn, true, 'Logging in...');
    try {
        const user = await api.auth.login({
            email: form.email.value.trim(),
            password: form.password.value
        });
        redirectAfterLogin(user);
    } catch (error) {
        // BACKEND: the server returns 429 after too many attempts (rate limiting).
        showError(error.status === 429
            ? 'Too many login attempts. Please wait a few minutes and try again.'
            : error.message || 'Login failed. Please try again.');
        form.password.value = '';
        form.password.focus();
        setBusy(submitBtn, false);
    }
}

async function init() {
    // Already logged in? Go straight to the right page.
    try {
        const user = await api.auth.me();
        if (user) {
            redirectAfterLogin(user);
            return;
        }
    } catch {
        // Server not reachable: still show the form.
    }

    const params = new URLSearchParams(window.location.search);
    if (params.has('signedOut')) {
        infoBox.textContent = 'You have been signed out.';
        infoBox.hidden = false;
    } else if (params.has('next')) {
        infoBox.textContent = 'Please log in to continue.';
        infoBox.hidden = false;
    }

    setupPasswordToggles();
    showDemoAccounts();
    ready = true;
    submitBtn.disabled = false;
}

form.addEventListener('submit', onSubmit);
init();
