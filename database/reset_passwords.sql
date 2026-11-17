-- ============================================================
-- إعادة تعيين كلمة مرور كل المستخدمين إلى: 123456
-- شغّله لو تسجيل الدخول رفض كلمة المرور 123456:
--   mysql -u root -p < database/reset_passwords.sql
-- ============================================================
USE van_sales_system;

UPDATE users
SET password_hash = '$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm';
