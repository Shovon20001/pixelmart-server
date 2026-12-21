const express = require('express');
const c = require('./sellerApplications.controller');
const { verifyBuyer, verifyAdmin, verifyToken } = require('../../middleware/auth');

const userRouter = express.Router();
userRouter.post('/', verifyBuyer, c.apply);
userRouter.get('/me', verifyToken, c.myApplication);

const adminRouter = express.Router();
adminRouter.get('/', verifyAdmin, c.adminList);
adminRouter.patch('/:id', verifyAdmin, c.adminReview);

module.exports = { userRouter, adminRouter };
