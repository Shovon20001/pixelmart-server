# PixelMart Server

Express + MongoDB API for **PixelMart**, a multi-vendor digital product marketplace.

## Live URL
_Add after deployment._

## Key features (so far)
- Modular Express structure
- Server-side search, filter, sort and pagination (single aggregation)
- Better Auth session verification and role middleware (`verifyToken`, `verifyAdmin`, `verifySeller`, `verifyBuyer`)
- MongoDB indexes on frequently queried fields
- Secrets kept in environment variables

## Auth verification
The server forwards the Better Auth session cookie or Bearer token to `AUTH_URL/api/auth/get-session`. The user's role and blocked status are then loaded from MongoDB, never from the client. 401 = missing/invalid/expired, 403 = blocked or wrong role.

## Products API
`GET /api/products?search=&category=&minPrice=&maxPrice=&rating=&fileType=&sort=price_asc|price_desc|newest|popular&page=&limit=`

## Packages
express, cors, helmet, morgan, mongodb, dotenv

## Run
```
cp .env.example .env
npm install
npm run dev
```

## Seller & product API (Phase 2A)
- `POST /api/seller-applications` (buyer), `GET /api/seller-applications/me`
- `GET /api/admin/seller-applications`, `PATCH /api/admin/seller-applications/:id` (`status`, `reason`)
- Seller (role `seller`): `POST /api/seller/products/upload` (multipart `file`, 25 MB), `POST/GET/PUT/DELETE /api/seller/products`
- Admin: `GET /api/admin/products`, `PATCH .../:id/approve|reject|archive`, `DELETE .../:id`
- Product files are stored privately in MongoDB GridFS; only a `fileKey` is saved on the product. File size and type are taken from the stored file, not the client.
- Extra package: multer

## Orders, payment, downloads, reviews, AI (Phase 2B)
- Cart lives in the client; the server rebuilds prices from the database: `POST /api/orders/preview`
- `POST /api/payments/init` creates an unpaid order and an SSLCommerz session. `success`, `fail`, `cancel` and `ipn` callbacks are handled by the server. An order becomes paid only after SSLCommerz's validation API confirms `val_id`, amount, currency and `tran_id`.
- `GET /api/orders/my`, `GET /api/orders/:id` (order id or transaction id, own orders only)
- `GET /api/downloads`, `GET /api/downloads/:productId/file` (streams the private file only to verified purchasers)
- Reviews: `POST /api/reviews`, `PUT/DELETE /api/reviews/:id`, `GET /api/reviews/my`, `/product/:productId`, `/latest`, `/eligibility/:productId`
- `POST /api/ai/recommend` calls OpenAI from the server; only real catalog products are returned
- Prices are in BDT. Env: `SERVER_URL`, `SSLC_STORE_ID`, `SSLC_STORE_PASSWORD`, `SSLC_IS_LIVE`, `OPENAI_API_KEY`, `OPENAI_MODEL`

## Dashboards, admin and profiles (Phase 3)

- `GET /api/dashboard/buyer|seller|admin` (MongoDB aggregation)
- `GET /api/seller/sales`, `GET /api/seller/reviews?productId=&rating=`
- `GET /api/sellers/featured`, `GET /api/sellers/:id`
- `GET /api/me/profile`, `PATCH /api/me` (name, image, phone, bio)
- Admin: `GET /api/admin/users|orders|payments|reviews`, `PATCH /api/admin/users/:id/role|status`, `DELETE /api/admin/reviews/:id` (reason required)
