const { all } = require('./db');
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

(async ()=>{
  try {
    // obtener filas con join entre sales y sale_items
    const rows = await all(`SELECT s.id as sale_id, s.date as fecha_hora, s.seller, si.sku, si.name, si.quantity, si.unit_price, si.subtotal, s.tax, s.total as total_sale, s.payment_method
                            FROM sale_items si
                            JOIN sales s ON si.sale_id = s.id
                            ORDER BY s.id, si.id`);
    const file = path.join(__dirname, '..', 'historial_ventas.xlsx');
    const workbook = new ExcelJS.Workbook();
    if (fs.existsSync(file)) {
      await workbook.xlsx.readFile(file);
    } else {
      workbook.addWorksheet('Ventas');
      workbook.getWorksheet('Ventas').addRow(['venta_id','fecha_hora','vendedor','sku','nombre','cantidad','precio_unit','subtotal','iva','total','metodo_pago']);
    }
    const sheet = workbook.getWorksheet('Ventas') || workbook.worksheets[0];
    // Añadir filas encontradas
    rows.forEach(r => {
      sheet.addRow([r.sale_id, r.fecha_hora, r.seller, r.sku, r.name, r.quantity, r.unit_price, r.subtotal, r.tax, r.total_sale, r.payment_method]);
    });
    await workbook.xlsx.writeFile(file);
    console.log('historial_ventas.xlsx creado/actualizado en:', file);
  } catch (e) {
    console.error('Error creando historial_ventas.xlsx:', e && (e.stack || e.message || e));
    process.exit(1);
  }
})();
