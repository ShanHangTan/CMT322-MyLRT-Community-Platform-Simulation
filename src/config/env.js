/**
 * Settings (environment variables).
 *
 * Secrets such as the database password are NEVER written in the code.
 *  - On your computer they come from the ".env" file (which Git ignores).
 *  - On Render they come from the "Environment" page of the dashboard.
 *
 * Every other file imports `env` from here instead of reading process.env,
 * so a missing setting stops the server at start-up with a clear message.
 */

// Node can read a .env file by itself (no extra package needed).
// On Render there is no .env file, which is fine: the settings are already in process.env.
try {
    process.loadEnvFile();
} catch {
    // no .env file
}

/** CHANGED: print a clear message and stop (instead of a long error trace). */
function fail(message) {
    console.error(`\nSettings problem: ${message}\n`);
    process.exit(1);
}

function required(name) {
    const value = process.env[name];
    if (!value) fail(`Missing environment variable ${name}. Copy .env.example to .env and fill it in.`);
    return value;
}

const isProduction = process.env.NODE_ENV === 'production';

const sessionSecret = required('SESSION_SECRET');
if (isProduction && sessionSecret.length < 32) {
    fail('SESSION_SECRET must be at least 32 random characters in production.');
}

const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, ''); // remove any "/" at the end
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY || '';
if (isProduction && (!supabaseUrl || !supabaseSecretKey)) {
    fail('SUPABASE_URL and SUPABASE_SECRET_KEY are required in production (photo uploads).');
}

/**
 * NEW: which kind of Supabase key was pasted?
 *  - new style:  sb_secret_...  (right one)   /  sb_publishable_...  (wrong one: public, can't upload)
 *  - old style:  a long "eyJ..." token whose inside says role "service_role" (right) or "anon" (wrong)
 */
function supabaseKeyKind(key) {
    if (key.startsWith('sb_secret_')) return 'secret';
    if (key.startsWith('sb_publishable_')) return 'publishable';
    const parts = key.split('.');
    if (parts.length === 3) {
        try {
            const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
            return payload.role === 'service_role' ? 'secret' : payload.role === 'anon' ? 'publishable' : 'unknown';
        } catch {
            // not a readable token
        }
    }
    return 'unknown';
}

// NEW: stop at start-up with a clear message instead of failing later at "Publish".
if (supabaseSecretKey) {
    const kind = supabaseKeyKind(supabaseSecretKey);
    if (kind === 'publishable') {
        fail(
            'SUPABASE_SECRET_KEY holds the PUBLISHABLE / anon key, which is not allowed to upload photos.\n' +
            '   Use the SECRET key instead: Supabase -> Project Settings -> API Keys -> Secret keys (sb_secret_...),\n' +
            '   or in older projects the "service_role" key.');
    }
    if (kind === 'unknown') {
        console.warn('Warning: SUPABASE_SECRET_KEY does not look like a Supabase secret key (sb_secret_... or service_role).');
    }
}
if (supabaseUrl && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
    console.warn(`Warning: SUPABASE_URL "${supabaseUrl}" does not look like https://<project>.supabase.co`);
}

const storageBucket = process.env.SUPABASE_BUCKET || 'announcement-images';

export const env = Object.freeze({
    isProduction,
    port: Number(process.env.PORT) || 3000,

    databaseUrl: required('DATABASE_URL'),
    // Supabase only accepts encrypted (SSL) connections. Set DATABASE_SSL=false only for a database on your own computer.
    databaseSsl: process.env.DATABASE_SSL !== 'false',
    // Optional: Supabase's SSL certificate (Database settings -> SSL Configuration -> Download certificate),
    // pasted as text. With it, the server also checks it is really talking to Supabase.
    databaseCaCert: process.env.DATABASE_CA_CERT || '',

    sessionSecret,

    supabaseUrl,
    supabaseSecretKey,
    storageBucket,
    // Optional separate bucket for feedback photos; defaults to the main bucket under a tickets/ prefix.
    ticketStorageBucket: process.env.SUPABASE_TICKET_BUCKET || storageBucket
});
