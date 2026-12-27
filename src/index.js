import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB } from './db.js';
import listings from './routes/listings.js';
import orders from './routes/orders.js';
import admin from './routes/admin.js';
import stats from './routes/stats.js';
import ai from './routes/ai.js';
import misc from './routes/misc.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL?.split(','), credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.get('/', (_, res) => res.json({ name: 'Bechedaw API', status: 'ok' }));


app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (e) {
    next(e);
  }
});
app.use('/api/listings', listings);
app.use('/api/orders', orders);
app.use('/api/admin', admin);
app.use('/api/stats', stats);
app.use('/api/ai', ai);
app.use('/api', misc);
app.use((req, res) => res.status(404).json({ message: 'Route not found' }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ message: err.message || 'Server error' }); });

const port = process.env.PORT || 5000;

if (!process.env.VERCEL) app.listen(port, () => console.log(`API on ${port}`));
export default app;