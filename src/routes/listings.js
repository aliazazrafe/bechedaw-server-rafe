import { Router } from 'express';
import { db, oid } from '../db.js';
import { wrap, esc, bad } from '../utils/helpers.js';
import { verifyJwt, requireApprovedSeller } from '../middleware/auth.js';
const r = Router();
const PUBLIC = ['approved', 'active'];
const SORTS = { newest: { createdAt: -1 }, 'price-asc': { price: 1 }, 'price-desc': { price: -1 }, popular: { views: -1 } };

// Challenge 2: search / filter / sort / paginate fully in MongoDB
r.get('/', wrap(async (req, res) => {
  const { q, category, minPrice, maxPrice, condition, location, sort = 'newest', featured } = req.query;
  const page = Math.max(1, +req.query.page || 1), limit = Math.min(48, +req.query.limit || 9);
  const f = { status: { $in: PUBLIC } };
  if (q) f.$or = [{ title: { $regex: esc(q), $options: 'i' } }, { description: { $regex: esc(q), $options: 'i' } }];
  if (category) f.categoryId = category;
  if (condition) f.condition = condition;
  if (location) f.location = { $regex: esc(location), $options: 'i' };
  if (minPrice || maxPrice) f.price = { ...(minPrice && { $gte: +minPrice }), ...(maxPrice && { $lte: +maxPrice }) };
  if (featured === 'true') f.isFeatured = true;
  const col = db().collection('listings');
  const [items, total] = await Promise.all([
    col.aggregate([
      { $match: f }, { $sort: SORTS[sort] || SORTS.newest }, { $skip: (page - 1) * limit }, { $limit: limit },
      { $addFields: { cat: { $toObjectId: '$categoryId' } } },
      { $lookup: { from: 'categories', localField: 'cat', foreignField: '_id', as: 'category' } },
      { $addFields: { categoryName: { $first: '$category.name' } } }, { $project: { category: 0, cat: 0 } },
    ]).toArray(),
    col.countDocuments(f),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));

r.get('/mine', verifyJwt, requireApprovedSeller, wrap(async (req, res) =>
  res.json(await db().collection('listings').find({ sellerId: req.user.id, status: { $ne: 'removed' } }).sort({ createdAt: -1 }).toArray())));

r.get('/:id', wrap(async (req, res) => {
  const id = oid(req.params.id); if (!id) return bad(res, 'Invalid id');
  const l = await db().collection('listings').findOneAndUpdate({ _id: id, status: { $in: [...PUBLIC, 'sold'] } }, { $inc: { views: 1 } }, { returnDocument: 'after' });
  if (!l) return bad(res, 'Listing not found', 404);
  const seller = await db().collection('users').findOne({ _id: oid(l.sellerId) }, { projection: { name: 1, profileImage: 1, businessName: 1 } });
  const [rating] = await db().collection('reviews').aggregate([{ $match: { sellerId: l.sellerId } }, { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]).toArray();
  const reviews = await db().collection('reviews').find({ sellerId: l.sellerId }).sort({ createdAt: -1 }).limit(5).toArray();
  res.json({ ...l, seller, rating: rating || { avg: 0, count: 0 }, reviews });
}));

function validate(b) {
  const e = [];
  if (!b.title || b.title.length < 3) e.push('Title is required');
  if (!b.description || b.description.length < 10) e.push('Description must be at least 10 characters');
  if (!(+b.price > 0)) e.push('Price must be greater than 0');
  if (!b.categoryId) e.push('Category is required');
  if (!['new', 'like-new', 'used', 'refurbished'].includes(b.condition)) e.push('Valid condition required');
  if (!b.location) e.push('Location is required');
  if (!Array.isArray(b.images) || !b.images.length) e.push('At least one image is required');
  return e;
}
const pick = (b) => ({ title: b.title, description: b.description, price: +b.price, categoryId: b.categoryId, condition: b.condition, location: b.location, images: b.images });

r.post('/', verifyJwt, requireApprovedSeller, wrap(async (req, res) => {
  const e = validate(req.body); if (e.length) return bad(res, e.join(', '));
  const doc = { ...pick(req.body), sellerId: req.user.id, status: 'pending', isFeatured: false, views: 0, createdAt: new Date(), updatedAt: new Date() };
  const { insertedId } = await db().collection('listings').insertOne(doc);
  res.status(201).json({ _id: insertedId, ...doc });
}));

r.put('/:id', verifyJwt, requireApprovedSeller, wrap(async (req, res) => {
  const e = validate(req.body); if (e.length) return bad(res, e.join(', '));
  const id = oid(req.params.id);
  const l = await db().collection('listings').findOne({ _id: id, sellerId: req.user.id });
  if (!l) return bad(res, 'Listing not found', 404);
  const active = await db().collection('orders').countDocuments({ listingId: String(id), status: { $in: ['confirmed', 'shipped'] } });
  if (active) return bad(res, 'Cannot edit a listing with active orders', 409);
  await db().collection('listings').updateOne({ _id: id }, { $set: { ...pick(req.body), status: 'pending', updatedAt: new Date() } });
  res.json({ ok: true });
}));

// Soft-delete when orders exist, so order history is preserved
r.delete('/:id', verifyJwt, requireApprovedSeller, wrap(async (req, res) => {
  const id = oid(req.params.id);
  const l = await db().collection('listings').findOne({ _id: id, sellerId: req.user.id });
  if (!l) return bad(res, 'Listing not found', 404);
  const orders = await db().collection('orders').countDocuments({ listingId: String(id) });
  if (orders) await db().collection('listings').updateOne({ _id: id }, { $set: { status: 'removed' } });
  else await db().collection('listings').deleteOne({ _id: id });
  res.json({ ok: true });
}));
export default r;
