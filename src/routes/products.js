const express = require('express');
const router = express.Router();
try {
  const { all } = require('../db');
  router.get('/', async (req, res) => {
    const rows = await all('SELECT * FROM products');
    res.json(rows);
  });
} catch (e) {
  router.get('/', (req, res) => res.json([]));
}
module.exports = router;
