/**
 * Role-based access control (RBAC) for the API.
 *
 *   router.get('/secret', requireAuth, handler)            any logged-in user
 *   router.use(requireRole('admin'))                       admins only
 *
 * The navbar also hides links by role, but that is only for convenience:
 * THIS is the check that actually protects the data.
 */
import { HttpError } from '../utils/http-error.js';

export function requireAuth(req, res, next) {
    if (!req.session.user) return next(new HttpError(401, 'Please log in first.'));
    next();
}

export function requireRole(...roles) {
    return (req, res, next) => {
        const user = req.session.user;
        if (!user) return next(new HttpError(401, 'Please log in first.'));
        if (!roles.includes(user.role)) {
            return next(new HttpError(403, 'You do not have permission to do this.'));
        }
        next();
    };
}
