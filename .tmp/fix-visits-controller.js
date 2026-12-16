const fs = require('fs');
const p = 'D:/task/van-sales-app/controllers/visitsApiController.js';
let s = fs.readFileSync(p, 'utf8');

// Fix missing closing brace for createReturn and trailing extra `};`
const bad = "  } catch (err) { error(res, err); }\r\n\r\n\r\n// 1.12.3/2.2: تعديل سطر فاتورة داخل زيارة مفتوحة (فواتير المسودة فقط)";
const good = "  } catch (err) { error(res, err); }\r\n};\r\n\r\n// 1.12.3/2.2: تعديل سطر فاتورة داخل زيارة مفتوحة (فواتير المسودة فقط)";
if (s.includes(bad)) {
  s = s.replace(bad, good);
} else {
  // try LF
  const bad2 = "  } catch (err) { error(res, err); }\n\n\n// 1.12.3/2.2: تعديل سطر فاتورة داخل زيارة مفتوحة (فواتير المسودة فقط)";
  const good2 = "  } catch (err) { error(res, err); }\n};\n\n// 1.12.3/2.2: تعديل سطر فاتورة داخل زيارة مفتوحة (فواتير المسودة فقط)";
  if (!s.includes(bad2)) { console.log('NOT FOUND'); process.exit(2); }
  s = s.replace(bad2, good2);
}

// remove trailing extra };
s = s.replace(/\n\};\s*$/, '\n');

fs.writeFileSync(p, s);
console.log('fixed');
