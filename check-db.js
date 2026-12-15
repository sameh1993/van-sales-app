const { execSync } = require('child_process');
try {
  const output = execSync('cd D:\\task\\van-sales-app && mysql -u root -p van_sales_system -e "SHOW TABLES LIKE \\'%route%\\'"', { shell: 'cmd.exe' });
  console.log(output.toString());
} catch (e) {
  console.error('Error:', e.message);
}