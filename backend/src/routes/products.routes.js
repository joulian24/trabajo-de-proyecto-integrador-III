const express = require("express");

const router = express.Router();

const { all, run, get } = require("../db");

const {
authRequired,
adminRequired,
} = require("../middleware/auth.middleware");

function mapProduct(row) {
return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    category: row.category,
    price: Number(row.price),
    stock: Number(row.stock),
    minStock: Number(row.min_stock),
    active: Boolean(row.active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
};
}

function toNumber(value, fallback = 0) {
    const parsed = Number(value);

    return Number.isFinite(parsed)
    ? parsed
    : fallback;
}

async function recordAuditLog(
    userId,   
    action,
    entity,
    entityId = null,
    details = null
) {
    await run(
    `
        INSERT INTO audit_logs (
        user_id,
        action,
        entity,
        entity_id,
        details
        )
        VALUES (?, ?, ?, ?, ?)
    `,
    [
        userId,
        action,
        entity,
        entityId,
        details ? String(details) : null,
    ]
    );
}

router.get("/", authRequired, async (req, res, next) => {
try {
    const filters = [];
    const params = [];

    if (req.query.includeInactive !== "true") {
    filters.push("active = 1");
    }

    if (req.query.search) {
    const search = `%${String(req.query.search).trim()}%`;

    filters.push("(name LIKE ? OR sku LIKE ? OR category LIKE ?)");

    params.push(search, search, search);
    }

    if (req.query.lowStock === "true") {
    filters.push("stock <= min_stock");
    }

    const whereSql = filters.length
    ? `WHERE ${filters.join(" AND ")}`
    : "";

    const products = await all(
    `
        SELECT
        id,
        name,
        sku,
        category,
        price,
        stock,
        min_stock,
        active,
        created_at,
        updated_at
        FROM products
        ${whereSql}
        ORDER BY name ASC
    `,
    params
    );

    res.json(products.map(mapProduct));
} catch (error) {
    next(error);
}
});

