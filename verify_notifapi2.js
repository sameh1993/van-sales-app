try {
  const router = require('./routes/api/notifications');
  console.log('Notifications routes loaded successfully');
  console.log('Routes: POST /, GET /, GET /unread/count');
} catch (e) {
  console.error('Error loading routes:', e.message);
}