const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(helmet());
app.use(cors({ origin: env.clientUrl.split(','), credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true })); // SSLCommerz callbacks are form posts
app.use(morgan('dev'));

app.get('/', (req, res) => res.json({ success: true, message: 'PixelMart API is running' }));
app.get('/health', (req, res) => res.json({ ok: true }));

app.use('/api/products', require('./modules/products/products.routes'));
app.use('/api/me', require('./modules/me/me.routes'));

const sellerApps = require('./modules/seller-applications/sellerApplications.routes');
app.use('/api/seller-applications', sellerApps.userRouter);
app.use('/api/admin/seller-applications', sellerApps.adminRouter);
app.use('/api/seller/products', require('./modules/seller-products/sellerProducts.routes'));
app.use('/api/admin/products', require('./modules/admin-products/adminProducts.routes'));

app.use('/api/orders', require('./modules/orders/orders.routes'));
app.use('/api/downloads', require('./modules/orders/downloads.routes'));
app.use('/api/payments', require('./modules/payments/payments.routes'));
app.use('/api/reviews', require('./modules/reviews/reviews.routes'));
app.use('/api/ai', require('./modules/ai/ai.routes'));

app.use('/api/dashboard', require('./modules/dashboard/dashboard.routes'));
const sellers = require('./modules/sellers/sellers.routes');
app.use('/api/sellers', sellers.publicRouter);
app.use('/api/seller', sellers.ownRouter);
app.use('/api/admin', require('./modules/admin/admin.routes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
