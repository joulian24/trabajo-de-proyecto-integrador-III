1. Ejecutar migraciones: \`node src/run_migrations.js\`
2. Ejecutar seed: \`npm run seed\`
3. Levantar servidor: \`node src/index.js\`

## Pruebas manuales
1. **Listar productos**
   \`\`\`bash
   curl http://localhost:3000/api/products
   \`\`\`
   - Esperado: JSON con productos (seed).

2. **Registrar venta válida**
   \`\`\`bash
   curl -X POST http://localhost:3000/api/sales -H "Content-Type: application/json" -d '{"seller":"Test","payment_method":"efectivo","items":[{"product_id":1,"quantity":1}]}'
   \`\`\`
   - Esperado: \`201\` con \`{ sale_id, invoice }\` (invoice puede ser null).
   - Comprobar: \`historial_ventas.xlsx\` contiene nueva línea; \`sale_items\` y \`sales\` en DB contienen registro.

3. **Registrar venta con stock insuficiente**
   - Usar \`product_id\` y \`quantity\` superiores al stock.
   - Esperado: \`400\` con mensaje de stock insuficiente.

4. **Generación de PDF**
   - Si \`puppeteer\` está disponible, \`invoice\` en respuesta tendrá ruta \`/invoices/invoice_<id>.pdf\` y el archivo existirá en \`backend/invoices/\`.

## Entrega (comprobación final)
- \`node src/index.js\` corre sin errores.
- Endpoints funcionan según API.md.
- \`historial_ventas.xlsx\` y \`invoices/\` contienen salidas de prueba.
