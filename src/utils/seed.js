// Bechedaw demo data. Put this at server/src/utils/seed.js and run: npm run seed
// Safe to re-run: it updates the demo records and never deletes your other data.
import 'dotenv/config';
import { hashPassword } from 'better-auth/crypto';
import { connectDB, getMongoClient, ObjectId } from '../db.js';

const PASSWORD = 'Bechedaw@123'; // same password for every demo account
const db = await connectDB();

// Fixed ids per group, so re-running never creates duplicates
const id = (group, n) => new ObjectId(`66${group}${String(n).padStart(22 - group.length, '0')}`);
const daysAgo = (d) => new Date(Date.now() - d * 86400000);
const put = (col, doc) => db.collection(col).replaceOne({ _id: doc._id }, doc, { upsert: true });

/* ---------- categories ---------- */
const categoryList = [
  ['Electronics', 'Phones, laptops, gadgets', 'https://cdn.dummyjson.com/product-images/smartphones/iphone-13-pro/1.webp'],
  ['Furniture', 'Beds, sofas, tables', 'https://cdn.dummyjson.com/product-images/furniture/annibale-colombo-sofa/1.webp'],
  ['Vehicles', 'Bikes, cars, scooters', 'https://cdn.dummyjson.com/product-images/motorcycle/kawasaki-z800/1.webp'],
  ['Books', 'Textbooks and novels', 'https://covers.openlibrary.org/b/isbn/9780061120084-L.jpg'],
  ['Fashion', 'Clothing and accessories', 'https://cdn.dummyjson.com/product-images/womens-bags/women-handbag-black/1.webp'],
  ['Home Appliances', 'Fridges, fans, cookers', 'https://cdn.dummyjson.com/product-images/kitchen-accessories/microwave-oven/1.webp'],
];
const cat = {};
for (const [i, [name, description, tag]] of categoryList.entries()) {
  const old = await db.collection('categories').findOne({ name });
  const _id = old?._id || id('01', i + 1);
  await put('categories', { _id, name, description, image: tag, isActive: true, createdAt: old?.createdAt || daysAgo(200) });
  cat[name] = String(_id);
}

/* ---------- users + Better Auth credential accounts ---------- */
// key, name, email, role, sellerStatus, location, businessName, joined days ago
const userList = [
  ['admin', 'Bechedaw Admin', 'admin@bechedaw.com', 'admin', null, 'Dhaka', null, 210],
  ['rahim', 'Rahim Uddin', 'seller@bechedaw.com', 'seller', 'approved', 'Dhaka', 'Rahim Gadget Corner', 180],
  ['nusrat', 'Nusrat Jahan', 'nusrat@bechedaw.com', 'seller', 'approved', 'Chattogram', 'Nusrat Home Store', 165],
  ['tanvir', 'Tanvir Hasan', 'tanvir@bechedaw.com', 'seller', 'approved', 'Tangail', 'Tanvir Wheels', 150],
  ['farzana', 'Farzana Akter', 'farzana@bechedaw.com', 'seller', 'approved', 'Sylhet', 'Farzana Book & Style', 140],
  ['sabbir', 'Sabbir Ahmed', 'pending@bechedaw.com', 'seller', 'pending', 'Rajshahi', 'Sabbir Electronics', 12],
  ['sadia', 'Sadia Islam', 'user@bechedaw.com', 'user', null, 'Dhaka', null, 130],
  ['imran', 'Imran Hossain', 'imran@bechedaw.com', 'user', null, 'Khulna', null, 110],
  ['mitu', 'Mitu Rahman', 'mitu@bechedaw.com', 'user', null, 'Mymensingh', null, 90],
  ['arif', 'Arif Chowdhury', 'arif@bechedaw.com', 'user', null, 'Cumilla', 'Arif Traders', 60],
  ['rakib', 'Rakib Khan', 'rakib@bechedaw.com', 'user', 'rejected', 'Barishal', 'Rakib Mart', 45],
];
const hashed = await hashPassword(PASSWORD);
const user = {};
for (const [i, [key, name, email, role, sellerStatus, address, businessName, joined]] of userList.entries()) {
  const old = await db.collection('users').findOne({ email });
  const _id = old?._id || id('02', i + 1);
  const image = `https://i.pravatar.cc/300?u=${key}`;
  await put('users', {
    _id, name, email, emailVerified: true, image, profileImage: image, role,
    ...(sellerStatus && { sellerStatus }),
    ...(businessName && { businessName, businessDescription: `${businessName}: quality pre-owned items at fair prices.` }),
    phone: `017000000${String(i + 1).padStart(2, '0')}`, address, isBanned: false, wishlist: [],
    createdAt: daysAgo(joined), updatedAt: new Date(),
  });
  // If you already registered this email yourself, your own password is kept
  await db.collection('account').updateOne(
    { userId: _id, providerId: 'credential' },
    { $setOnInsert: { userId: _id, providerId: 'credential', accountId: String(_id), password: hashed, createdAt: new Date(), updatedAt: new Date() } },
    { upsert: true },
  );
  user[key] = { _id, id: String(_id), name, email, address, businessName };
}

