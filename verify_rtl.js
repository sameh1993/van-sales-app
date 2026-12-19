// RTL Verification Script
const fs = require('fs');
const path = require('path');

const viewsDir = path.join(__dirname, 'views');
const ejsFiles = [];

// Recursively find .ejs files
function findEjsFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findEjsFiles(fullPath);
    } else if (entry.name.endsWith('.ejs')) {
      ejsFiles.push(fullPath);
    }
  }
}

findEjsFiles(viewsDir);

console.log(`Found ${ejsFiles.length} EJS files\n`);

let totalIssues = 0;

ejsFiles.forEach(filePath => {
  const content = fs.readFileSync(filePath, 'utf-8');
  const relativePath = path.relative(__dirname, filePath);
  
  // Check for dir="rtl"
  const hasRtlDir = content.includes('dir="rtl"') || content.includes("dir=\\'rtl\\'");
  
  // Check for text-Left (LTR) which should be avoided
  const hasTextLeft = content.includes('text-left') || content.includes("\\.text-left");
  
  // Check for float-start (LTR) which should be avoided
  const hasFloatStart = content.includes('float-start') || content.includes("\\.float-start");
  
  if (!hasRtlDir) {
    console.log(`⚠️ ${relativePath}: Missing dir="rtl"`);
    totalIssues++;
  }
  
  if (hasTextLeft) {
    console.log(`⚠️ ${relativePath}: Has text-left class (LTR)`);
    totalIssues++;
  }
  
  if (hasFloatStart) {
    console.log(`⚠️ ${relativePath}: Has float-start class (LTR)`);
    totalIssues++;
  }
});

console.log(`\n${totalIssues} RTL issues found across ${ejsFiles.length} files`);