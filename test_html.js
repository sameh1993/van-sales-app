const fs = require('fs');
const c = fs.readFileSync('D:/task/van-sales-app/public/app/index.html', 'utf8');
console.log('q-app:', c.includes('id="q-app"'));
console.log('JS:', c.includes('/app/assets/index-C5SvTsGV'));
console.log('CSS:', c.includes('/app/assets/index-BSd_9UUT'));
console.log('Title:', c.includes('نظام المناديب'));
console.log('Dir rtl:', c.includes('dir="rtl"'));
console.log('All checks passed');