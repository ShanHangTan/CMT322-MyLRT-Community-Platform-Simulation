/**
 * One announcement card for the dashboard list.
 * The whole card is clickable: the title link uses Bootstrap's "stretched-link".
 */
import { el, icon } from '../core/dom.js';
import { typeInfo, formatDate, formatTime, getTiming, safeImageUrl, announcementUrl } from '../core/format.js';

export function createAnnouncementCard(item) {
    const info = typeInfo(item.noticeType);
    const timing = getTiming(item);
    const imageUrl = safeImageUrl(item.imageUrl);
    const showPriority = item.priority === 'HIGH' || item.priority === 'CRITICAL';

    // alt="" because the title next to the image already describes the card.
    const image = imageUrl
        ? el('img', { src: imageUrl, alt: '', loading: 'lazy', decoding: 'async', width: '150', height: '132' })
        : null;

    const imageBox = el('div', { class: 'announcement-image' },
        image || [icon('bi-image'), el('span', { text: 'No photo' })]
    );
    // If the image file is missing, fall back to the placeholder instead of a broken image icon.
    image?.addEventListener('error', () => imageBox.replaceChildren(icon('bi-image'), el('span', { text: 'No photo' })));

    const tags = el('div', { class: 'announcement-tags' },
        el('span', { class: `announcement-type pin-type-${info.code}` }, icon(info.icon), ` ${info.label}`),
        showPriority ? el('span', { class: `priority-badge priority-${item.priority.toLowerCase()}`, text: item.priority === 'CRITICAL' ? 'Critical' : 'High priority' }) : null,
        timing ? el('span', { class: `timing-badge timing-${timing.key}`, text: timing.label }) : null
    );

    return el('li', { class: 'announcement-item' },
        el('article', { class: `announcement-card${timing?.key === 'ended' ? ' is-ended' : ''}` },
            imageBox,
            el('div', { class: 'announcement-content' },
                tags,
                el('h3', { class: 'announcement-title' },
                    el('a', { class: 'stretched-link', href: announcementUrl(item.id), text: item.title || 'Untitled announcement' })
                ),
                item.affectedArea ? el('p', { class: 'announcement-area' }, icon('bi-geo-alt-fill'), ` ${item.affectedArea}`) : null,
                el('p', { class: 'announcement-date' }, icon('bi-clock'), ` ${formatDate(item.publishedAt)} · ${formatTime(item.publishedAt)}`)
            ),
            el('span', { class: 'announcement-action', 'aria-hidden': 'true' }, icon('bi-chevron-right'))
        )
    );
}
