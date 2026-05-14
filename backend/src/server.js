const path = require("path");
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { initDb, run, get, all, withTransaction } = require("./db");

const app = express();
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || "caja_registradora_secret_2026";
const TAX_RATE = Number(process.env.TAX_RATE || 0.16);

app.use(cors());
app.use(express.json());

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function buildToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: "12h" }
  );
}

function authRequired(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "No autorizado" });
    return;
  }

  const token = authHeader.slice(7);
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (_error) {
    res.status(401).json({ error: "Token inválido o expirado" });
  }
}

function adminRequired(req, res, next) {
  if (req.user.role !== "admin") {
    res.status(403).json({ error: "Acceso solo para administradores" });
    return;
  }
  next();
}

function formatDateForReceipt() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

async function generateReceiptNumber() {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");

  return `REC-${year}${month}${day}-${hours}${minutes}${seconds}`;
}

async function recordAuditLog(userId, action, entity, entityId = null, details = null) {
  await run(
    `
      INSERT INTO audit_logs (user_id, action, entity, entity_id, details)
      VALUES (?, ?, ?, ?, ?)
    `,
    [userId, action, entity, entityId, details ? String(details) : null]
  );
}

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

function mapCashSession(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    openedBy: row.opened_by,
    closedBy: row.closed_by,
    openingAmount: Number(row.opening_amount),
    expectedAmount:
      row.expected_amount === null ? null : Number(row.expected_amount),
    closingAmount: row.closing_amount === null ? null : Number(row.closing_amount),
    difference: row.difference === null ? null : Number(row.difference),
    status: row.status,
    openedAt: row.opened_at,
    closedAt: row.closed_at,
  };
}

async function getSaleDetailById(saleId) {
  const sale = await get(
    `
      SELECT
        s.id,
        s.receipt_number AS receiptNumber,
        s.user_id AS userId,
        u.username AS cashier,
        s.subtotal,
        s.tax,
        s.total,
        s.payment_method AS paymentMethod,
        s.status,
        s.notes,
        s.created_at AS createdAt,
        s.cancelled_at AS cancelledAt,
        c.username AS cancelledBy
      FROM sales s
      LEFT JOIN users u ON u.id = s.user_id
      LEFT JOIN users c ON c.id = s.cancelled_by
      WHERE s.id = ?
    `,
    [saleId]
  );

  if (!sale) {
    return null;
  }

  const items = await all(
    `
      SELECT
        id,
        product_id AS productId,
        product_name AS productName,
        quantity,
        unit_price AS unitPrice,
        line_total AS lineTotal
      FROM sale_items
      WHERE sale_id = ?
      ORDER BY id
    `,
    [saleId]
  );

  return {
    ...sale,
    subtotal: Number(sale.subtotal),
    tax: Number(sale.tax),
    total: Number(sale.total),
    items: items.map((item) => ({
      ...item,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
      lineTotal: Number(item.lineTotal),
    })),
  };
}

