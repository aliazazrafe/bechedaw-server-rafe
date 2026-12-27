import { Router } from 'express';
import { db } from '../db.js';
import { wrap, esc } from '../utils/helpers.js';
const r = Router();
const FAQ = `Bechedaw.com is a community marketplace for pre-owned goods.
Buying: browse listings, click Buy Now, confirm shipping address, pay securely via Stripe. The seller ships, then you mark the order as delivered and may leave one review per delivered order.
Selling: register as a seller (or apply via Become a Seller), wait for admin approval, create listings (admin approves them before they go public).
Conditions: new, like-new, used, refurbished. Order flow: pending, confirmed, shipped, delivered (or cancelled/refunded). Payments are verified on the server.`;
const STOP = new Set('i need a an the under in for of to with and or want looking find me some used new price bdt tk taka'.split(' '));

r.post('/chat', wrap(async (req, res) => {
  const { message, history = [] } = req.body;
  if (!message || message.length > 500) return res.status(400).json({ message: 'Message required (max 500 chars)' });
  const words = message.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
  const budget = (message.match(/(\d[\d,]*)\s*(bdt|tk|taka|৳)?/i) || [])[1]?.replace(/,/g, '');
  const f = { status: { $in: ['approved', 'active'] } };
  if (words.length) f.$or = words.flatMap((w) => [{ title: { $regex: esc(w), $options: 'i' } }, { description: { $regex: esc(w), $options: 'i' } }, { location: { $regex: esc(w), $options: 'i' } }]);
  if (budget && +budget > 100) f.price = { $lte: +budget };
  // Only safe public fields are shared with the model
  const found = await db().collection('listings').find(f, { projection: { title: 1, price: 1, condition: 1, location: 1 } }).limit(6).toArray();
  const data = found.map((l) => ({ id: String(l._id), title: l.title, priceBDT: l.price, condition: l.condition, location: l.location, link: `/listings/${l._id}` }));
  const system = `You are Bechedaw Assistant. Use ONLY the platform facts and listing data below. Never invent listings, prices or availability; if nothing matches, say so and suggest browsing categories. Be concise. Mention listing links as markdown.\nFACTS:\n${FAQ}\nMATCHING LISTINGS: ${JSON.stringify(data)}`;
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.0-flash'}:generateContent?key=${process.env.GEMINI_API_KEY}`;
    const contents = [...history.slice(-6).map((h) => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: String(h.text).slice(0, 500) }] })), { role: 'user', parts: [{ text: message }] }];
    const g = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents }) });
    if (!g.ok) throw new Error(await g.text());
    const j = await g.json();
    res.json({ reply: j.candidates?.[0]?.content?.parts?.[0]?.text || 'Sorry, I could not answer that.', listings: data });
  } catch (e) {
    console.error('AI error', e.message);
    res.status(502).json({ message: 'The assistant is temporarily unavailable. Please try again.' });
  }
}));
export default r;