/* ---------- listings ---------- */
// title, category, seller, price (BDT), condition, status, featured, image URL, description
const listingList = [
  ["iPhone 13 Pro 128GB", 'Electronics', 'rahim', 62000, 'used', 'approved', true, "https://cdn.dummyjson.com/product-images/smartphones/iphone-13-pro/1.webp", "Battery health 86%. Face ID and camera work perfectly. Comes with box and cable."],
  ["Samsung Galaxy S10", 'Electronics', 'rahim', 18000, 'like-new', 'approved', false, "https://cdn.dummyjson.com/product-images/smartphones/samsung-galaxy-s10/1.webp", "Well kept phone, no screen damage. Original charger included."],
  ["Dell XPS 13 Laptop", 'Electronics', 'rahim', 42000, 'refurbished', 'sold', false, "https://cdn.dummyjson.com/product-images/laptops/new-dell-xps-13-9300-laptop/1.webp", "Core i5 8th gen, 8GB RAM, 256GB SSD. Freshly serviced, good for students."],
  ["Apple AirPods Max", 'Electronics', 'rahim', 32000, 'like-new', 'approved', true, "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods-max-silver/1.webp", "Noise cancelling headphones with long battery life, barely used."],
  ["iPad Mini 2021", 'Electronics', 'rahim', 38000, 'used', 'approved', true, "https://cdn.dummyjson.com/product-images/tablets/ipad-mini-2021-starlight/1.webp", "Compact tablet in great condition, ideal for notes and reading."],
  ["Apple Watch Series 4", 'Electronics', 'rahim', 9500, 'new', 'pending', false, "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-watch-series-4-gold/1.webp", "Smart watch with charger, light signs of use."],
  ["Wooden Bedside Table", 'Furniture', 'nusrat', 4200, 'used', 'approved', true, "https://cdn.dummyjson.com/product-images/furniture/bedside-table-african-cherry/1.webp", "Strong wooden side table. Minor marks on the top surface."],
  ["Three Seater Sofa", 'Furniture', 'nusrat', 18500, 'used', 'approved', false, "https://cdn.dummyjson.com/product-images/furniture/annibale-colombo-sofa/1.webp", "Comfortable fabric sofa, recently cleaned. Buyer arranges transport."],
  ["Queen Size Bed Frame", 'Furniture', 'nusrat', 22000, 'like-new', 'sold', false, "https://cdn.dummyjson.com/product-images/furniture/annibale-colombo-bed/1.webp", "Mahogany finish bed frame, one year old, selling because of relocation."],
  ["Executive Office Chair", 'Furniture', 'nusrat', 3800, 'refurbished', 'approved', false, "https://cdn.dummyjson.com/product-images/furniture/knoll-saarinen-executive-conference-chair/1.webp", "Comfortable chair with back support, recently serviced."],
  ["Table Lamp", 'Furniture', 'nusrat', 1200, 'used', 'approved', false, "https://cdn.dummyjson.com/product-images/home-decoration/table-lamp/1.webp", "Decorative lamp in working condition."],
  ["Electric Stove", 'Home Appliances', 'nusrat', 3500, 'used', 'approved', true, "https://cdn.dummyjson.com/product-images/kitchen-accessories/electric-stove/1.webp", "Heats quickly and works well. Used for one year."],
  ["Kitchen Blender", 'Home Appliances', 'nusrat', 1600, 'like-new', 'sold', false, "https://cdn.dummyjson.com/product-images/kitchen-accessories/boxed-blender/1.webp", "Used only a few times. Comes with the jar and box."],
  ["Hand Blender", 'Home Appliances', 'nusrat', 1400, 'used', 'approved', false, "https://cdn.dummyjson.com/product-images/kitchen-accessories/hand-blender/1.webp", "Runs smoothly, easy to clean."],
  ["Microwave Oven 20L", 'Home Appliances', 'nusrat', 6200, 'used', 'pending', false, "https://cdn.dummyjson.com/product-images/kitchen-accessories/microwave-oven/1.webp", "Heats evenly, turntable intact. Selling after buying a bigger one."],
  ["Kawasaki Z800 Motorcycle", 'Vehicles', 'tanvir', 650000, 'used', 'approved', true, "https://cdn.dummyjson.com/product-images/motorcycle/kawasaki-z800/1.webp", "Well maintained sports bike, papers updated. Single owner."],
  ["Sportbike Motorcycle", 'Vehicles', 'tanvir', 185000, 'used', 'sold', false, "https://cdn.dummyjson.com/product-images/motorcycle/sportbike-motorcycle/1.webp", "Reliable bike with new tyres, registration complete."],
  ["Scooter Motorcycle", 'Vehicles', 'tanvir', 92000, 'used', 'approved', false, "https://cdn.dummyjson.com/product-images/motorcycle/scooter-motorcycle/1.webp", "Smooth engine, well maintained, registration complete."],
  ["Commuter Motorcycle", 'Vehicles', 'tanvir', 95000, 'like-new', 'approved', false, "https://cdn.dummyjson.com/product-images/motorcycle/generic-motorcycle/1.webp", "Fuel efficient bike for daily use, recently serviced."],
  ["Chrysler 300 Touring", 'Vehicles', 'tanvir', 2800000, 'new', 'approved', false, "https://cdn.dummyjson.com/product-images/vehicle/300-touring/1.webp", "Comfortable sedan with full service history."],
  ["Dodge Charger SXT", 'Vehicles', 'tanvir', 3200000, 'used', 'rejected', false, "https://cdn.dummyjson.com/product-images/vehicle/charger-sxt-rwd/1.webp", "Needs some repair work. Price is negotiable."],
  ["Introduction to Algorithms", 'Books', 'farzana', 1200, 'used', 'approved', true, "https://covers.openlibrary.org/b/isbn/9780262033848-L.jpg", "Computer science textbook, some highlighted pages."],
  ["To Kill a Mockingbird", 'Books', 'farzana', 400, 'like-new', 'sold', false, "https://covers.openlibrary.org/b/isbn/9780061120084-L.jpg", "Classic novel, almost unmarked."],
  ["Nineteen Eighty-Four", 'Books', 'farzana', 350, 'used', 'approved', false, "https://covers.openlibrary.org/b/isbn/9780451524935-L.jpg", "Paperback in readable condition."],
  ["The Great Gatsby", 'Books', 'farzana', 300, 'used', 'approved', false, "https://covers.openlibrary.org/b/isbn/9780743273565-L.jpg", "Paperback with a few pencil notes."],
  ["Black Evening Gown", 'Fashion', 'farzana', 3500, 'like-new', 'approved', true, "https://cdn.dummyjson.com/product-images/womens-dresses/black-women's-gown/1.webp", "Worn once at a family programme."],
  ["Men Check Shirt", 'Fashion', 'farzana', 700, 'used', 'sold', false, "https://cdn.dummyjson.com/product-images/mens-shirts/men-check-shirt/1.webp", "Size M cotton shirt in good condition."],
  ["Ladies Handbag", 'Fashion', 'farzana', 950, 'like-new', 'approved', false, "https://cdn.dummyjson.com/product-images/womens-bags/women-handbag-black/1.webp", "Spacious shoulder bag with inner pockets, very lightly used."],
  ["Brown Leather Watch", 'Fashion', 'farzana', 2200, 'used', 'approved', false, "https://cdn.dummyjson.com/product-images/mens-watches/brown-leather-belt-watch/1.webp", "Classic design, new battery fitted last month."],
  ["Puma Trainers Size 42", 'Fashion', 'farzana', 1700, 'new', 'pending', false, "https://cdn.dummyjson.com/product-images/mens-shoes/puma-future-rider-trainers/1.webp", "Brand new pair, wrong size ordered."],
];
const listing = [];
for (const [i, [title, category, seller, price, condition, status, isFeatured, image, description]] of listingList.entries()) {
  const doc = {
    _id: id('03', i + 1), title, description, price, categoryId: cat[category], condition, location: user[seller].address,
    images: [image], sellerId: user[seller].id, status, isFeatured,
    views: ((i * 47) % 260) + 12, createdAt: daysAgo(150 - i * 4), updatedAt: new Date(),
  };
  await put('listings', doc);
  listing.push(doc);
}

