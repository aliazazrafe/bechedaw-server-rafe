import { Router } from 'express';
import { db } from '../db.js';
import { wrap } from '../utils/helpers.js';
import { verifyJwt, requireRole } from '../middleware/auth.js';
const r = Router();
r.use(verifyJwt);
const monthly = (field, sum) => [{ $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, value: sum ? { $sum: sum } : { $sum: 1 } } }, { $sort: { _id: 1 } }, { $project: { _id: 0, month: '$_id', value: 1 } }];

// Challenge 4: all stats computed with aggregation pipelines
r.get('/admin', requireRole('admin'), wrap(async (req, res) => {
  const D = db(), paid = { paymentStatus: 'paid' };
  const [users, sellers, listingStatus, orders, revenue, listingTrend, orderTrend, topCategories, appTrend] = await Promise.all([
    D.collection('users').countDocuments({ role: 'user' }),
    D.collection('users').aggregate([{ $match: { role: 'seller' } }, { $group: { _id: '$sellerStatus', n: { $sum: 1 } } }]).toArray(),
    D.collection('listings').aggregate([{ $group: { _id: '$status', value: { $sum: 1 } } }, { $project: { _id: 0, name: '$_id', value: 1 } }]).toArray(),
    D.collection('orders').countDocuments(),
    D.collection('orders').aggregate([{ $match: paid }, { $group: { _id: null, total: { $sum: '$amount' } } }]).toArray(),
    D.collection('listings').aggregate(monthly()).toArray(),
    D.collection('orders').aggregate(monthly()).toArray(),
    D.collection('listings').aggregate([{ $group: { _id: '$categoryId', value: { $sum: 1 } } }, { $addFields: { c: { $toObjectId: '$_id' } } },
      { $lookup: { from: 'categories', localField: 'c', foreignField: '_id', as: 'cat' } }, { $project: { _id: 0, value: 1, name: { $first: '$cat.name' } } }, { $sort: { value: -1 } }, { $limit: 6 }]).toArray(),
    D.collection('sellerApplications').aggregate([{ $group: { _id: { m: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, s: '$status' }, n: { $sum: 1 } } }, { $sort: { '_id.m': 1 } }, { $project: { _id: 0, month: '$_id.m', status: '$_id.s', value: '$n' } }]).toArray(),
  ]);
  const sc = Object.fromEntries(sellers.map((s) => [s._id, s.n]));
  res.json({ totalUsers: users, totalSellers: sellers.reduce((a, b) => a + b.n, 0), pendingSellers: sc.pending || 0, approvedSellers: sc.approved || 0,
    totalOrders: orders, totalRevenue: revenue[0]?.total || 0, listingStatus, listingTrend, orderTrend, topCategories, applicationTrend: appTrend,
    pendingApplications: await D.collection('sellerApplications').countDocuments({ status: 'pending' }) });
}));

r.get('/seller', requireRole('seller'), wrap(async (req, res) => {
  const D = db(), sellerId = req.user.id;
  const [listingStatus, totals, revenueTrend, orderTrend, pendingShipments, recent] = await Promise.all([
    D.collection('listings').aggregate([{ $match: { sellerId, status: { $ne: 'removed' } } }, { $group: { _id: '$status', value: { $sum: 1 } } }, { $project: { _id: 0, name: '$_id', value: 1 } }]).toArray(),
    D.collection('orders').aggregate([{ $match: { sellerId } }, { $group: { _id: null, orders: { $sum: 1 }, revenue: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] } } } }]).toArray(),
    D.collection('orders').aggregate([{ $match: { sellerId, paymentStatus: 'paid' } }, ...monthly('x', '$amount')]).toArray(),
    D.collection('orders').aggregate([{ $match: { sellerId } }, ...monthly()]).toArray(),
    D.collection('orders').countDocuments({ sellerId, status: 'confirmed' }),
    D.collection('orders').find({ sellerId }).sort({ createdAt: -1 }).limit(5).toArray(),
  ]);
  res.json({ listingStatus, totalListings: listingStatus.reduce((a, b) => a + b.value, 0), totalOrders: totals[0]?.orders || 0, revenue: totals[0]?.revenue || 0, revenueTrend, orderTrend, pendingShipments, recent });
}));

r.get('/user', wrap(async (req, res) => {
  const D = db(), buyerId = req.user.id;
  const [t, recent, reviews] = await Promise.all([
    D.collection('orders').aggregate([{ $match: { buyerId } }, { $group: { _id: null, orders: { $sum: 1 }, spent: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] } } } }]).toArray(),
    D.collection('orders').find({ buyerId }).sort({ createdAt: -1 }).limit(5).toArray(),
    D.collection('reviews').find({ reviewerId: buyerId }).sort({ createdAt: -1 }).limit(5).toArray(),
  ]);
  res.json({ totalOrders: t[0]?.orders || 0, totalSpent: t[0]?.spent || 0, wishlistCount: (req.user.wishlist || []).length, recent, reviews });
}));
export default r;
