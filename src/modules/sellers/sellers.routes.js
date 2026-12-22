const express = require('express');
const c = require('./sellers.controller');
const { verifySeller } = require('../../middleware/auth');

const publicRouter = express.Router();
publicRouter.get('/featured', c.featured);
publicRouter.get('/:id', c.profile);

const ownRouter = express.Router();
ownRouter.get('/sales', verifySeller, c.sales);
ownRouter.get('/reviews', verifySeller, c.reviews);

module.exports = { publicRouter, ownRouter };
