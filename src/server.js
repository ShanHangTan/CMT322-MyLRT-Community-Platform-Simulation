/**
 * Starts the web server.   npm run dev  (restarts when you save a file)   or   npm start
 */
import { app } from './app.js';
import { env } from './config/env.js';
import { pool } from './config/db.js';
import { usingLocalStorage, checkStorage } from './services/storage.service.js';

// Check the database before accepting visitors, so a wrong DATABASE_URL is obvious at once.
try {
    await pool.query('select 1');
} catch (error) {
    console.error('Cannot connect to the database. Check DATABASE_URL in .env.\n ->', error.message);
    process.exit(1);
}

const server = app.listen(env.port, () => {
    console.log(`myLRT running at http://localhost:${env.port}  (${env.isProduction ? 'production' : 'development'})`);
    if (usingLocalStorage) console.log('Photos are saved in ./uploads (no Supabase Storage keys set).');
    else checkStorage(); // NEW: reports a wrong key / missing bucket in the terminal at once
});

// Render sends SIGTERM before stopping/redeploying: finish open requests, then close the database pool.
process.on('SIGTERM', () => {
    server.close(() => pool.end().then(() => process.exit(0)));
});
