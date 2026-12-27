import { db } from '../db.js';
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const notify = (userId, message, type = 'info') =>
  db().collection('notifications').insertOne({ userId: String(userId), message, type, read: false, createdAt: new Date() });
export const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const bad = (res, msg, code = 400) => res.status(code).json({ message: msg });