router.post(
  "/",
  authRequired,
  adminRequired,
  async (req, res, next) => {
    try {
      const name = String(req.body.name || "").trim();

      const sku = String(req.body.sku || "")
        .trim()
        .toUpperCase();

      const category = String(
        req.body.category || "General"
      ).trim();

      const price = toNumber(req.body.price, NaN);

      const stock = toNumber(req.body.stock, NaN);

      const minStock = toNumber(req.body.minStock, 5);

      if (!name || !sku) {
        return res.status(400).json({
          error: "Nombre y SKU son obligatorios",
        });
      }

      if (!Number.isFinite(price) || price < 0) {
        return res.status(400).json({
          error: "Precio inválido",
        });
      }

      if (!Number.isInteger(stock) || stock < 0) {
        return res.status(400).json({
          error: "Stock inválido",
        });
      }

      if (!Number.isInteger(minStock) || minStock < 0) {
        return res.status(400).json({
          error: "Stock mínimo inválido",
        });
      }

      const inserted = await run(
        `
          INSERT INTO products (
            name,
            sku,
            category,
            price,
            stock,
            min_stock
          )
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        [
          name,
          sku,
          category || "General",
          price,
          stock,
          minStock,
        ]
      );

      await recordAuditLog(
        req.user.id,
        "CREATE_PRODUCT",
        "product",
        inserted.id,
        JSON.stringify({
          name,
          sku,
          category,
          price,
          stock,
          minStock,
        })
      );

      const product = await get(
        `
          SELECT
            id,
            name,
            sku,
            category,
            price,
            stock,
            min_stock,
            active,
            created_at,
            updated_at
          FROM products
          WHERE id = ?
        `,
        [inserted.id]
      );

      res.status(201).json(mapProduct(product));
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT") {
        return res.status(400).json({
          error: "El SKU ya existe",
        });
      }

      next(error);
    }
  }
);

router.put(
  "/:id",
  authRequired,
  adminRequired,
  async (req, res, next) => {
    try {
      const productId = Number(req.params.id);

      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({
          error: "ID de producto inválido",
        });
      }

      const existing = await get(
        "SELECT id FROM products WHERE id = ?",
        [productId]
      );

      if (!existing) {
        return res.status(404).json({
          error: "Producto no encontrado",
        });
      }

      const name = String(req.body.name || "").trim();

      const sku = String(req.body.sku || "")
        .trim()
        .toUpperCase();

      const category = String(
        req.body.category || "General"
      ).trim();

      const price = toNumber(req.body.price, NaN);

      const stock = toNumber(req.body.stock, NaN);

      const minStock = toNumber(req.body.minStock, 5);

      if (!name || !sku) {
        return res.status(400).json({
          error: "Nombre y SKU son obligatorios",
        });
      }

      if (!Number.isFinite(price) || price < 0) {
        return res.status(400).json({
          error: "Precio inválido",
        });
      }

      if (!Number.isInteger(stock) || stock < 0) {
        return res.status(400).json({
          error: "Stock inválido",
        });
      }

      if (!Number.isInteger(minStock) || minStock < 0) {
        return res.status(400).json({
          error: "Stock mínimo inválido",
        });
      }

      await run(
        `
          UPDATE products
          SET
            name = ?,
            sku = ?,
            category = ?,
            price = ?,
            stock = ?,
            min_stock = ?,
            updated_at = datetime('now', 'localtime')
          WHERE id = ?
        `,
        [
          name,
          sku,
          category || "General",
          price,
          stock,
          minStock,
          productId,
        ]
      );

      await recordAuditLog(
        req.user.id,
        "UPDATE_PRODUCT",
        "product",
        productId,
        JSON.stringify({
          name,
          sku,
          category,
          price,
          stock,
          minStock,
        })
      );

      const updated = await get(
        `
          SELECT
            id,
            name,
            sku,
            category,
            price,
            stock,
            min_stock,
            active,
            created_at,
            updated_at
          FROM products
          WHERE id = ?
        `,
        [productId]
      );

      res.json(mapProduct(updated));
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT") {
        return res.status(400).json({
          error: "El SKU ya existe",
        });
      }

      next(error);
    }
  }
);

router.patch(
  "/:id/stock",
  authRequired,
  adminRequired,
  async (req, res, next) => {
    try {
      const productId = Number(req.params.id);

      const stock = toNumber(req.body.stock, NaN);

      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({
          error: "ID de producto inválido",
        });
      }

      if (!Number.isInteger(stock) || stock < 0) {
        return res.status(400).json({
          error: "Stock inválido",
        });
      }

      const result = await run(
        `
          UPDATE products
          SET stock = ?, updated_at = datetime('now', 'localtime')
          WHERE id = ? AND active = 1
        `,
        [stock, productId]
      );

      if (result.changes === 0) {
        return res.status(404).json({
          error: "Producto no encontrado o inactivo",
        });
      }

      const product = await get(
        `
          SELECT
            id,
            name,
            sku,
            category,
            price,
            stock,
            min_stock,
            active,
            created_at,
            updated_at
          FROM products
          WHERE id = ?
        `,
        [productId]
      );

      res.json(mapProduct(product));
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  "/:id",
  authRequired,
  adminRequired,
  async (req, res, next) => {
    try {
      const productId = Number(req.params.id);

      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({
          error: "ID de producto inválido",
        });
      }

      const result = await run(
        `
          UPDATE products
          SET active = 0,
              updated_at = datetime('now', 'localtime')
          WHERE id = ?
        `,
        [productId]
      );

      if (result.changes === 0) {
        return res.status(404).json({
          error: "Producto no encontrado",
        });
      }

      await recordAuditLog(
        req.user.id,
        "DEACTIVATE_PRODUCT",
        "product",
        productId,
        `Producto desactivado: ${productId}`
      );

      res.json({
        message: "Producto desactivado correctamente",
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;