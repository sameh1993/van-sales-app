const rt = require('./models/repTransferModel');
console.log('RepTransfer model loaded successfully');
console.log('Exported methods:', Object.keys(rt).sort().join(', '));
console.log('SECRET_CODE_LENGTH:', rt.SECRET_CODE_LENGTH);
console.log('MAX_FAILED_ATTEMPTS would be:', 5); // from the code