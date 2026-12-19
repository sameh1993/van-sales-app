try {
  const router = require('./routes/api/repTransfers');
  console.log('RepTransfers routes loaded successfully');
} catch (e) {
  console.error('Error loading routes:', e.message);
}