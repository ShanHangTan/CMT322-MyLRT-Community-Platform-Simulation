/**
 * myLRT front-end configuration (one place for settings used by many pages).
 *
 * useMockBackend
 *   false -> js/core/api.js sends real fetch() requests to the Express API (start it with "npm run dev").
 *   true  -> js/core/mock-backend.js stores data in this browser (localStorage), for demos without a server
 *            (e.g. VS Code Live Server).
 *
 * CHANGED: now false, because the Express + Supabase backend exists.
 */
export const CONFIG = Object.freeze({
    useMockBackend: false,

    // All API routes start with this path (served by the same Express app, so no CORS is needed).
    apiBaseUrl: '/api',

    // Announcements are always shown in Penang time, whatever the visitor's device time zone is.
    timeZone: 'Asia/Kuala_Lumpur',
    locale: 'en-MY',

    // Rough box around Penang state (island + Seberang Perai). Maps cannot be dragged outside it.
    penangBounds: [[5.10, 100.15], [5.62, 100.57]],
    penangCenter: [5.39, 100.31],

    // Largest announcement photo the admin may upload (1 MB).
    maxPhotoBytes: 1024 * 1024,
    allowedPhotoTypes: ['image/png', 'image/jpeg', 'image/webp']
});
