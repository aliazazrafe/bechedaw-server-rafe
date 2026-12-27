import { Router } from 'express';
import { db, oid } from '../db.js';
import { wrap, bad, notify, esc } from '../utils/helpers.js';
import { verifyJwt, requireRole } from '../middleware/auth.js';
const r = Router();
r.use(verifyJwt, requireRole('admin'));
const safe = { password: 0 };

r.get('/users', wrap(async (req, res) => {
  const { q, role, sellerStatus } = req.query;
  const f = {}; if (role) f.role = role; else f.role = { $in: ['user', 'seller'] };
  if (sellerStatus) f.sellerStatus = sellerStatus;
  if (q) f.$or = [{ name: { $regex: esc(q), $options: 'i' } }, { email: { $regex: esc(q), $options: 'i' } }];
  res.json(await db().collection('users').find(f, { projection: safe }).sort({ createdAt: -1 }).limit(200).toArray());
}));
r.patch('/users/:id/ban', wrap(async (req, res) => {
  const u = await db().collection('users').findOne({ _id: oid(req.params.id) });
  if (!u || u.role === 'admin') return bad(res, 'Cannot modify this user');
  await db().collection('users').updateOne({ _id: u._id }, { $set: { isBanned: !u.isBanned } });
  res.json({ isBanned: !u.isBanned });
}));
r.patch('/users/:id/promote', wrap(async (req, res) => {
  await db().collection('users').updateOne({ _id: oid(req.params.id), role: 'user' }, { $set: { role: 'seller', sellerStatus: 'approved' } });
  await notify(req.params.id, 'You have been promoted to seller', 'seller');
  res.json({ ok: true });
}));
r.patch('/users/:id/seller-status', wrap(async (req, res) => {
  const { status } = req.body; // approved | rejected
  if (!['approved', 'rejected'].includes(status)) return bad(res, 'Invalid status');
  await db().collection('users').updateOne({ _id: oid(req.params.id), role: 'seller' }, { $set: { sellerStatus: status } });
  res.json({ ok: true });
}));
r.get('/users/:id/orders', wrap(async (req, res) => res.json(await db().collection('orders').find({ $or: [{ buyerId: req.params.id }, { sellerId: req.params.id }] }).toArray())));

r.get('/seller-applications', wrap(async (req, res) => res.json(await db().collection('sellerApplications').find(req.query.status ? { status: req.query.status } : {}).sort({ createdAt: -1 }).toArray())));
r.patch('/seller-applications/:id', wrap(async (req, res) => {
  const { status } = req.body;
  if (!['approved', 'rejected'].includes(status)) return bad(res, 'Invalid status');
  const a = await db().collection('sellerApplications').findOneAndUpdate({ _id: oid(req.params.id), status: 'pending' }, { $set: { status, reviewedBy: req.user.id, reviewedAt: new Date() } });
  if (!a) return bad(res, 'Application not found or already reviewed', 404);
  const set = status === 'approved' ? { role: 'seller', sellerStatus: 'approved' } : { sellerStatus: 'rejected' };
  await db().collection('users').updateOne({ _id: oid(a.userId) }, { $set: set });
  await notify(a.userId, `Your seller application was ${status}`, 'seller');
  res.json({ ok: true });
}));

r.get('/listings', wrap(async (req, res) => {
  const { q, status, sort = 'createdAt' } = req.query; const f = {};
  if (status) f.status = status; if (q) f.title = { $regex: esc(q), $options: 'i' };
  res.json(await db().collection('listings').find(f).sort({ [sort]: -1 }).limit(200).toArray());
}));
r.patch('/listings/:id/status', wrap(async (req, res) => {
  const { status } = req.body;
  if (!['approved', 'rejected'].includes(status)) return bad(res, 'Invalid status');
  const l = await db().collection('listings').findOneAndUpdate({ _id: oid(req.params.id) }, { $set: { status } });
  if (l) await notify(l.sellerId, `Your listing "${l.title}" was ${status}`, 'listing');
  res.json({ ok: true });
}));
r.patch('/listings/:id/feature', wrap(async (req, res) => {
  const l = await db().collection('listings').findOne({ _id: oid(req.params.id) });
  await db().collection('listings').updateOne({ _id: l._id }, { $set: { isFeatured: !l.isFeatured } });
  res.json({ isFeatured: !l.isFeatured });
}));
r.delete('/listings/:id', wrap(async (req, res) => { await db().collection('listings').updateOne({ _id: oid(req.params.id) }, { $set: { status: 'removed' } }); res.json({ ok: true }); }));

r.post('/categories', wrap(async (req, res) => {
  const { name, description = '', image = '', isActive = true } = req.body; if (!name) return bad(res, 'Name required');
  const { insertedId } = await db().collection('categories').insertOne({ name, description, image, isActive, createdAt: new Date() });
  res.status(201).json({ _id: insertedId });
}));
r.put('/categories/:id', wrap(async (req, res) => {
  const { name, description, image, isActive } = req.body;
  await db().collection('categories').updateOne({ _id: oid(req.params.id) }, { $set: { name, description, image, isActive } }); res.json({ ok: true });
}));
r.delete('/categories/:id', wrap(async (req, res) => {
  if (await db().collection('listings').countDocuments({ categoryId: req.params.id })) return bad(res, 'Category has listings attached', 409);
  await db().collection('categories').deleteOne({ _id: oid(req.params.id) }); res.json({ ok: true });
}));

r.get('/orders', wrap(async (req, res) => {
  const { q, status, paymentStatus, from, to } = req.query; const f = {};
  if (status) f.status = status; if (paymentStatus) f.paymentStatus = paymentStatus;
  if (from || to) f.createdAt = { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to) }) };
  if (q) f.$or = [{ buyerId: q }, { sellerId: q }, { listingTitle: { $regex: esc(q), $options: 'i' } }, ...(oid(q) ? [{ _id: oid(q) }] : [])];
  res.json(await db().collection('orders').find(f).sort({ createdAt: -1 }).limit(200).toArray());
}));
r.patch('/orders/:id/refund', wrap(async (req, res) => {
  const o = await db().collection('orders').findOne({ _id: oid(req.params.id), paymentStatus: 'paid' });
  if (!o) return bad(res, 'Paid order not found', 404);
  await db().collection('orders').updateOne({ _id: o._id }, { $set: { status: 'refunded', paymentStatus: 'refunded' } });
  await db().collection('payments').updateOne({ orderId: String(o._id) }, { $set: { status: 'refunded' } });
  await db().collection('listings').updateOne({ _id: oid(o.listingId) }, { $set: { status: 'approved' } });
  await notify(o.buyerId, `Refund processed for "${o.listingTitle}"`, 'payment'); res.json({ ok: true });
}));
r.get('/transactions', wrap(async (req, res) => res.json(await db().collection('payments').aggregate([
  { $sort: { createdAt: -1 } }, { $limit: 200 }, { $addFields: { oid: { $toObjectId: '$orderId' } } },
  { $lookup: { from: 'orders', localField: 'oid', foreignField: '_id', as: 'o' } }, { $addFields: { order: { $first: '$o' } } },
  { $addFields: { buyerId: '$order.buyerId', sellerId: '$order.sellerId' } }, { $project: { o: 0, oid: 0, order: 0 } }]).toArray())));
r.get('/reviews', wrap(async (req, res) => res.json(await db().collection('reviews').find().sort({ createdAt: -1 }).toArray())));
r.delete('/reviews/:id', wrap(async (req, res) => { await db().collection('reviews').deleteOne({ _id: oid(req.params.id) }); res.json({ ok: true }); }));
export default r;
