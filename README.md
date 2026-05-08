# Caja Registradora - Proyecto Integrador
Sistema web full stack de caja registradora con control de inventario, emisión de recibos y reportes.

## Tecnologías usadas
- Backend: Node.js + Express
- Base de datos: SQLite
- Frontend: HTML, CSS y JavaScript (vanilla)

## Funcionalidades implementadas
- Inicio de sesión por roles (`admin` y `cajero`)
- Alta, edición y desactivación de productos (admin)
- Módulo de venta con carrito
- Generación automática de recibos
- Actualización automática de inventario al vender
- Historial de ventas con filtros por fecha y recibo
- Anulación de venta con reposición de stock (admin)
- Apertura y cierre de caja
- Reportes de ventas (totales, métodos de pago y productos más vendidos)
- Alertas de productos con stock bajo

## Estructura del proyecto
- `backend/src/server.js`: servidor y endpoints
- `backend/src/db.js`: inicialización y acceso a SQLite
- `frontend/index.html`: interfaz principal
- `frontend/app.js`: lógica del frontend
- `frontend/styles.css`: estilos

## Cómo ejecutar el proyecto
1. Instala dependencias del backend:
   - `cd backend`
   - `npm install`
2. Inicia el servidor:
   - `npm start`
3. Abre en el navegador:
   - `http://localhost:4000`

También puedes ejecutar desde la raíz con:
- `npm start`

## Usuarios iniciales
- Administrador:
  - Usuario: `admin`
  - Contraseña: `admin123`
- Cajero:
  - Usuario: `cajero`
  - Contraseña: `caja123`

## Base de datos
La base se crea automáticamente al iniciar el backend:
- `backend/data/cash_register.sqlite`

## Endpoints principales
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/products`
- `POST /api/products` (admin)
- `PUT /api/products/:id` (admin)
- `DELETE /api/products/:id` (admin)
- `POST /api/sales`
- `GET /api/sales`
- `GET /api/sales/:id`
- `POST /api/sales/:id/cancel` (admin)
- `GET /api/reports/summary`
- `POST /api/cash/open`
- `POST /api/cash/close`

## Nota para tu entrega
Si quieres mejorar la presentación del trabajo, puedes agregar:
- Diagrama ER de la base de datos
- Capturas de cada módulo (ventas, inventario, reportes)
- Pruebas de casos: venta normal, venta sin stock y anulación
