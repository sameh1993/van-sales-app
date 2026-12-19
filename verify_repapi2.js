try {
  const router = require('./routes/api/repTransfers');
  console.log('RepTransfers routes loaded successfully');
  console.log('Router created with', Object.keys(router.stack ? router.stack.length : '?'), 'routes');
} catch (e) {
  console.error('Error loading routes:', e.message);
}