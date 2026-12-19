try {
  const router = require('./routes/api/notifications');
  console.log('Notifications routes loaded successfully');
} catch (e) {
  console.error('Error loading routes:', e.message);
}