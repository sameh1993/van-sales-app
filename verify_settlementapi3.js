try {
  const router = require('./routes/api/settlements');
  console.log('Settlements routes loaded successfully');
} catch (e) {
  console.error('Error loading routes:', e.message);
}