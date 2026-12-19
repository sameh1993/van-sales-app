const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const methodOverride = require('method-override');
const path = require('path');
const pool = require('./config/db');
const MySQLSessionStore = require('./config/mysqlSessionStore');
const csrf = require('./middleware/csrf');
const helmet = require('helmet');
const authService = require('./services/authService');

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(helmet());
app.use(methodOverride('method'));

app.use(session({
  secret: 'van-sales-secret',
  resave: false,
  saveUninitialized: false,
}));

app.use(flash());

// API routes
app.use('/api', require('./routes/api'));

// EJS routes
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));

// Simple test route
app.get('/', (req, res) => {
  res.send('Van Sales App API');
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ success: false, error: err.message });
});

app.listen(3000, () => {
  console.log('Server running on port 3000');
});