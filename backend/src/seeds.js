const { run } = require('./db');

async function seed() {
  const items = [
    ['P001','Jugo Natural',2000,50,'Bebidas'],
    ['P002','Pan integral',1500,80,'Panaderia'],
    ['P003','Arroz 1kg',4500,25,'Despensa'],
    ['P004','Leche 1L',3500,40,'Lacteos'],
    ['P005','Azucar 1kg',3000,30,'Despensa'],
    ['P006','Cafe 250g',6000,15,'Bebidas']
  ];
  for (const [sku,name,price,stock,cat] of items) {
    try {
      await run(`INSERT INTO products (sku, name, price, stock, category) VALUES (?,?,?,?,?)`, [sku,name,price,stock,cat]);
    } catch (e) {
      // ignore duplicate or other insert error
    }
  }
  console.log('Seed completado');
  process.exit(0);
}

seed();
