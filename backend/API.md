Base URL: `http://localhost:3000`

## GET /api/products
Listar productos.
- **Respuesta**: `200 OK` JSON array de productos.
- **Ejemplo**:
\`\`\`bash
curl http://localhost:3000/api/products
\`\`\`

## GET /api/products/:id
Obtener producto por id.
- **Respuesta**: `200 OK` producto o `404`.

## POST /api/products
Crear producto.
- **Body (JSON)**: \`{ "sku":"P007","name":"Producto","price":1000,"stock":10,"category":"Categoria" }\`

## POST /api/sales
Registrar una venta.
- **Body (JSON)**:
\`\`\`json
{
  "seller": "Juan",
  "payment_method": "efectivo",
  "items": [
    { "product_id": 1, "quantity": 2 },
    { "product_id": 3, "quantity": 1 }
  ]
}
\`\`\`
- **Respuestas**:
  - \`201 Created\` con \`{ "sale_id": <id>, "invoice": "/invoices/invoice_<id>.pdf" }\` (invoice puede ser \`null\` si PDF no fue generado)
  - \`400\` si datos inválidos o stock insuficiente
  - \`500\` si error del servidor

- **Ejemplo**:
\`\`\`bash
curl -X POST http://localhost:3000/api/sales \
 -H "Content-Type: application/json" \
 -d '{"seller":"Juan","payment_method":"efectivo","items":[{"product_id":1,"quantity":1}]}'
\`\`\`

## Archivos
- \`historial_ventas.xlsx\`: hoja \`Ventas\` con columnas:
  \`venta_id, fecha_hora, vendedor, sku, nombre, cantidad, precio_unit, subtotal, iva, total, metodo_pago\`
