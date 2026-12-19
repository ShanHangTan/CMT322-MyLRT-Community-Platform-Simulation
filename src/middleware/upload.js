/**
 * Reads the multipart form of the admin announcement page (text fields + one photo).
 * multer puts the text fields in req.body and the photo in req.file.
 *
 * The photo stays in memory (max 1 MB) and is sent straight to Supabase Storage;
 * nothing is written to the server's disk.
 */
import multer from 'multer';
import { MAX_PHOTO_BYTES, ALLOWED_PHOTO_TYPES } from '../config/constants.js';
import { HttpError } from '../utils/http-error.js';

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_PHOTO_BYTES, // bigger files are refused (error handler -> 400)
        files: 1,
        fields: 30,                // no flood of fields
        fieldSize: 10 * 1024       // 10 KB per text field (the longest field is 2000 characters)
    },
    // First quick check on the label the browser gives. storage.service.js checks the real bytes too.
    fileFilter(req, file, callback) {
        if (ALLOWED_PHOTO_TYPES.includes(file.mimetype)) callback(null, true);
        else callback(new HttpError(400, 'Photos must be PNG, JPG or WebP images.', { field: 'image' }));
    }
});

/** The photo field is called "image" (see toFormData() in public/js/core/api.js). */
export const announcementUpload = upload.single('image');

/** Feedback submission photo upload (field name "photo"). */
export const feedbackUpload = upload.single('photo');