/* ---------- orders + payments ---------- */
// listing number, buyer, order status, payment status, days ago
const orderList = [
  [3, 'sadia', 'delivered', 'paid', 75],
  [9, 'imran', 'delivered', 'paid', 55],
  [23, 'sadia', 'delivered', 'paid', 30],
  [13, 'mitu', 'delivered', 'paid', 20],
  [17, 'arif', 'shipped', 'paid', 6],
  [27, 'sadia', 'confirmed', 'paid', 2],
  [1, 'imran', 'pending', 'unpaid', 1],
  [8, 'mitu', 'cancelled', 'failed', 40],
  [2, 'arif', 'refunded', 'refunded', 25],
];
const flow = ['pending', 'confirmed', 'shipped', 'delivered'];
const order = [];
for (const [i, [no, buyer, status, paymentStatus, ago]] of orderList.entries()) {
  const l = listing[no - 1];
  const steps = flow.includes(status) ? flow.slice(0, flow.indexOf(status) + 1) : ['pending', status];
  const doc = {
    _id: id('04', i + 1), buyerId: user[buyer].id, sellerId: l.sellerId, listingId: String(l._id),
    listingTitle: l.title, listingImage: l.images[0], amount: l.price, status, paymentStatus,
    shippingAddress: `House ${12 + i}, Main Road, ${user[buyer].address}`,
    timeline: steps.map((s, n) => ({ status: s, at: daysAgo(Math.max(0, ago - n * 0.5)) })),
    createdAt: daysAgo(ago), updatedAt: daysAgo(Math.max(0, ago - 2)),
  };
  await put('orders', doc);
  order.push({ ...doc, buyer });
  if (paymentStatus !== 'unpaid') {
    await put('payments', {
      _id: id('05', i + 1), orderId: String(doc._id), transactionId: `demo_txn_${1000 + i}`, amount: l.price,
      method: 'stripe', status: paymentStatus, gatewayResponse: { demo: true }, createdAt: daysAgo(ago),
    });
  }
}