function buildCompletedSalesWhere(query, alias = "s") {
  const conditions = [`${alias}.status = 'COMPLETED'`];
  const params = [];

  if (query.from) {
    conditions.push(`date(${alias}.created_at) >= date(?)`);
    params.push(query.from);
  }
  if (query.to) {
    conditions.push(`date(${alias}.created_at) <= date(?)`);
    params.push(query.to);
  }

  return {
    whereSql: conditions.join(" AND "),
    params,
  };
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "cash-register-api",
    timestamp: new Date().toISOString(),
  });
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const username = String(req.body.username || "").trim();
    const password = String(req.body.password || "");

    if (!username || !password) {
      throw createError("Usuario y contraseña son obligatorios", 400);
    }

    const user = await get(
      "SELECT id, username, password_hash, role, active FROM users WHERE username = ?",
      [username]
    );

    if (!user || !user.active) {
      throw createError("Credenciales inválidas", 401);
    }

    const passwordValid = bcrypt.compareSync(password, user.password_hash);
    if (!passwordValid) {
      throw createError("Credenciales inválidas", 401);
    }

    const token = buildToken(user);
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
      },
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", authRequired, async (req, res, next) => {
  try {
    const user = await get(
      "SELECT id, username, role, active FROM users WHERE id = ?",
      [req.user.id]
    );
    if (!user || !user.active) {
      throw createError("Usuario no encontrado", 404);
    }
    res.json({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
      },
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/products", authRequired, async (req, res, next) => {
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

    const whereSql = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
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

app.post("/api/products", authRequired, adminRequired, async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const sku = String(req.body.sku || "").trim().toUpperCase();
    const category = String(req.body.category || "General").trim();
    const price = toNumber(req.body.price, NaN);
    const stock = toNumber(req.body.stock, NaN);
    const minStock = toNumber(req.body.minStock, 5);

    if (!name || !sku) {
      throw createError("Nombre y SKU son obligatorios");
    }
    if (!Number.isFinite(price) || price < 0) {
      throw createError("Precio inválido");
    }
    if (!Number.isInteger(stock) || stock < 0) {
      throw createError("Stock inválido");
    }
    if (!Number.isInteger(minStock) || minStock < 0) {
      throw createError("Stock mínimo inválido");
    }

    const inserted = await run(
      `
        INSERT INTO products (name, sku, category, price, stock, min_stock)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      [name, sku, category || "General", price, stock, minStock]
    );

    await recordAuditLog(
      req.user.id,
      "CREATE_PRODUCT",
      "product",
      inserted.id,
      JSON.stringify({ name, sku, category, price, stock, minStock })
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
      res.status(400).json({ error: "El SKU ya existe" });
      return;
    }
    next(error);
  }
});

app.put("/api/products/:id", authRequired, adminRequired, async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw createError("ID de producto inválido");
    }

    const existing = await get("SELECT id FROM products WHERE id = ?", [productId]);
    if (!existing) {
      throw createError("Producto no encontrado", 404);
    }

    const name = String(req.body.name || "").trim();
    const sku = String(req.body.sku || "").trim().toUpperCase();
    const category = String(req.body.category || "General").trim();
    const price = toNumber(req.body.price, NaN);
    const stock = toNumber(req.body.stock, NaN);
    const minStock = toNumber(req.body.minStock, 5);

    if (!name || !sku) {
      throw createError("Nombre y SKU son obligatorios");
    }
    if (!Number.isFinite(price) || price < 0) {
      throw createError("Precio inválido");
    }
    if (!Number.isInteger(stock) || stock < 0) {
      throw createError("Stock inválido");
    }
    if (!Number.isInteger(minStock) || minStock < 0) {
      throw createError("Stock mínimo inválido");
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
      [name, sku, category || "General", price, stock, minStock, productId]
    );

    await recordAuditLog(
      req.user.id,
      "UPDATE_PRODUCT",
      "product",
      productId,
      JSON.stringify({ name, sku, category, price, stock, minStock })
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
      res.status(400).json({ error: "El SKU ya existe" });
      return;
    }
    next(error);
  }
});

app.patch(
  "/api/products/:id/stock",
  authRequired,
  adminRequired,
  async (req, res, next) => {
    try {
      const productId = Number(req.params.id);
      const stock = toNumber(req.body.stock, NaN);

      if (!Number.isInteger(productId) || productId <= 0) {
        throw createError("ID de producto inválido");
      }
      if (!Number.isInteger(stock) || stock < 0) {
        throw createError("Stock inválido");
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
        throw createError("Producto no encontrado o inactivo", 404);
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

app.delete(
  "/api/products/:id",
  authRequired,
  adminRequired,
  async (req, res, next) => {
    try {
      const productId = Number(req.params.id);
      if (!Number.isInteger(productId) || productId <= 0) {
        throw createError("ID de producto inválido");
      }

      const result = await run(
        `
          UPDATE products
          SET active = 0, updated_at = datetime('now', 'localtime')
          WHERE id = ?
        `,
        [productId]
      );

      if (result.changes === 0) {
        throw createError("Producto no encontrado", 404);
      }

      await recordAuditLog(
        req.user.id,
        "DEACTIVATE_PRODUCT",
        "product",
        productId,
        `Producto desactivado: ${productId}`
      );

      res.json({ message: "Producto desactivado correctamente" });
    } catch (error) {
      next(error);
    }
  }
);

app.post("/api/sales", authRequired, async (req, res, next) => {
  try {

      await autoCloseCashSession();

        const openSession = await get(
      "SELECT id FROM cash_sessions WHERE status = 'OPEN' LIMIT 1"
    );

    if (!openSession) {
      throw createError(
        "Debes abrir caja antes de realizar ventas",
        400
      );
    }

    const inputItems = Array.isArray(req.body.items) ? req.body.items : [];
    const paymentMethod = String(req.body.paymentMethod || "EFECTIVO")
      .trim()
      .toUpperCase();
    const notes = String(req.body.notes || "").trim();

    if (inputItems.length === 0) {
      throw createError("Debes enviar al menos un producto en la venta");
    }

    const mergedItems = new Map();
    for (const rawItem of inputItems) {
      const productId = Number(rawItem.productId);
      const quantity = Number(rawItem.quantity);
      if (
        !Number.isInteger(productId) ||
        productId <= 0 ||
        !Number.isInteger(quantity) ||
        quantity <= 0
      ) {
        throw createError("Datos inválidos en los productos de la venta");
      }
      mergedItems.set(productId, (mergedItems.get(productId) || 0) + quantity);
    }

    const saleItems = Array.from(mergedItems.entries()).map(
      ([productId, quantity]) => ({
        productId,
        quantity,
      })
    );

    const createdSale = await withTransaction(async () => {
      let subtotal = 0;
      const detailItems = [];

      for (const item of saleItems) {
        const product = await get(
          "SELECT id, name, price, stock, active FROM products WHERE id = ?",
          [item.productId]
        );

        if (!product || !product.active) {
          throw createError(`Producto no disponible: ${item.productId}`, 404);
        }

        if (Number(product.stock) < item.quantity) {
          throw createError(
            `Stock insuficiente para "${product.name}". Disponible: ${product.stock}`,
            400
          );
        }

        const unitPrice = Number(product.price);
        const lineTotal = Number((unitPrice * item.quantity).toFixed(2));
        subtotal += lineTotal;

        detailItems.push({
          productId: product.id,
          productName: product.name,
          quantity: item.quantity,
          unitPrice,
          lineTotal,
        });
      }

      subtotal = Number(subtotal.toFixed(2));
      const tax = Number((subtotal * TAX_RATE).toFixed(2));
      const total = Number((subtotal + tax).toFixed(2));
      const receiptNumber = await generateReceiptNumber();

      const saleResult = await run(
        `
          INSERT INTO sales (
            receipt_number,
            user_id,
            subtotal,
            tax,
            total,
            payment_method,
            notes
          )
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        [receiptNumber, req.user.id, subtotal, tax, total, paymentMethod, notes]
      );

      for (const item of detailItems) {
        await run(
          `
            INSERT INTO sale_items (
              sale_id,
              product_id,
              product_name,
              quantity,
              unit_price,
              line_total
            )
            VALUES (?, ?, ?, ?, ?, ?)
          `,
          [
            saleResult.id,
            item.productId,
            item.productName,
            item.quantity,
            item.unitPrice,
            item.lineTotal,
          ]
        );

        await run(
          `
            UPDATE products
            SET stock = stock - ?, updated_at = datetime('now', 'localtime')
            WHERE id = ?
          `,
          [item.quantity, item.productId]
        );
      }

      await recordAuditLog(
        req.user.id,
        "CREATE_SALE",
        "sale",
        saleResult.id,
        JSON.stringify({ receiptNumber, paymentMethod, subtotal, tax, total })
      );

      return getSaleDetailById(saleResult.id);
    });

    console.log("VENTA CREADA:", createdSale);
    res.status(201).json(createdSale);
  } catch (error) {
    next(error);
  }
});

