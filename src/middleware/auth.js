const env = require('../config/env');
const { col } = require('../config/db');
const ApiError = require('../utils/ApiError');
const { ROLES } = require('../config/constants');

/**
 * How Better Auth is verified in Express:
 * 1. The Next.js client sends the Better Auth session cookie (or a Bearer
 *    token) with every API request.
 * 2. verifyToken forwards it to Better Auth's own `/api/auth/get-session`
 *    endpoint, which validates the signature and expiry.
 * 3. The verified user's email is used to load the user from MongoDB, and
 *    the ROLE and STATUS come from the database, never from the client.
 * 4. Missing/invalid/expired -> 401. Blocked -> 403. Wrong role -> 403.
 */
const cache = new Map(); // short-lived cache to avoid a round trip on every request
const TTL = 15 * 1000;

async function fetchSession(headers) {
  const key = `${headers.authorization || ''}|${headers.cookie || ''}`;
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.session;

  const forward = {};
  if (headers.authorization) forward.authorization = headers.authorization;
  if (headers.cookie) forward.cookie = headers.cookie;

  let response;
  try {
    response = await fetch(`${env.authUrl}/api/auth/get-session`, { headers: forward });
  } catch {
    throw new ApiError(503, 'Authentication service unavailable');
  }
  if (!response.ok) throw new ApiError(401, 'Invalid or expired session');

  const session = await response.json().catch(() => null);
  if (!session?.user?.email) throw new ApiError(401, 'Invalid or expired session');

  cache.set(key, { session, exp: Date.now() + TTL });
  if (cache.size > 500) cache.clear();
  return session;
}

async function verifyToken(req, res, next) {
  try {
    if (!req.headers.authorization && !req.headers.cookie) {
      throw new ApiError(401, 'Authentication required');
    }
    const session = await fetchSession(req.headers);
    const user = await col('user').findOne({ email: session.user.email });
    if (!user) throw new ApiError(401, 'User not found');
    if (user.status === 'blocked') throw new ApiError(403, 'Your account has been blocked');

    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role || ROLES.BUYER,
    };
    next();
  } catch (err) {
    next(err);
  }
}

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(new ApiError(401, 'Authentication required'));
  if (!roles.includes(req.user.role)) return next(new ApiError(403, 'Forbidden: insufficient role'));
  next();
};

const verifyAdmin = [verifyToken, requireRole(ROLES.ADMIN)];
const verifySeller = [verifyToken, requireRole(ROLES.SELLER)];
const verifyBuyer = [verifyToken, requireRole(ROLES.BUYER)];

module.exports = { verifyToken, requireRole, verifyAdmin, verifySeller, verifyBuyer };
