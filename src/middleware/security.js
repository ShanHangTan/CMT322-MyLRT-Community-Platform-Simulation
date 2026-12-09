/**
 * Security headers (helmet) including the Content-Security-Policy (CSP).
 *
 * The CSP is a list the browser enforces: "this page may only load scripts, styles,
 * images... from THESE places". If an attacker manages to inject <script> into a
 * page, the browser refuses to run it, because inline scripts are not on the list.
 * That's why none of our pages use inline <script> or onclick="...".
 */
import helmet from 'helmet';
import { env } from '../config/env.js';

const supabaseOrigin = env.supabaseUrl ? new URL(env.supabaseUrl).origin : null;

export const securityHeaders = helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            // JavaScript: our own files + Bootstrap/Chart.js (jsDelivr) + Leaflet (unpkg). No inline scripts.
            scriptSrc: ["'self'", 'https://cdn.jsdelivr.net', 'https://unpkg.com'],
            // CSS: 'unsafe-inline' is ONLY here because teammates' pages still use <style> blocks
            // and style="..." attributes. Inline CSS is far less dangerous than inline JS.
            // Remove 'unsafe-inline' once those are moved into .css files.
            styleSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net', 'https://unpkg.com', 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdn.jsdelivr.net'],
            // Images: ours, map tiles, Supabase photos; data:/blob: for the photo preview in the admin form.
            imgSrc: ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', supabaseOrigin].filter(Boolean),
            // fetch(): our own API + the address lookup used by the location picker.
            connectSrc: ["'self'", 'https://nominatim.openstreetmap.org'],
            objectSrc: ["'none'"],          // no Flash/plug-ins
            frameAncestors: ["'none'"],     // no other site may show our pages in a frame (stops "clickjacking")
            baseUri: ["'self'"],
            formAction: ["'self'"],
            // On your computer (http://localhost) don't force https.
            upgradeInsecureRequests: env.isProduction ? [] : null
        }
    },
    // FIX (map tiles blocked): helmet's default "no-referrer" stops the browser telling other sites
    // which website a request comes from. OpenStreetMap's tile usage policy REQUIRES that information
    // (the "Referer" header) and blocks requests without it. This setting sends only our site's
    // address (e.g. https://mylrt.onrender.com/) to other sites, never the full page path.
    // It is also the browser's normal default.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    // HSTS: tells browsers "only ever use https for this site". Only makes sense on the real https site.
    strictTransportSecurity: env.isProduction ? { maxAge: 15552000, includeSubDomains: true } : false
});
