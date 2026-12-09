/**
 * Builds the Express application (the order of app.use(...) matters: requests go top to bottom).
 * server.js starts it; keeping them apart makes the app easy to test.
 */
import path from 'node:path';
import express from 'express';
import { securityHeaders } from './middleware/security.js';
import { sessionMiddleware } from './middleware/session.js';
import { pageGuard } from './middleware/page-guard.js';
import { notFound, errorHandler } from './middleware/error-handler.js';
import { usingLocalStorage, LOCAL_UPLOAD_DIR } from './services/storage.service.js';
import apiRoutes from './routes/index.js';

// import.meta.dirname = the folder of this file (src/), so it works wherever the server is started from
const PUBLIC_DIR = path.join(import.meta.dirname, '..', 'public');

export const app = express();

// Render puts a proxy (load balancer) in front of our server. Trusting ONE proxy lets Express
// see the visitor's real IP (needed by the rate limiter) and that the connection was https
// (needed for "secure" cookies).
app.set('trust proxy', 1);
app.disable('x-powered-by'); // don't advertise "Express" to attackers

// 1. Security headers on every response
app.use(securityHeaders);

// 2. Health check for Render: "is the server alive?"
app.get('/healthz', (req, res) => res.type('text').send('ok'));

// 3. The API
app.use('/api', apiRoutes);

// 4. Pages: "/" opens the dashboard; protected pages are checked; then the files in public/
app.get('/', (req, res) => res.redirect('/dashboard.html'));
app.use(pageGuard(sessionMiddleware));
app.use(express.static(PUBLIC_DIR, { index: false }));

// Photos saved locally while developing without Supabase keys (see storage.service.js)
if (usingLocalStorage) {
    app.use('/uploads', express.static(LOCAL_UPLOAD_DIR, { index: false, fallthrough: true }));
}

// 5. Nothing matched -> 404, then the error handler (must be LAST)
app.use(notFound);
app.use(errorHandler);
