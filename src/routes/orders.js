import Stripe from 'stripe';
import { Router } from 'express';
import { db, oid } from '../db.js';
import { wrap, bad, notify } from '../utils/helpers.js';
import { verifyJwt, requireApprovedSeller } from '../middleware/auth.js';
const r = Router();
r.use(verifyJwt);
const stripe = () => new Stripe(process.env.STRIPE_SECRET_KEY);
const O = () => db().collection('orders');

// Buy Now -> creates order + Stripe Checkout. Price ALWAYS read from DB.
r.post('/checkout', wrap(async (req, res) => {
  const { listingId, shippingAddress } = req.body;
  if (!shippingAddress || shippingAddress.length < 5) return bad(res, 'Shipping address is required');
  const l = await db().collection('listings').findOne({ _id: oid(listingId), status: { $in: ['approved', 'active'] } });
  if (!l) return bad(res, 'Listing is not available');
  if (l.sellerId === req.user.id) return bad(res, 'You cannot buy your own listing');
  const dup = await O().findOne({ listingId, status: { $in: ['confirmed', 'shipped', 'delivered'] } });
  if (dup) return bad(res, 'This item has already been purchased', 409);
  await O().deleteMany({ buyerId: req.user.id, listingId, paymentStatus: 'unpaid' });
  const order = { buyerId: req.user.id, sellerId: l.sellerId, listingId, listingTitle: l.title, listingImage: l.images?.[0], amount: l.price, status: 'pending', paymentStatus: 'unpaid', shippingAddress, timeline: [{ status: 'pending', at: new Date() }], createdAt: new Date(), updatedAt: new Date() };
  const { insertedId } = await O().insertOne(order);
  const rate = +process.env.BDT_PER_USD || 120; // Stripe has no BDT; charge USD equivalent
  const session = await stripe().checkout.sessions.create({
    mode: 'payment', customer_email: req.user.email, client_reference_id: String(insertedId),
    line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: Math.max(50, Math.round((l.price / rate) * 100)), product_data: { name: l.title } } }],
    success_url: `${process.env.CLIENT_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.CLIENT_URL}/listings/${listingId}`,
    metadata: { orderId: String(insertedId) },
  });
  res.json({ url: session.url, orderId: insertedId });
}));

// Server-side verification after the gateway redirect
r.post('/verify', wrap(async (req, res) => {
  const session = await stripe().checkout.sessions.retrieve(req.body.sessionId);
  const orderId = oid(session.metadata?.orderId);
  const order = await O().findOne({ _id: orderId, buyerId: req.user.id });
  if (!order) return bad(res, 'Order not found', 404);
  if (order.paymentStatus === 'paid') return res.json({ order, duplicate: true });
  if (session.payment_status !== 'paid') {
    await O().updateOne({ _id: orderId }, { $set: { paymentStatus: 'failed' } });
    return bad(res, 'Payment not completed', 402);
  }
  const transactionId = session.payment_intent || session.id;
  try {
    await db().collection('payments').insertOne({ orderId: String(orderId), transactionId, amount: order.amount, method: 'stripe', status: 'paid', gatewayResponse: { id: session.id, status: session.payment_status }, createdAt: new Date() });
  } catch { return res.json({ order, duplicate: true }); }
  await O().updateOne({ _id: orderId }, { $set: { paymentStatus: 'paid', status: 'confirmed', updatedAt: new Date() }, $push: { timeline: { status: 'confirmed', at: new Date() } } });
  await db().collection('listings').updateOne({ _id: oid(order.listingId) }, { $set: { status: 'sold' } });
  await notify(order.sellerId, `New order for "${order.listingTitle}"`, 'order');
  await notify(order.buyerId, `Payment successful for "${order.listingTitle}"`, 'payment');
  res.json({ order: await O().findOne({ _id: orderId }) });
}));

r.get('/mine', wrap(async (req, res) => res.json(await O().find({ buyerId: req.user.id }).sort({ createdAt: -1 }).toArray())));
r.get('/sales', requireApprovedSeller, wrap(async (req, res) => {
  const rows = await O().aggregate([{ $match: { sellerId: req.user.id } }, { $sort: { createdAt: -1 } },
    { $addFields: { b: { $toObjectId: '$buyerId' } } }, { $lookup: { from: 'users', localField: 'b', foreignField: '_id', as: 'buyer' } },
    { $addFields: { buyerName: { $first: '$buyer.name' }, buyerEmail: { $first: '$buyer.email' } } }, { $project: { buyer: 0, b: 0 } }]).toArray();
  res.json(rows);
}));
r.get('/payments', wrap(async (req, res) => {
  const mine = await O().find({ $or: [{ buyerId: req.user.id }, { sellerId: req.user.id }] }, { projection: { _id: 1 } }).toArray();
  res.json(await db().collection('payments').find({ orderId: { $in: mine.map((o) => String(o._id)) } }).sort({ createdAt: -1 }).toArray());
}));
r.get('/:id', wrap(async (req, res) => {
  const o = await O().findOne({ _id: oid(req.params.id) });
  if (!o || (o.buyerId !== req.user.id && o.sellerId !== req.user.id && req.user.role !== 'admin')) return bad(res, 'Order not found', 404);
  const seller = await db().collection('users').findOne({ _id: oid(o.sellerId) }, { projection: { name: 1, email: 1, businessName: 1, phone: 1 } });
  res.json({ ...o, seller, reviewed: !!(await db().collection('reviews').findOne({ orderId: String(o._id) })) });
}));
const move = (from, to, who) => wrap(async (req, res) => {
  const o = await O().findOne({ _id: oid(req.params.id), [who]: req.user.id });
  if (!o) return bad(res, 'Order not found', 404);
  if (o.paymentStatus !== 'paid' || o.status !== from) return bad(res, `Order must be ${from}`, 409);
  await O().updateOne({ _id: o._id }, { $set: { status: to, updatedAt: new Date() }, $push: { timeline: { status: to, at: new Date() } } });
  await notify(who === 'sellerId' ? o.buyerId : o.sellerId, `Order "${o.listingTitle}" is now ${to}`, 'order');
  res.json({ ok: true });
});
r.patch('/:id/ship', requireApprovedSeller, move('confirmed', 'shipped', 'sellerId'));
r.patch('/:id/deliver', move('shipped', 'delivered', 'buyerId'));
export default r;