/* ---------- reviews (delivered orders only) ---------- */
const comments = [
  [5, 'Laptop was exactly as described and the seller replied quickly.'],
  [4, 'Good bed frame, delivery took one extra day but quality is fine.'],
  [5, 'The book was almost new. Saved me a lot of money.'],
  [4, 'Blender works well and was packed carefully.'],
];
for (const [i, o] of order.filter((x) => x.status === 'delivered').entries()) {
  const [rating, comment] = comments[i];
  await put('reviews', {
    _id: id('06', i + 1), orderId: String(o._id), reviewerId: o.buyerId, reviewerName: user[o.buyer].name,
    sellerId: o.sellerId, listingId: o.listingId, listingTitle: o.listingTitle, rating, comment, createdAt: o.updatedAt,
  });
}

/* ---------- wishlists ---------- */
for (const [key, nums] of Object.entries({ sadia: [4, 16, 26], imran: [5, 7], mitu: [12, 22] })) {
  await db.collection('users').updateOne({ _id: user[key]._id }, { $set: { wishlist: nums.map((n) => String(listing[n - 1]._id)) } });
}

/* ---------- seller applications ---------- */
const applications = [
  ['rahim', 'approved', 175], ['nusrat', 'approved', 160], ['tanvir', 'approved', 145], ['farzana', 'approved', 135],
  ['sabbir', 'pending', 11], ['arif', 'pending', 8], ['rakib', 'rejected', 35],
];
for (const [i, [key, status, ago]] of applications.entries()) {
  const u = user[key];
  await put('sellerApplications', {
    _id: id('07', i + 1), userId: u.id, userName: u.name, userEmail: u.email, businessName: u.businessName,
    businessDescription: `${u.businessName}: quality pre-owned items at fair prices.`,
    nidOrDocument: 'https://placehold.co/800x600?text=Demo+NID', status, createdAt: daysAgo(ago),
    ...(status !== 'pending' && { reviewedBy: user.admin.id, reviewedAt: daysAgo(ago - 2) }),
  });
}

/* ---------- notifications ---------- */
const notes = [
  ['rahim', 'Your listing "iPhone 13 Pro 128GB" was approved', 'listing', false],
  ['farzana', 'New order for "Men Check Shirt"', 'order', false],
  ['sadia', 'Payment successful for "Men Check Shirt"', 'payment', false],
  ['arif', 'Order "Sportbike Motorcycle" is now shipped', 'order', true],
  ['rakib', 'Your seller application was rejected', 'seller', true],
];
for (const [i, [key, message, type, read]] of notes.entries()) {
  await put('notifications', { _id: id('08', i + 1), userId: user[key].id, message, type, read, createdAt: daysAgo(i + 1) });
}

console.log(`Seed done: ${userList.length} users, ${categoryList.length} categories, ${listingList.length} listings, ${orderList.length} orders`);
console.log(`Admin:  admin@bechedaw.com  / ${PASSWORD}`);
console.log(`Seller: seller@bechedaw.com / ${PASSWORD}`);
console.log(`User:   user@bechedaw.com   / ${PASSWORD}`);
await getMongoClient().close();