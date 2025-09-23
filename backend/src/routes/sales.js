const express = require('express');
const router = express.Router();
const { run, get, all } = require('../db');
const path = require('path');
const ExcelJS = require('exceljs');
const fs = require('fs');

let puppeteer;
try {
  puppeteer = require('puppeteer');
} catch (e) {
  puppeteer = null;
  console.warn('puppeteer no está instalado o no pudo cargarse. PDF no será generado.');
}

// Helper: append row(s) to historial_ventas.xlsx (archivo en backend/)
async function appendToExcel(rows) {
  const file = path.join(__dirname, '..', '..', 'historial_ventas.xlsx');
  const workbook = new ExcelJS.Workbook();
  if (fs.existsSync(file)) {
    await workbook.xlsx.readFile(file);
  } else {
    workbook.addWorksheet('Ventas');
    workbook.getWorksheet('Ventas').addRow(['venta_id','fecha_hora','vendedor','sku','nombre','cantidad','precio_unit','subtotal','iva','total','metodo_pago']);
  }
  const sheet = workbook.getWorksheet('Ventas') || workbook.worksheets[0];
  rows.forEach(r => sheet.addRow(r));
  await workbook.xlsx.writeFile(file);
}

// Helper: generar factura PDF (si puppeteer está disponible)
async function generateInvoicePDF(saleId, saleData, items) {
  if (!puppeteer) return null;
  const templatePath = path.join(__dirname, '..', 'templates', 'invoice.html');
  let template = '<html><body><h3>Factura {{SALE_ID}}</h3><div>{{DATE}}</div><table border="1">{{ITEMS}}</table><div>Total: {{TOTAL}}</div></body></html>';
  try { template = fs.readFileSync(templatePath, 'utf8'); } catch (e) { /* usar plantilla simple */ }

  let html = template.replace(/{{SALE_ID}}/g, saleId)
    .replace(/{{DATE}}/g, saleData.date)
    .replace(/{{TOTAL}}/g, saleData.total.toFixed(2));

  const rowsHtml = items.map(it => `<tr><td>${it.sku}</td><td>${it.name}</td><td>${it.quantity}</td><td>${it.unit_price.toFixed(2)}</td><td>${it.subtotal.toFixed(2)}</td></tr>`).join('');
  html = html.replace('{{ITEMS}}', rowsHtml);

  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle0' });
  const outPath = path.join(__dirname, '..', '..', 'invoices', `invoice_${saleId}.pdf`);
  await page.pdf({ path: outPath, format: 'A4' });
  await browser.close();
  return outPath;
}

router.post('/', async (req, res) => {
  const { seller = 'default', payment_method = 'efectivo', items } = req.body;
  if (!items || !Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'No items' });

  try {
    // validar stock y preparar detalles
    let total = 0;
    const itemDetails = [];
    for (const it of items) {
      const prod = await get(`SELECT * FROM products WHERE id = ?`, [it.product_id]);
      if (!prod) return res.status(400).json({ error: `Producto ${it.product_id} no existe` });
      if (prod.stock < it.quantity) return res.status(400).json({ error: `Stock insuficiente para ${prod.name}` });
      const subtotal = prod.price * it.quantity;
      total += subtotal;
      itemDetails.push({
        product_id: prod.id,
        sku: prod.sku,
        name: prod.name,
        quantity: it.quantity,
        unit_price: prod.price,
        subtotal
      });
    }

    const tax = parseFloat((total * 0.19).toFixed(2)); // IVA ejemplo 19%
    const grandTotal = parseFloat((total + tax).toFixed(2));

    // insertar venta
    const dateNow = new Date().toISOString();
    const saleRes = await run(
      `INSERT INTO sales (date, seller, total, tax, payment_method) VALUES (?, ?, ?, ?, ?)`,
      [dateNow, seller, grandTotal, tax, payment_method]
    );

    const saleId = saleRes.id;

    // insertar items y actualizar stock
    for (const it of itemDetails) {
      await run(
        `INSERT INTO sale_items (sale_id, product_id, sku, name, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [saleId, it.product_id, it.sku, it.name, it.quantity, it.unit_price, it.subtotal]
      );
      await run(`UPDATE products SET stock = stock - ? WHERE id = ?`, [it.quantity, it.product_id]);
    }

    // append a excel: cada fila por item
    const rowsToAppend = itemDetails.map(it => [
      saleId, dateNow, seller, it.sku, it.name, it.quantity, it.unit_price, it.subtotal, tax, grandTotal, payment_method
    ]);
    await appendToExcel(rowsToAppend);

    // generar factura PDF (si puppeteer está disponible)
    let invoicePath = null;
    try {
      invoicePath = await generateInvoicePDF(saleId, { date: dateNow, total: grandTotal }, itemDetails);
    } catch (e) {
      console.error('Error generando PDF:', e.message || e);
    }

    res.status(201).json({ sale_id: saleId, invoice: invoicePath ? `/invoices/${path.basename(invoicePath)}` : null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
