import { createRemoteJWKSet, jwtVerify } from 'jose';
import { db, oid } from '../db.js';
let JWKS;

export async function verifyJwt(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    if (!token) return res.status(401).json({ message: 'Missing token' });
    JWKS ||= createRemoteJWKSet(new URL(process.env.JWKS_URL?.trim()));
    const { payload } = await jwtVerify(token, JWKS);
    const id = oid(payload.id || payload.sub);
    const user = await db().collection('users').findOne(id ? { _id: id } : { email: payload.email });
    if (!user) return res.status(401).json({ message: 'User not found' });
    if (user.isBanned) return res.status(403).json({ message: 'Account is banned' });
    req.user = { ...user, id: String(user._id) };
    next();
  } catch (e) {
    console.error('JWT error:', e.code || e.name, e.message, '| JWKS_URL:', JSON.stringify(process.env.JWKS_URL));
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}
export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ message: 'Forbidden: insufficient role' });

export const requireApprovedSeller = (req, res, next) =>
  req.user?.role === 'seller' && req.user.sellerStatus === 'approved'
    ? next()
    : res.status(403).json({ message: 'Approved seller account required' });