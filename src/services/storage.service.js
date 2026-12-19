/**
 * Photo storage.
 *
 *  - Normally: Supabase Storage, bucket "announcement-images" (public to VIEW,
 *    but only this server, which holds the secret key, can UPLOAD or DELETE).
 *  - Development without Supabase keys: saved in the local "uploads/" folder instead,
 *    so you can test on your computer. (env.js refuses to start in production without the keys.)
 */
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';

export const LOCAL_UPLOAD_DIR = path.join(import.meta.dirname, '..', '..', 'uploads'); // <project>/uploads
export const usingLocalStorage = !(env.supabaseUrl && env.supabaseSecretKey);

const supabase = usingLocalStorage
    ? null
    : createClient(env.supabaseUrl, env.supabaseSecretKey, {
        auth: { persistSession: false, autoRefreshToken: false } // a server has no browser session to keep
    });

const ALLOWED_FOLDERS = new Set(['announcements', 'tickets']);

function publicPrefixFor(bucket) {
    return `${env.supabaseUrl}/storage/v1/object/public/${bucket}/`;
}

function safeFolder(folder) {
    if (!ALLOWED_FOLDERS.has(folder)) {
        throw new Error(`Unsupported upload folder: ${folder}`);
    }
    return folder;
}

/**
 * Look at the first bytes of the file to see what it REALLY is.
 * The browser's "image/png" label and the file name can be faked; these "magic bytes" can't
 * (a renamed .exe or .html file is refused here).
 */
function detectImageType(buffer) {
    if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) {
        return { mime: 'image/png', ext: 'png' };
    }
    if (buffer.length >= 3 && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
        return { mime: 'image/jpeg', ext: 'jpg' };
    }
    if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
        return { mime: 'image/webp', ext: 'webp' };
    }
    return null;
}

/**
 * Save an uploaded photo and return its public URL.
 * @param {{ buffer: Buffer }} file  the file from multer (kept in memory, max 1 MB)
 * @param {{ folder?: 'announcements' | 'tickets', bucket?: string }} [options]
 */
export async function uploadImage(file, { folder = 'announcements', bucket = env.storageBucket } = {}) {
    const type = detectImageType(file.buffer);
    if (!type) throw new HttpError(400, 'Photos must be PNG, JPG or WebP images.', { field: 'image' });

    // We choose the name ourselves (random), so a user's file name can't cause trouble.
    const objectPath = `${safeFolder(folder)}/${randomUUID()}.${type.ext}`;

    if (usingLocalStorage) {
        const target = path.join(LOCAL_UPLOAD_DIR, objectPath);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, file.buffer);
        return `/uploads/${objectPath}`;
    }

    let result;
    try {
        result = await supabase.storage
            .from(bucket)
            .upload(objectPath, file.buffer, { contentType: type.mime, upsert: false, cacheControl: '31536000' });
    } catch (error) {
        result = { error }; // e.g. Supabase could not be reached at all
    }
    if (result.error) {
        // CHANGED: write the real reason + a hint in the terminal, and give the user a clear message
        // (instead of the general "Something went wrong").
        console.error(`[storage] Photo upload to bucket "${bucket}" failed: ${result.error.message}\n` +
            `          Hint: ${storageHint(result.error.message, bucket)}`);
        throw new HttpError(502, 'The photo could not be uploaded to storage. Try again, or save without the photo for now.', { field: 'image' });
    }

    return supabase.storage.from(bucket).getPublicUrl(objectPath).data.publicUrl;
}

/** NEW: turn Supabase's error text into a suggestion for the developer (shown in the terminal only). */
function storageHint(message = '', bucket = env.storageBucket) {
    if (/bucket not found/i.test(message)) {
        return `create a bucket named exactly "${bucket}" (Storage -> New bucket), or set SUPABASE_BUCKET in .env.`;
    }
    if (/row-level security|unauthorized|signature|jwt|invalid.*key|permission/i.test(message)) {
        return 'SUPABASE_SECRET_KEY must be the SECRET key (sb_secret_... or service_role), not the publishable/anon key.';
    }
    if (/mime|content type|not supported/i.test(message)) {
        return 'the bucket\'s "Allowed MIME types" must include image/png, image/jpeg and image/webp.';
    }
    if (/size|too large|exceed/i.test(message)) {
        return 'raise the bucket\'s file size limit to at least 1 MB.';
    }
    if (/fetch failed|enotfound|econnrefused|network/i.test(message)) {
        return 'check SUPABASE_URL (https://<project>.supabase.co) and your internet connection.';
    }
    return 'check SUPABASE_URL, SUPABASE_SECRET_KEY and the bucket settings in the Supabase dashboard.';
}

/**
 * NEW: run once when the server starts. Checks that the bucket exists and the key can see it,
 * so a wrong setting is reported in the terminal straight away rather than at the first upload.
 */
export async function checkStorage() {
    if (usingLocalStorage) return;
    try {
        const { data, error } = await supabase.storage.getBucket(env.storageBucket);
        if (error) throw error;
        if (!data.public) console.warn(`[storage] Warning: bucket "${env.storageBucket}" is not public, so photos will not show on the site.`);
        console.log(`Photos are saved in Supabase Storage (bucket "${env.storageBucket}").`);
    } catch (error) {
        console.error(`[storage] Cannot use bucket "${env.storageBucket}": ${error.message}\n          Hint: ${storageHint(error.message)}`);
    }
}

/**
 * Delete a photo we stored earlier (when it is replaced or removed).
 * Links that are not ours (e.g. the sample "images/komtar.jpeg") are left alone.
 * A failure is only logged: the announcement itself was already saved.
 */
export async function deleteImage(url, { folder = 'announcements', bucket = env.storageBucket } = {}) {
    if (!url) return;
    try {
        const targetFolder = safeFolder(folder);
        if (usingLocalStorage) {
            if (!url.startsWith(`/uploads/${targetFolder}/`)) return;
            const fileName = path.basename(url); // basename stops "../" tricks
            await unlink(path.join(LOCAL_UPLOAD_DIR, targetFolder, fileName));
            return;
        }
        const prefix = publicPrefixFor(bucket);
        if (!url.startsWith(prefix)) return;
        const objectPath = url.slice(prefix.length);
        const { error } = await supabase.storage.from(bucket).remove([objectPath]);
        if (error) throw error;
    } catch (error) {
        console.warn('Could not delete old photo:', error.message);
    }
}
