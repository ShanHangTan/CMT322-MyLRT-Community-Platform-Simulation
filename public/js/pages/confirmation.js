/**
 * Feedback Confirmation page (confirmation.html).
 * Displays the real PostgreSQL-generated reference number (#TK-XXXX) safely using textContent
 * and links directly to tracker.html?ref=TK-XXXX.
 */
import { navbarReady } from '../core/navbar.js';
import { formatDateTime } from '../core/format.js';

const STORAGE_KEY = 'mylrt.lastSubmittedTicket';
const REF_PATTERN = /^TK-\d{1,10}$/i;

function readSavedSummary() {
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        sessionStorage.removeItem(STORAGE_KEY);
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

async function init() {
    const { allowed } = await navbarReady;
    if (!allowed) return;

    const params = new URLSearchParams(window.location.search);
    const queryRef = (params.get('ref') || '').trim().toUpperCase();
    const saved = readSavedSummary();
    const savedRef = typeof saved?.referenceNo === 'string' ? saved.referenceNo.trim().toUpperCase() : '';

    const referenceNo = REF_PATTERN.test(queryRef)
        ? queryRef
        : (REF_PATTERN.test(savedRef) ? savedRef : '');

    const titleEl = document.getElementById('confirmTitle');
    const messageEl = document.getElementById('confirmMessage');
    const ticketBox = document.getElementById('ticketBox');
    const ticketRefEl = document.getElementById('ticketReference');
    const summaryBox = document.getElementById('ticketSummary');
    const trackLink = document.getElementById('trackTicketLink');

    if (!referenceNo) {
        titleEl.textContent = 'No recent ticket selected';
        messageEl.textContent = 'Submit a new construction issue or open the tracker to view all reports linked to your account.';
        ticketBox.hidden = true;
        trackLink.href = 'tracker.html';
        return;
    }

    ticketRefEl.textContent = `#${referenceNo}`;
    trackLink.href = `tracker.html?ref=${encodeURIComponent(referenceNo)}`;

    if (saved && savedRef === referenceNo) {
        document.getElementById('summaryCategory').textContent = saved.categoryLabel || '';
        document.getElementById('summaryLocation').textContent = saved.location || '';
        document.getElementById('summaryDate').textContent = formatDateTime(saved.createdAt);
        summaryBox.hidden = false;
    }
}

init();
