const mongoose = require('mongoose');
const User = require('../models/User');
const { verifyUserToken } = require('../utils/token');

// Tokens last 30 days, so a valid signature alone is not enough: the account must still exist and be active, otherwise
// a student the administrator has blocked or deleted would keep their access. The answer is cached for a minute so this
// does not add a database read to every request; a block therefore takes effect within a minute.
const ACCOUNT_CACHE_TTL_MS = 60 * 1000;
const ACCOUNT_CACHE_MAX = 5000;
const accountCache = new Map();

async function isAccountActive(userId) {
    const cached = accountCache.get(userId);
    if (cached && cached.expires > Date.now()) return cached.active;

    let active = false;
    if (mongoose.isValidObjectId(userId)) {
        const user = await User.findById(userId).select('isActive status').lean();
        active = !!user && user.isActive !== false && (!user.status || user.status === 'active');
    }

    if (accountCache.size >= ACCOUNT_CACHE_MAX) accountCache.clear();
    accountCache.set(userId, { active, expires: Date.now() + ACCOUNT_CACHE_TTL_MS });
    return active;
}

function clearAccountCache(userId) {
    if (userId === undefined) accountCache.clear();
    else accountCache.delete(String(userId));
}

async function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const userId = token ? verifyUserToken(token) : null;

    if (!userId) {
        return res.status(401).json({
            message: "Not authenticated"
        });
    }

    try {
        if (!(await isAccountActive(userId))) {
            // 401 so the app signs the student out instead of showing errors on every screen.
            return res.status(401).json({ message: "Not authenticated" });
        }
    } catch (err) {
        console.error('Auth account check failed:', err.message);
        return res.status(500).json({ message: "Server error" });
    }

    req.userId = userId;
    req.headers.userid = userId;
    next();
}

module.exports = requireAuth;
module.exports.clearAccountCache = clearAccountCache;
