try {
  const router = require('./routes/api/repTransfers');
  console.log('RepTransfers routes loaded successfully');
  console.log('Router created');
} catch (e) {
  console.error('Error loading routes:', e.message);
}