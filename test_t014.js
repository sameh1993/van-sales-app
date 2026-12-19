const express = require('./node_modules/express');
const authService = require('./services/authService');
const transferOrders = require('./routes/api/transferOrders');

const app = express();
app.use(express.json());
app.use('/api', transferOrders);

app.use((err, req, res) => {
  console.error(err);
  res.status(500).json({ success: false, error: err.message });
});

app.listen(3002, () => {
  console.log('Server running on port 3002');
  console.log('Test GET /api/transfer-orders/in-transit endpoint');
  process.exit(0);
");