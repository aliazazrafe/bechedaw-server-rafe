import { Router } from 'express';
import { db, oid } from '../db.js';
import { wrap, bad, notify } from '../utils/helpers.js';
import { verifyJwt, requireRole } from '../middleware/auth.js';
const r = Router();

r.get('/categories', wrap(async (req, res) => {
  const cats = await db().collection('categories').aggregate([
    { $match: req.query.all ? {} : { isActive: true } },
    { $addFields: { id: { $toString: '$_id' } } },
    { $lookup: { from: 'listings', let: { cid: '$id' }, pipeline: [{ $match: { $expr: { $eq: ['$categoryId', '$$cid'] }, status: { $in: ['approved', 'active'] } } }, { $count: 'n' }], as: 'c' } },
    { $addFields: { listingCount: { $ifNull: [{ $first: '$c.n' }, 0] } } }, { $project: { c: 0, id: 0 } }, { $sort: { name: 1 } }]).toArray();
  res.json(cats);
}));
r.get('/testimonials', wrap(async (req, res) => res.json(await db().collection('reviews').find({ rating: { $gte: 4 }, comment: { $ne: '' } }).sort({ createdAt: -1 }).limit(6).toArray())));

r.use(verifyJwt);
r.get('/me', (req, res) => { const { password, ...u } = req.user; res.json(u); });
r.patch('/me', wrap(async (req, res) => {
  const f = ['name', 'phone', 'address', 'image', 'profileImage'];
  if (req.user.role === 'seller') f.push('businessName', 'businessDescription');
  const set = Object.fromEntries(f.filter((k) => req.body[k] !== undefined).map((k) => [k, req.body[k]]));
  await db().collection('users').updateOne({ _id: oid(req.user.id) }, { $set: { ...set, updatedAt: new Date() } });
  res.json({ ok: true });
}));
r.get('/notifications', wrap(async (req, res) => res.json(await db().collection('notifications').find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(30).toArray())));

// wishlist
r.get('/wishlist', wrap(async (req, res) => {
  const ids = (req.user.wishlist || []).map(oid).filter(Boolean);
  res.json(await db().collection('listings').find({ _id: { $in: ids } }).toArray());
}));
r.post('/wishlist/:id', wrap(async (req, res) => {
  const has = (req.user.wishlist || []).includes(req.params.id);
  await db().collection('users').updateOne({ _id: oid(req.user.id) }, has ? { $pull: { wishlist: req.params.id } } : { $addToSet: { wishlist: req.params.id } });
  res.json({ wishlisted: !has });
}));

// seller applications
r.post('/seller-applications', requireRole('user', 'seller'), wrap(async (req, res) => {
  const { businessName, businessDescription, nidOrDocument } = req.body;
  if (!businessName || !businessDescription || !nidOrDocument) return bad(res, 'All fields are required');
  const exists = await db().collection('sellerApplications').findOne({ userId: req.user.id, status: 'pending' });
  if (exists) return bad(res, 'You already have a pending application', 409);
  await db().collection('sellerApplications').insertOne({ userId: req.user.id, userName: req.user.name, userEmail: req.user.email, businessName, businessDescription, nidOrDocument, status: 'pending', createdAt: new Date() });
  await db().collection('users').updateOne({ _id: oid(req.user.id) }, { $set: { businessName, businessDescription } });
  res.status(201).json({ ok: true });
}));
r.get('/seller-applications/mine', wrap(async (req, res) => res.json(await db().collection('sellerApplications').find({ userId: req.user.id }).sort({ createdAt: -1 }).toArray())));

// reviews
r.post('/reviews', wrap(async (req, res) => {
  const { orderId, rating, comment = '' } = req.body;
  const o = await db().collection('orders').findOne({ _id: oid(orderId), buyerId: req.user.id });
  if (!o) return bad(res, 'Order not found', 404);
  if (o.status !== 'delivered') return bad(res, 'Only delivered orders can be reviewed');
  if (!(rating >= 1 && rating <= 5)) return bad(res, 'Rating must be 1-5');
  try {
    await db().collection('reviews').insertOne({ orderId: String(o._id), reviewerId: req.user.id, reviewerName: req.user.name, sellerId: o.sellerId, listingId: o.listingId, listingTitle: o.listingTitle, rating: +rating, comment, createdAt: new Date() });
  } catch { return bad(res, 'You already reviewed this order', 409); }
  res.status(201).json({ ok: true });
}));
r.get('/reviews/mine', wrap(async (req, res) => res.json(await db().collection('reviews').find({ reviewerId: req.user.id }).sort({ createdAt: -1 }).toArray())));
export default r;
