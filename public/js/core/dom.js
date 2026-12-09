/**
 * Small DOM helpers.
 *
 * Security note (XSS): every piece of announcement data is inserted with textContent
 * or setAttribute through el(), never with innerHTML. Even if an admin typed
 * "<script>...</script>" into a title, it is shown as plain text.
 */

/**
 * Create an element in one line.
 *   el('a', { class: 'link', href: url, text: title })
 *   el('div', { class: 'card' }, child1, child2)
 *
 * Special keys: class, text (textContent), dataset, on<Event> (listener).
 * Other keys become attributes. null / undefined / false values are skipped.
 */
export function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);

    for (const [key, value] of Object.entries(attrs)) {
        if (value === null || value === undefined || value === false) continue;

        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key === 'dataset') Object.assign(node.dataset, value);
        else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
        else node.setAttribute(key, value === true ? '' : String(value));
    }

    for (const child of children.flat()) {
        if (child === null || child === undefined || child === false) continue;
        node.append(child instanceof Node ? child : String(child));
    }
    return node;
}

/** Decorative Bootstrap icon, hidden from screen readers. */
export function icon(name, extraClass = '') {
    return el('i', { class: `bi ${name} ${extraClass}`.trim(), 'aria-hidden': 'true' });
}

/** Put multi-line text into an element, turning "\n" into <br> safely. */
export function setMultilineText(element, value) {
    element.replaceChildren();
    String(value ?? '').split('\n').forEach((line, index) => {
        if (index) element.append(document.createElement('br'));
        element.append(document.createTextNode(line));
    });
}

/**
 * Show a loading / empty / error message inside a container.
 * kind: 'loading' | 'empty' | 'error'
 * action (optional): { label, onClick } renders a button, e.g. "Try again".
 */
export function renderState(container, { kind = 'empty', title, text = '', action = null }) {
    const iconByKind = { loading: null, empty: 'bi-inbox', error: 'bi-exclamation-octagon' };

    const visual = kind === 'loading'
        ? el('span', { class: 'spinner-border text-primary', role: 'presentation' })
        : icon(iconByKind[kind] || 'bi-info-circle');

    const box = el('div', {
        class: `state-message state-message--${kind}`,
        role: kind === 'error' ? 'alert' : 'status'
    },
        visual,
        el('strong', { text: title }),
        text ? el('span', { text }) : null,
        action ? el('button', { type: 'button', class: 'btn btn-sm btn-outline-primary mt-2', text: action.label, onclick: action.onClick }) : null
    );

    container.replaceChildren(box);
}

/** Wait `ms` milliseconds after the last call before running fn (used for search boxes). */
export function debounce(fn, ms = 200) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
}