app.get("/api/sales", authRequired, async (req, res, next) => {
  try {
    const conditions = [];
    const params = [];

    if (req.query.from) {
      conditions.push("date(s.created_at) >= date(?)");
      params.push(req.query.from);
    }
    if (req.query.to) {
      conditions.push("date(s.created_at) <= date(?)");
      params.push(req.query.to);
    }
    if (req.query.receipt) {
      conditions.push("s.receipt_number LIKE ?");
      params.push(`%${String(req.query.receipt).trim()}%`);
    }
    if (req.query.status) {
      conditions.push("s.status = ?");
      params.push(String(req.query.status).toUpperCase());
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const sales = await all(
      `
        SELECT
          s.id,
          s.receipt_number AS receiptNumber,
          s.subtotal,
          s.tax,
          s.total,
          s.payment_method AS paymentMethod,
          s.status,
          s.created_at AS createdAt,
          u.username AS cashier
        FROM sales s
        JOIN users u ON u.id = s.user_id
        ${whereSql}
        ORDER BY s.created_at DESC
        LIMIT 300
      `,
      params
    );

    res.json(
      sales.map((sale) => ({
        ...sale,
        subtotal: Number(sale.subtotal),
        tax: Number(sale.tax),
        total: Number(sale.total),
      }))
    );
  } catch (error) {
    next(error);
  }
});

app.get("/api/sales/:id", authRequired, async (req, res, next) => {
  try {
    const saleId = Number(req.params.id);
    if (!Number.isInteger(saleId) || saleId <= 0) {
      throw createError("ID de venta inválido");
    }

    const sale = await getSaleDetailById(saleId);
    if (!sale) {
      throw createError("Venta no encontrada", 404);
    }

    res.json(sale);
  } catch (error) {
    next(error);
  }
});

app.post(
  "/api/sales/:id/cancel",
  authRequired,
  adminRequired,
  async (req, res, next) => {
    try {
      const saleId = Number(req.params.id);
      const reason = String(req.body.reason || "").trim() || "Sin motivo especificado";

      if (!Number.isInteger(saleId) || saleId <= 0) {
        throw createError("ID de venta inválido");
      }

      const updatedSale = await withTransaction(async () => {
        const sale = await get("SELECT id, status FROM sales WHERE id = ?", [saleId]);
        if (!sale) {
          throw createError("Venta no encontrada", 404);
        }
        if (sale.status !== "COMPLETED") {
          throw createError("Solo se pueden anular ventas completadas");
        }

        const saleItems = await all(
          "SELECT product_id AS productId, quantity FROM sale_items WHERE sale_id = ?",
          [saleId]
        );

        for (const item of saleItems) {
          await run(
            `
              UPDATE products
              SET stock = stock + ?, updated_at = datetime('now', 'localtime')
              WHERE id = ?
            `,
            [Number(item.quantity), Number(item.productId)]
          );
        }

        await run(
          `
            UPDATE sales
            SET
              status = 'CANCELLED',
              cancelled_at = datetime('now', 'localtime'),
              cancelled_by = ?
            WHERE id = ?
          `,
          [req.user.id, saleId]
        );

        await run(
          "INSERT INTO sale_cancellations (sale_id, user_id, reason) VALUES (?, ?, ?)",
          [saleId, req.user.id, reason]
        );

        await recordAuditLog(
          req.user.id,
          "CANCEL_SALE",
          "sale",
          saleId,
          JSON.stringify({ reason })
        );

        return getSaleDetailById(saleId);
      });

      res.json({
        message: "Venta anulada correctamente",
        sale: updatedSale,
      });
    } catch (error) {
      next(error);
    }
  }
);

app.get("/api/receipts/:receiptNumber", authRequired, async (req, res, next) => {
  try {
    const receiptNumber = String(req.params.receiptNumber || "").trim();
    if (!receiptNumber) {
      throw createError("Número de recibo inválido");
    }

    const sale = await get("SELECT id FROM sales WHERE receipt_number = ?", [
      receiptNumber,
    ]);
    if (!sale) {
      throw createError("Recibo no encontrado", 404);
    }

    const receipt = await getSaleDetailById(sale.id);
    res.json(receipt);
  } catch (error) {
    next(error);
  }
});

async function autoCloseCashSession() {
  const openSession = await get(
    "SELECT * FROM cash_sessions WHERE status = 'OPEN' ORDER BY opened_at DESC LIMIT 1"
  );

  if (!openSession) {
    return;
  }

  const openedDate = new Date(openSession.opened_at);
  const now = new Date();

  const openedDay = openedDate.toDateString();
  const currentDay = now.toDateString();

  if (openedDay !== currentDay) {

    const sales = await all(
  `
  SELECT total
  FROM sales
  WHERE status = 'COMPLETED'
  `
);

    const totalSales = sales.reduce(
      (sum, sale) => sum + Number(sale.total),
      0
    );

    const expectedAmount =
      Number(openSession.opening_amount) + totalSales;

    await run(
      `
      UPDATE cash_sessions
      SET
        status = 'CLOSED',
        closed_at = CURRENT_TIMESTAMP,
        closing_amount = ?,
        expected_amount = ?,
        difference = 0
      WHERE id = ?
      `,
      [
        expectedAmount,
        expectedAmount,
        openSession.id,
      ]
    );

    console.log("Caja cerrada automáticamente");
  }
}

app.get("/api/cash/current", authRequired, async (_req, res, next) => {
  try {

    await autoCloseCashSession();

    const openSession = await get(
      "SELECT * FROM cash_sessions WHERE status = 'OPEN' ORDER BY opened_at DESC LIMIT 1"
    );

    const latestClosed = await get(
      "SELECT * FROM cash_sessions WHERE status = 'CLOSED' ORDER BY closed_at DESC LIMIT 1"
    );

    res.json({
      openSession: mapCashSession(openSession),
      latestClosed: mapCashSession(latestClosed),
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/cash/open", authRequired, async (req, res, next) => {
  try {
    const openingAmount = toNumber(req.body.openingAmount, NaN);
    if (!Number.isFinite(openingAmount) || openingAmount < 0) {
      throw createError("Monto inicial inválido");
    }

    const existingOpenSession = await get(
      "SELECT id FROM cash_sessions WHERE status = 'OPEN' LIMIT 1"
    );
    if (existingOpenSession) {
      throw createError("Ya existe una caja abierta");
    }

    const created = await run(
      `
        INSERT INTO cash_sessions (opened_by, opening_amount)
        VALUES (?, ?)
      `,
      [req.user.id, Number(openingAmount.toFixed(2))]
    );

    await recordAuditLog(
      req.user.id,
      "OPEN_CASH",
      "cash_session",
      created.id,
      JSON.stringify({ openingAmount: Number(openingAmount.toFixed(2)) })
    );

    const session = await get("SELECT * FROM cash_sessions WHERE id = ?", [created.id]);
    res.status(201).json(mapCashSession(session));
  } catch (error) {
    next(error);
  }
});

app.post("/api/cash/close", authRequired, async (req, res, next) => {
  try {
    const closingAmount = toNumber(req.body.closingAmount, NaN);
    if (!Number.isFinite(closingAmount) || closingAmount < 0) {
      throw createError("Monto de cierre inválido");
    }

    const openSession = await get(
      "SELECT * FROM cash_sessions WHERE status = 'OPEN' ORDER BY opened_at DESC LIMIT 1"
    );
    if (!openSession) {
      throw createError("No hay una caja abierta");
    }

    const salesTotal = await get(
      `
        SELECT COALESCE(SUM(total), 0) AS totalSales
        FROM sales
        WHERE status = 'COMPLETED' AND created_at >= ?
      `,
      [openSession.opened_at]
    );

    const openingAmount = Number(openSession.opening_amount);
    const totalSales = Number(salesTotal.totalSales || 0);
    const expectedAmount = Number((openingAmount + totalSales).toFixed(2));
    const finalClosingAmount = Number(closingAmount.toFixed(2));
    const difference = Number((finalClosingAmount - expectedAmount).toFixed(2));

    await run(
      `
        UPDATE cash_sessions
        SET
          status = 'CLOSED',
          expected_amount = ?,
          closing_amount = ?,
          difference = ?,
          closed_by = ?,
          closed_at = datetime('now', 'localtime')
        WHERE id = ?
      `,
      [expectedAmount, finalClosingAmount, difference, req.user.id, openSession.id]
    );

    await recordAuditLog(
      req.user.id,
      "CLOSE_CASH",
      "cash_session",
      openSession.id,
      JSON.stringify({ expectedAmount, closingAmount: finalClosingAmount, difference })
    );

    const closedSession = await get("SELECT * FROM cash_sessions WHERE id = ?", [
      openSession.id,
    ]);
    res.json({
      session: mapCashSession(closedSession),
      totalSales,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/reports/summary", authRequired, async (req, res, next) => {
  try {
    const { whereSql, params } = buildCompletedSalesWhere(req.query, "s");

    const summary = await get(
      `
        SELECT
          COUNT(*) AS totalTransactions,
          COALESCE(SUM(s.subtotal), 0) AS subtotal,
          COALESCE(SUM(s.tax), 0) AS totalTax,
          COALESCE(SUM(s.total), 0) AS totalRevenue
        FROM sales s
        WHERE ${whereSql}
      `,
      params
    );

    const paymentBreakdown = await all(
      `
        SELECT
          s.payment_method AS paymentMethod,
          COUNT(*) AS totalTransactions,
          COALESCE(SUM(s.total), 0) AS totalRevenue
        FROM sales s
        WHERE ${whereSql}
        GROUP BY s.payment_method
        ORDER BY totalRevenue DESC
      `,
      params
    );

    const topProducts = await all(
      `
        SELECT
          si.product_id AS productId,
          si.product_name AS productName,
          SUM(si.quantity) AS unitsSold,
          SUM(si.line_total) AS totalRevenue
        FROM sale_items si
        JOIN sales s ON s.id = si.sale_id
        WHERE ${whereSql}
        GROUP BY si.product_id, si.product_name
        ORDER BY unitsSold DESC, totalRevenue DESC
        LIMIT 5
      `,
      params
    );

    const lowStock = await all(
      `
        SELECT
          id,
          name,
          sku,
          category,
          stock,
          min_stock
        FROM products
        WHERE active = 1 AND stock <= min_stock
        ORDER BY stock ASC, name ASC
      `
    );

    res.json({
      summary: {
        totalTransactions: Number(summary.totalTransactions),
        subtotal: Number(summary.subtotal),
        totalTax: Number(summary.totalTax),
        totalRevenue: Number(summary.totalRevenue),
      },
      paymentBreakdown: paymentBreakdown.map((row) => ({
        paymentMethod: row.paymentMethod,
        totalTransactions: Number(row.totalTransactions),
        totalRevenue: Number(row.totalRevenue),
      })),
      topProducts: topProducts.map((row) => ({
        productId: Number(row.productId),
        productName: row.productName,
        unitsSold: Number(row.unitsSold),
        totalRevenue: Number(row.totalRevenue),
      })),
      lowStock: lowStock.map((row) => ({
        id: row.id,
        name: row.name,
        sku: row.sku,
        category: row.category,
        stock: Number(row.stock),
        minStock: Number(row.min_stock),
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/reports/daily", authRequired, async (req, res, next) => {
  try {
    const { whereSql, params } = buildCompletedSalesWhere(req.query, "s");
    const rows = await all(
      `
        SELECT
          date(s.created_at) AS date,
          COALESCE(SUM(s.total), 0) AS totalRevenue,
          COUNT(*) AS transactions
        FROM sales s
        WHERE ${whereSql}
        GROUP BY date(s.created_at)
        ORDER BY date(s.created_at) ASC
      `,
      params
    );

    res.json(
      rows.map((row) => ({
        date: row.date,
        totalRevenue: Number(row.totalRevenue),
        transactions: Number(row.transactions),
      }))
    );
  } catch (error) {
    next(error);
  }
});

app.get("/api/audit-logs", authRequired, adminRequired, async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const logs = await all(
      `
        SELECT
          al.id,
          al.user_id AS userId,
          u.username AS username,
          al.action,
          al.entity,
          al.entity_id AS entityId,
          al.details,
          al.created_at AS createdAt
        FROM audit_logs al
        JOIN users u ON u.id = al.user_id
        ORDER BY al.created_at DESC
        LIMIT ?
      `,
      [limit]
    );

    res.json(
      logs.map((row) => ({
        id: Number(row.id),
        userId: Number(row.userId),
        username: row.username,
        action: row.action,
        entity: row.entity,
        entityId: row.entityId === null ? null : Number(row.entityId),
        details: row.details,
        createdAt: row.createdAt,
      }))
    );
  } catch (error) {
    next(error);
  }
});

app.get("/api/reports/low-stock", authRequired, async (_req, res, next) => {
  try {
    const products = await all(
      `
        SELECT
          id,
          name,
          sku,
          category,
          stock,
          min_stock,
          price
        FROM products
        WHERE active = 1 AND stock <= min_stock
        ORDER BY stock ASC, name ASC
      `
    );

    res.json(
      products.map((row) => ({
        id: row.id,
        name: row.name,
        sku: row.sku,
        category: row.category,
        stock: Number(row.stock),
        minStock: Number(row.min_stock),
        price: Number(row.price),
      }))
    );
  } catch (error) {
    next(error);
  }
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Ruta API no encontrada" });
});

const frontendPath = path.join(__dirname, "..", "..", "frontend");
app.use(express.static(frontendPath));
app.get("/", (_req, res) => {
  res.sendFile(path.join(frontendPath, "index.html"));
});

app.use((error, _req, res, _next) => {
  const statusCode = error.statusCode || 500;
  const message = error.message || "Error interno del servidor";
  if (statusCode >= 500) {
    // eslint-disable-next-line no-console
    console.error(error);
  }
  res.status(statusCode).json({ error: message });
});

async function startServer() {
  await initDb();
  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Servidor iniciado en http://localhost:${PORT}`);
    // eslint-disable-next-line no-console
  });
}

startServer().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("No fue posible iniciar el servidor:", error);
  process.exit(1);
});
