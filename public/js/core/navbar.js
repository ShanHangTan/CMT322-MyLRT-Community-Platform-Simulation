/**
 * Shared role-based navigation bar (one navbar for every page).
 *
 * How to use it in a page:
 *   <div id="site-navbar" data-variant="public" data-active="dashboard"></div>
 *   <script type="module" src="js/core/navbar.js"></script>
 *
 *   data-variant       "public" (default) or "admin"
 *   data-active        key from PAGES below, so the current page's link is highlighted
 *   data-require-role  optional, comma-separated roles allowed on the page, e.g. "member" or "admin".
 *                      Visitors are sent to the login page, other roles to their own home page.
 *
 * IMPORTANT: hiding links and redirecting in the browser is for convenience only.
 * BACKEND: the Express server must also check the role (requireRole middleware) on
 * both the admin pages and every /api/admin route.
 *
 * Other scripts can wait for the logged-in user:
 *   import { navbarReady } from '../core/navbar.js';
 *   const { user, allowed } = await navbarReady;
 */
import { api } from './api.js';
import { el, icon } from './dom.js';

const PAGES = {
    dashboard:     { href: 'dashboard.html', label: 'Dashboard' },
    map:           { href: 'map.html', label: 'Live Map' },
    feedback:      { href: 'feedback.html', label: 'Submit Feedback' },
    tracker:       { href: 'tracker.html', label: 'Track Ticket' },
    adminPanel:    { href: 'admin-monitoring.html', label: 'Admin Panel' },
    analytics:     { href: 'admin-monitoring.html', label: 'Analytics' },
    tickets:       { href: 'admin-monitoring.html#reports-heading', label: 'Manage Tickets' },
    announcements: { href: 'admin-announcement.html', label: 'Publish Updates' },
    publicSite:    { href: 'dashboard.html', label: 'Public Site' }
};

// Which links each role sees.
const MENUS = {
    public: {
        visitor: ['dashboard', 'map'],
        member: ['dashboard', 'map', 'feedback', 'tracker'],
        admin: ['dashboard', 'map', 'adminPanel']
    },
    admin: ['analytics', 'tickets', 'announcements', 'publicSite']
};

const HOME_BY_ROLE = { admin: 'admin-monitoring.html', member: 'dashboard.html' };

function navItem(key, activeKey) {
    const page = PAGES[key];
    const isActive = key === activeKey;
    return el('li', { class: 'nav-item' },
        el('a', {
            class: `nav-link${isActive ? ' active' : ''}`,
            href: page.href,
            'aria-current': isActive ? 'page' : null,
            text: page.label
        })
    );
}

async function signOut(button) {
    button.disabled = true;
    try {
        try {
            await api.auth.logout();
        } catch (error) {
            // A stale CSRF token (403) clears the cached token in api.js; retry once with a fresh token.
            if (error.status === 403) await api.auth.logout();
            else throw error;
        }
        window.location.href = 'login.html?signedOut=1';
    } catch (error) {
        console.warn('Sign out failed:', error);
        button.disabled = false;
        window.alert('Could not sign out. Your session may still be active—please check your connection and try again.');
    }
}

function renderNavbar(host, { variant, active, user }) {
    const role = user?.role || 'visitor';
    const isAdminBar = variant === 'admin';
    const keys = isAdminBar ? MENUS.admin : (MENUS.public[role] || MENUS.public.visitor);

    const brandLogo = el('img', { class: 'brand-logo', src: 'images/logo-white.png', alt: '' });
    brandLogo.addEventListener('error', () => brandLogo.remove()); // hide the logo if the file is missing

    const brand = el('a', { class: 'navbar-brand', href: isAdminBar ? 'admin-monitoring.html' : 'dashboard.html' },
        brandLogo, 'myLRT',
        isAdminBar ? el('span', { class: 'admin-brand-tag', text: 'ADMIN' }) : null
    );

    const menuId = 'siteNavMenu';
    const toggler = el('button', {
        class: 'navbar-toggler', type: 'button',
        'aria-controls': menuId, 'aria-expanded': 'false', 'aria-label': 'Toggle navigation'
    }, el('span', { class: 'navbar-toggler-icon' }));

    const list = el('ul', { class: 'navbar-nav ms-auto align-items-lg-center' },
        keys.map(key => navItem(key, active))
    );

    if (user) {
        const firstName = (user.fullName || '').split(' ')[0] || 'Account';
        const signOutButton = el('button', {
            type: 'button',
            class: isAdminBar ? 'btn btn-sm btn-danger fw-bold' : 'btn btn-sm btn-outline-light fw-bold'
        }, icon('bi-box-arrow-right', 'me-1'), isAdminBar ? 'Secure Logout' : 'Sign Out');
        signOutButton.addEventListener('click', () => signOut(signOutButton));

        list.append(
            el('li', { class: 'nav-item' }, el('span', { class: 'nav-user' }, icon('bi-person-circle'), firstName)),
            el('li', { class: 'nav-item nav-action' }, signOutButton)
        );
    } else {
        list.append(el('li', { class: 'nav-item nav-action' },
            el('a', { class: 'btn btn-sm btn-warning fw-bold', href: 'login.html', text: 'Login / Register' })
        ));
    }

    const menu = el('div', { class: 'collapse navbar-collapse', id: menuId }, list);

    // Mobile menu toggle without needing Bootstrap's JavaScript.
    toggler.addEventListener('click', () => {
        const open = menu.classList.toggle('show');
        toggler.setAttribute('aria-expanded', String(open));
    });

    const nav = el('nav', {
        class: `navbar navbar-expand-lg navbar-dark shadow-sm site-navbar${isAdminBar ? ' admin-navbar' : ''}`,
        'aria-label': isAdminBar ? 'Admin navigation' : 'Main navigation'
    }, el('div', { class: 'container' }, brand, toggler, menu));

    host.replaceChildren(nav);
}

async function init() {
    const host = document.getElementById('site-navbar');
    const settings = host?.dataset || {};

    let user = null;
    try {
        user = await api.auth.me();
    } catch (error) {
        // If the server cannot be reached, show the visitor navbar instead of breaking the page.
        console.warn('Could not check the login session:', error);
    }

    const requiredRoles = (settings.requireRole || '').split(',').map(role => role.trim()).filter(Boolean);
    if (requiredRoles.length && !(user && requiredRoles.includes(user.role))) {
        const currentPage = window.location.pathname.split('/').pop() + window.location.search;
        const target = user
            ? (HOME_BY_ROLE[user.role] || 'dashboard.html')
            : `login.html?next=${encodeURIComponent(currentPage)}`;
        window.location.replace(target);
        return { user, allowed: false };
    }

    if (host) {
        renderNavbar(host, { variant: settings.variant || 'public', active: settings.active, user });
    }
    return { user, allowed: true };
}

/** Resolves to { user, allowed } once the session has been checked and the navbar drawn. */
export const navbarReady = init();
