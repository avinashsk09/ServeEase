const express = require('express');
const router = express.Router();
const serviceController = require('../controllers/serviceController');

router.get('/', serviceController.listServices);
router.get('/:id', serviceController.showService);

module.exports = router;
