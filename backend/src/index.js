const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');

const productsRouter = require('./routes/products');
const salesRouter = require('./routes/sales');

const app = express();
app.use(cors());
app.use(bodyParser.json());

app.use('/api/products', productsRouter);
app.use('/api/sales', salesRouter);
app.use('/invoices', express.static('invoices'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Backend en http://localhost:${PORT}`);
});
