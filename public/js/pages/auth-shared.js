/**
 * Helpers shared by login.js, register.js and account.js.
 */

/**
 * MOVED here from register.js so register.js and account.js (change password) use the SAME rules.
 * The server checks the same rules again (src/validators/auth.validator.js).
 */
export const PASSWORD_RULES = {
    length: value => value.length >= 8 && value.length <= 64,
    letter: value => /\p{L}/u.test(value),
    number: value => /\d/.test(value),
    symbol: value => /[^\p{L}\d\s]/u.test(value)
};

/** The names of the rules this password breaks, e.g. ['number', 'symbol']. Empty = all good. */
export function passwordProblems(value) {
    return Object.entries(PASSWORD_RULES).filter(([, test]) => !test(value)).map(([name]) => name);
}

/** Tick/untick a checklist (<ul> with <li data-rule="...">) while the user types. */
export function updatePasswordChecklist(value, listElement) {
    const failing = passwordProblems(value);
    listElement.querySelectorAll('li').forEach(item => {
        item.classList.toggle('is-met', !failing.includes(item.dataset.rule));
    });
}

/** Where each role goes after logging in. */
export const HOME_BY_ROLE = { admin: 'admin-monitoring.html', member: 'dashboard.html' };

/**
 * Only follow ?next= when it points to a page on THIS site.
 * Security: prevents "open redirect" attacks such as login.html?next=https://evil.example
 */
export function safeNextUrl(raw) {
    if (!raw) return null;
    try {
        const url = new URL(raw, window.location.href);
        if (url.origin !== window.location.origin) return null;
        return url.pathname.split('/').pop() + url.search + url.hash;
    } catch {
        return null;
    }
}

export function redirectAfterLogin(user) {
    const next = safeNextUrl(new URLSearchParams(window.location.search).get('next'));
    window.location.replace(next || HOME_BY_ROLE[user.role] || 'dashboard.html');
}

/** Show/hide password buttons: <button class="password-toggle" data-target="inputId"> */
export function setupPasswordToggles() {
    document.querySelectorAll('.password-toggle').forEach(button => {
        const input = document.getElementById(button.dataset.target);
        button.addEventListener('click', () => {
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            button.setAttribute('aria-pressed', String(show));
            button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
            button.querySelector('i').className = show ? 'bi bi-eye-slash' : 'bi bi-eye';
        });
    });
}

export function setBusy(button, busy, busyText) {
    if (busy) {
        button.dataset.label = button.textContent;
        button.textContent = busyText;
    } else if (button.dataset.label) {
        button.textContent = button.dataset.label;
    }
    button.disabled = busy;
}
