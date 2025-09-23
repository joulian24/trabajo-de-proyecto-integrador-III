const express = require('express');
const router = express.Router();
const { run, all, get } = require('../db');

// Crear producto
router.post('/', async (req, res) => {
  try {
    const { sku, name, price, stock = 0, category } = req.body;
    const result = await run(
      `INSERT INTO products (sku, name, price, stock, category) VALUES (?, ?, ?, ?, ?)`,
      [sku, name, price, stock, category]
    );
    res.status(201).json({ id: result.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Listar
router.get('/', async (req, res) => {
  try {
    const rows = await all(`SELECT * FROM products`);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Obtener por id
router.get('/:id', async (req, res) => {
  try {
    const row = await get(`SELECT * FROM products WHERE id = ?`, [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Not found' });
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Actualizar
router.put('/:id', async (req, res) => {
  try {
    const { sku, name, price, stock, category } = req.body;
    await run(
      `UPDATE products SET sku = ?, name = ?, price = ?, stock = ?, category = ? WHERE id = ?`,
      [sku, name, price, stock, category, req.params.id]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Eliminar
router.delete('/:id', async (req, res) => {
  try {
    await run(`DELETE FROM products WHERE id = ?`, [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
