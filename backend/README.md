## Resumen
Aplicación minimal de caja registradora que permite registrar ventas, mantener inventario y generar un historial en Excel y facturas en PDF. Proyecto pensado para entregar una funcionalidad puntual (venta) que toca backend, base de datos, exportación a Excel y generación de PDF.

## Requisitos
- Node.js >= 18
- npm
- (Opcional) Chromium para `puppeteer` si quieres generación de PDFs en Windows.

## Estructura principal
\`\`\`
backend/
  ├─ src/
  │   ├─ routes/
  │   │   ├─ products.js
  │   │   └─ sales.js
  │   ├─ db.js
  │   ├─ seeds.js
  │   └─ run_migrations.js
  ├─ invoices/                # PDFs generados
  ├─ db.sqlite
  ├─ historial_ventas.xlsx
  └─ package.json
frontend/                     # (opcional) cliente React + Vite
\`\`\`

## Instalación (backend)
\`\`\`bash
# en /backend
npm install
# aplicar migraciones y poblar (solo la primera vez)
node src/run_migrations.js
npm run seed
\`\`\`

## Ejecutar (backend)
\`\`\`bash
# arrancar servidor (desarrollo)
node src/index.js
# o con nodemon (si lo tienes)
npm run dev
# API estará en http://localhost:3000
\`\`\`

## Endpoints principales
Ver \`API.md\` para detalles y ejemplos \`curl\`.

## Archivos generados
- \`historial_ventas.xlsx\` — Excel con el historial de ventas (una fila por item vendido).
- \`invoices/\` — PDFs de facturas (si puppeteer puede generar el PDF).

## Decisiones técnicas (resumen para el profesor)
- **Node + Express**: API sencilla y rápida de implementar.
- **SQLite**: base de datos en archivo, fácil de entregar.
- **ExcelJS**: crear/actualizar Excel requerido por la materia.
- **Puppeteer** (opcional): genera factura PDF desde plantilla HTML.
- **React + Vite** (frontend opcional): UI ligera para probar la caja.

## Entrega
Incluye: carpeta \`backend\` con \`db.sqlite\`, \`historial_ventas.xlsx\`, carpeta \`invoices/\` con ejemplos, \`README.md\`, \`API.md\` y \`PLAN_DE_PRUEBAS.md\`.
