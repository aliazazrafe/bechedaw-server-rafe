# Bechedaw.com - Community Buy & Sell Marketplace

## Purpose

Bechedaw.com is a full-stack, role-based community marketplace for buying and selling pre-owned products. It replaces scattered social media buy-and-sell groups with a centralized, searchable platform that offers verified sellers, moderated listings, secure online payment, buyer reviews and admin oversight.

## Live URL

https://bechedaw-client-rafe.vercel.app

## Repository Link (Client)

https://github.com/aliazazrafe/bechedaw-client-rafe

## Key Features

### Authentication and Authorization
- Email and password authentication with BetterAuth and the MongoDB adapter, plus Google login
- Registration as a Buyer or a Seller
- JWT verification on the Express backend with role-based access for Admin, User and Seller
- Pending sellers cannot access seller-only APIs
- Become a Seller application with NID/document upload

### Marketplace
- Featured listings, popular categories and customer testimonials on the home page
- Search by title and description
- Filtering by category, price range, condition and location
- Sorting by price, newest and popularity
- Backend pagination
- Listing details with seller rating and reviews
- Wishlist

### Orders and Payment
- Secure checkout with Stripe
- Server-side payment verification, with the price always read from the database
- Protection against duplicate payments
- Order tracking with a status timeline
- Printable payment receipt
- One review per delivered order

### User (Buyer) Dashboard
- Overview of orders, total spending, wishlist, recent orders and reviews
- My Orders, Payment History, My Reviews, Wishlist, Become a Seller and Profile

### Seller Dashboard
- Overview of listings, orders, revenue and pending shipments, with charts
- Create, edit and delete listings
- Sales management, My Purchases, Payment History and Profile

### Admin Dashboard
- Platform statistics and charts
- Manage users and sellers, including ban, promote, approve and suspend
- Approve, reject, feature and remove listings
- Category management
- Order management and refund handling
- Transaction and review management

### AI Shopping Assistant
- Bechedaw Assistant, powered by the Google Gemini API
- Recommends listings from actual platform data
- Answers questions about buying, selling, payments and reviews

### Analytics and Design
- Dashboard statistics generated with MongoDB aggregation pipelines
- Responsive design for mobile, tablet and desktop
- Loading states, toast notifications, confirmation dialogs, 404 and Unauthorized pages

## Test Credentials

| Role   | Email               | Password       |
| ------ | ------------------- | -------------- |
| Admin  | admin@bechedaw.com  | `Bechedaw@123` |
| Seller | seller@bechedaw.com | `Bechedaw@123` |
| User   | user@bechedaw.com   | `Bechedaw@123` |

## NPM Packages Used

### Client
- `next`
- `react`
- `react-dom`
- `better-auth`
- `mongodb`
- `framer-motion`
- `lucide-react`
- `next-themes`
- `react-hot-toast`
- `recharts`
- `tailwindcss` (dev)
- `postcss` (dev)
- `autoprefixer` (dev)

### Server
- `express`
- `mongodb`
- `better-auth`
- `@better-auth/mongo-adapter`
- `jose`
- `stripe`
- `cors`
- `dotenv`
