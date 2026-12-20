const http = require('http');

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/change-my-password',
  method: 'GET'
};

const req = http.request(options, (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    console.log('Status:', res.statusCode);
    console.log('Body:', data.substring(0, 100));
  });
});

req.on('error', (e) => {
  console.log('Error:', e.message);
});

req.end();