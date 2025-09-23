const express = require('express');
const router = express.Router();
router.post('/', async (req, res) => {
  res.status(201).json({ sale_id: 1, invoice: '/invoices/sample.pdf' });
});
module.exports = router;
