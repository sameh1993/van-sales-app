try {
  const router = require('./routes/api/dayCloses');
  console.log('DayCloses routes loaded successfully');
} catch (e) {
  console.error('Error loading routes:', e.message);
}