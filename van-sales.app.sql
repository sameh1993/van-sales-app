-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: van_sales_system
-- ------------------------------------------------------
-- Server version	5.5.5-10.11.16-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `accounting_periods`
--

DROP TABLE IF EXISTS `accounting_periods`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `accounting_periods` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `fiscal_year_id` int(10) unsigned NOT NULL,
  `name` varchar(50) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `status` enum('open','closed') NOT NULL DEFAULT 'open',
  `closed_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_period_year_start` (`fiscal_year_id`,`start_date`),
  CONSTRAINT `accounting_periods_ibfk_1` FOREIGN KEY (`fiscal_year_id`) REFERENCES `fiscal_years` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `accounting_periods`
--

LOCK TABLES `accounting_periods` WRITE;
/*!40000 ALTER TABLE `accounting_periods` DISABLE KEYS */;
INSERT INTO `accounting_periods` VALUES (1,1,'يناير 2026','2026-01-01','2026-01-31','open',NULL),(2,1,'فبراير 2026','2026-02-01','2026-02-28','open',NULL),(3,1,'مارس 2026','2026-03-01','2026-03-31','open',NULL),(4,1,'أبريل 2026','2026-04-01','2026-04-30','open',NULL),(5,1,'مايو 2026','2026-05-01','2026-05-31','open',NULL),(6,1,'يونيو 2026','2026-06-01','2026-06-30','open',NULL),(7,1,'يوليو 2026','2026-07-01','2026-07-31','open',NULL),(8,1,'أغسطس 2026','2026-08-01','2026-08-31','open',NULL),(9,1,'سبتمبر 2026','2026-09-01','2026-09-30','open',NULL),(10,1,'أكتوبر 2026','2026-10-01','2026-10-31','open',NULL),(11,1,'نوفمبر 2026','2026-11-01','2026-11-30','open',NULL),(12,1,'ديسمبر 2026','2026-12-01','2026-12-31','open',NULL);
/*!40000 ALTER TABLE `accounting_periods` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `accounts`
--

DROP TABLE IF EXISTS `accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `accounts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(10) NOT NULL,
  `name` varchar(150) NOT NULL,
  `name_en` varchar(150) DEFAULT NULL,
  `parent_id` int(10) unsigned DEFAULT NULL,
  `account_type` enum('asset','liability','equity','revenue','expense') NOT NULL,
  `normal_balance` enum('debit','credit') NOT NULL,
  `is_postable` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `parent_id` (`parent_id`),
  CONSTRAINT `accounts_ibfk_1` FOREIGN KEY (`parent_id`) REFERENCES `accounts` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=63 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `accounts`
--

LOCK TABLES `accounts` WRITE;
/*!40000 ALTER TABLE `accounts` DISABLE KEYS */;
INSERT INTO `accounts` VALUES (1,'1','الأصول','Assets',NULL,'asset','debit',0,1,'2026-12-09 23:48:58'),(2,'11','الأصول المتداولة','Current assets',1,'asset','debit',0,1,'2026-12-09 23:48:58'),(3,'12','الأصول غير المتداولة','Non-current assets',1,'asset','debit',0,1,'2026-12-09 23:48:58'),(4,'2','الالتزامات','Liabilities',NULL,'liability','credit',0,1,'2026-12-09 23:48:58'),(5,'21','الالتزامات المتداولة','Current liabilities',4,'liability','credit',0,1,'2026-12-09 23:48:58'),(6,'22','الالتزامات غير المتداولة','Non-current liabilities',4,'liability','credit',0,1,'2026-12-09 23:48:58'),(7,'3','حقوق الملكية','Equity',NULL,'equity','credit',0,1,'2026-12-09 23:48:58'),(8,'4','الإيرادات','Revenue',NULL,'revenue','credit',0,1,'2026-12-09 23:48:58'),(9,'5','المصروفات','Expenses',NULL,'expense','debit',0,1,'2026-12-09 23:48:58'),(10,'1101','النقدية - الخزنة الرئيسية','Cash on hand - main treasury',2,'asset','debit',1,1,'2026-12-09 23:48:58'),(11,'1102','النقدية بالبنك','Cash at bank',2,'asset','debit',1,1,'2026-12-09 23:48:58'),(12,'1103','العملاء (مدينون)','Accounts receivable - customers',2,'asset','debit',1,1,'2026-12-09 23:48:58'),(13,'1104','المخزون - المخزن الرئيسي','Inventory - main warehouse',2,'asset','debit',1,1,'2026-12-09 23:48:58'),(14,'1105','المخزون - مخازن المناديب','Inventory - rep warehouses',2,'asset','debit',1,1,'2026-12-09 23:48:58'),(15,'1106','ضريبة القيمة المضافة - مدخلات','VAT input (recoverable)',2,'asset','debit',1,1,'2026-12-09 23:48:58'),(16,'1107','مصروفات مدفوعة مقدمًا','Prepaid expenses',2,'asset','debit',1,1,'2026-12-09 23:48:58'),(17,'1108','دفعات مقدمة للموردين','Advances to suppliers',2,'asset','debit',1,1,'2026-12-09 23:48:58'),(18,'1109','النقدية - خزائن المناديب','Cash - rep treasuries',2,'asset','debit',1,1,'2026-12-09 23:48:58'),(19,'1201','سيارات ووسائل نقل','Vehicles',3,'asset','debit',1,1,'2026-12-09 23:48:58'),(20,'1202','أجهزة ومعدات','Equipment and furniture',3,'asset','debit',1,1,'2026-12-09 23:48:58'),(21,'1203','مجمع إهلاك السيارات','Accumulated depreciation - vehicles',3,'asset','credit',1,1,'2026-12-09 23:48:58'),(22,'1204','مجمع إهلاك المعدات','Accumulated depreciation - equipment',3,'asset','credit',1,1,'2026-12-09 23:48:58'),(23,'2101','الموردون (دائنون)','Accounts payable - suppliers',5,'liability','credit',1,1,'2026-12-09 23:48:58'),(24,'2102','ضريبة القيمة المضافة - مخرجات','VAT output (payable)',5,'liability','credit',1,1,'2026-12-09 23:48:58'),(25,'2103','مصروفات مستحقة','Accrued expenses',5,'liability','credit',1,1,'2026-12-09 23:48:58'),(26,'2104','دفعات مقدمة من العملاء','Customer advances',5,'liability','credit',1,1,'2026-12-09 23:48:58'),(27,'2105','مستحقات المناديب (عمولات/مصروفات)','Due to reps (commissions/expenses)',5,'liability','credit',1,1,'2026-12-09 23:48:58'),(28,'2106','رواتب مستحقة','Salaries payable',5,'liability','credit',1,1,'2026-12-09 23:48:58'),(29,'2201','قروض طويلة الأجل','Long-term loans',6,'liability','credit',1,1,'2026-12-09 23:48:58'),(30,'3101','رأس المال','Capital',7,'equity','credit',1,1,'2026-12-09 23:48:58'),(31,'3102','الأرباح المحتجزة','Retained earnings',7,'equity','credit',1,1,'2026-12-09 23:48:58'),(32,'3103','أرباح العام الحالي','Current year profit',7,'equity','credit',1,1,'2026-12-09 23:48:58'),(33,'3104','مسحوبات المالك','Owner drawings',7,'equity','debit',1,1,'2026-12-09 23:48:58'),(34,'4101','إيرادات المبيعات','Sales revenue',8,'revenue','credit',1,1,'2026-12-09 23:48:58'),(35,'4102','مردودات المبيعات','Sales returns',8,'revenue','debit',1,1,'2026-12-09 23:48:58'),(36,'4104','إيرادات أخرى','Other income',8,'revenue','credit',1,1,'2026-12-09 23:48:58'),(37,'4110','خصومات المبيعات','Sales discounts',8,'revenue','debit',1,1,'2026-12-09 23:48:58'),(38,'5101','تكلفة المبيعات','Cost of goods sold',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(39,'5102','المشتريات','Purchases (periodic only)',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(40,'5103','مردودات المشتريات','Purchase returns',9,'expense','credit',1,1,'2026-12-09 23:48:58'),(41,'5104','خصومات المشتريات','Purchase discounts',9,'expense','credit',1,1,'2026-12-09 23:48:58'),(42,'5105','الرواتب والأجور','Salaries and wages',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(43,'5106','الإيجارات','Rent',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(44,'5107','الكهرباء والمياه','Utilities',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(45,'5108','النقل والتوزيع','Transportation and distribution',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(46,'5109','الإهلاك','Depreciation expense',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(47,'5110','فروق ونقص المخزون','Inventory loss and damage',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(48,'5111','ديون معدومة','Bad debt expense',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(49,'5112','مصاريف بنكية','Bank charges',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(50,'5113','أتعاب مهنية','Professional fees',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(51,'5114','مصروفات أخرى','Other expenses',9,'expense','debit',1,1,'2026-12-09 23:48:58'),(52,'1110','بضاعة في الطريق (أذون صرف)','Goods in transit - issue vouchers',2,'asset','debit',1,1,'2026-12-15 13:06:01');
/*!40000 ALTER TABLE `accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `audit_log`
--

DROP TABLE IF EXISTS `audit_log`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_log` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `actor_user_id` int(10) unsigned DEFAULT NULL,
  `action` varchar(60) NOT NULL,
  `entity_type` varchar(60) NOT NULL,
  `entity_id` bigint(20) unsigned DEFAULT NULL,
  `before_data` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`before_data`)),
  `after_data` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`after_data`)),
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_audit_actor_date` (`actor_user_id`,`created_at`),
  KEY `idx_audit_entity` (`entity_type`,`entity_id`),
  CONSTRAINT `audit_log_ibfk_1` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=48 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_log`
--

LOCK TABLES `audit_log` WRITE;
/*!40000 ALTER TABLE `audit_log` DISABLE KEYS */;
INSERT INTO `audit_log` VALUES (1,1,'user.roles.assign','user',4,'[{\"id\":2,\"name\":\"مدير مبيعات\",\"scope\":\"all\"}]','[{\"id\":2,\"name\":\"مدير مبيعات\",\"scope\":\"all\"}]','2026-12-09 23:32:52'),(2,1,'user.roles.assign','user',4,'[{\"id\":2,\"name\":\"مدير مبيعات\",\"scope\":\"all\"}]','[{\"id\":2,\"name\":\"مدير مبيعات\",\"scope\":\"all\"}]','2026-12-09 23:33:23'),(3,1,'role.copy','role',12,'{\"sourceRoleId\":1}','{\"name\":\"admin\"}','2026-12-09 23:35:31'),(4,6,'invoice_draft_cancelled','invoice',21,NULL,'{\"invoiceId\":21,\"invoiceNo\":\"INV-2026-000021\",\"reason\":\"حذف الفاتورة من الزيارة\"}','2026-12-16 02:08:50'),(5,6,'invoice_draft_cancelled','invoice',20,NULL,'{\"invoiceId\":20,\"invoiceNo\":\"INV-2026-000020\",\"reason\":\"حذف الفاتورة من الزيارة\"}','2026-12-16 02:09:11'),(6,6,'invoice_draft_cancelled','invoice',19,NULL,'{\"invoiceId\":19,\"invoiceNo\":\"INV-2026-000019\",\"reason\":\"حذف الفاتورة من الزيارة\"}','2026-12-16 02:09:13'),(7,6,'invoice_draft_updated','invoice',22,NULL,'{\"invoiceId\":22,\"grandTotal\":\"750.5190\",\"paymentType\":\"cash\"}','2026-12-16 02:19:19'),(8,6,'invoice_draft_cancelled','invoice',23,NULL,'{\"invoiceId\":23,\"invoiceNo\":\"INV-2026-000023\",\"reason\":\"حذف الفاتورة من الزيارة\"}','2026-12-16 21:14:03'),(9,1,'user.roles.assign','user',4,'[{\"id\":2,\"name\":\"مدير مبيعات\",\"scope\":\"all\"}]','[{\"id\":2,\"name\":\"مدير مبيعات\",\"scope\":\"all\"}]','2026-12-17 00:23:27'),(10,1,'user.update','user',4,'{\"id\":4,\"name\":\"ا حسن عقل\",\"phone\":\"01000000004\",\"username\":\"hassan Akl\",\"is_active\":1}','{\"id\":\"4\",\"name\":\"ا حسن عقل\",\"phone\":\"0100\",\"username\":\"hassan.akl\",\"is_active\":1}','2026-12-17 00:23:27'),(11,1,'user.roles.assign','user',2,'[{\"id\":4,\"name\":\"مدير مخزن\",\"scope\":\"all\"}]','[{\"id\":4,\"name\":\"مدير مخزن\",\"scope\":\"all\"}]','2026-12-17 00:26:30'),(12,1,'user.update','user',2,'{\"id\":2,\"name\":\"كريم مدير المخزن\",\"phone\":\"01000000002\",\"username\":\"karim.wm\",\"is_active\":1}','{\"id\":\"2\",\"name\":\"عمرو مدير المخزن\",\"phone\":\"01000000002\",\"username\":\"amr.wm\",\"is_active\":1}','2026-12-17 00:26:30'),(13,1,'user.password_change','user',3,NULL,NULL,'2026-12-17 00:28:47'),(14,1,'role.update','role',4,'{\"id\":4,\"name\":\"مدير مخزن\",\"is_preset\":1,\"is_active\":1,\"permissions\":[{\"code\":\"report.view\",\"module\":\"reports\",\"description\":\"عرض التقارير\",\"approval_limit\":null},{\"code\":\"forecast.view\",\"module\":\"sales\",\"description\":\"عرض الفوركاست\",\"approval_limit\":null},{\"code\":\"lost_sales.view\",\"module\":\"sales\",\"description\":\"عرض تقرير فاقد البيع\",\"approval_limit\":null},{\"code\":\"car_balance.view\",\"module\":\"warehouse\",\"description\":\"عرض رصيد سيارة المندوب\",\"approval_limit\":null},{\"code\":\"issue_voucher.view\",\"module\":\"warehouse\",\"description\":\"عرض أذون الصرف\",\"approval_limit\":null},{\"code\":\"receipt_voucher.view\",\"module\":\"warehouse\",\"description\":\"عرض أذون الإضافة\",\"approval_limit\":null},{\"code\":\"rep_transfer.view\",\"module\":\"warehouse\",\"description\":\"عرض التحويلات بين المناديب\",\"approval_limit\":null},{\"code\":\"return_voucher.view\",\"module\":\"warehouse\",\"description\":\"عرض أذون المرتجع\",\"approval_limit\":null},{\"code\":\"transfer.view\",\"module\":\"warehouse\",\"description\":\"عرض التحويلات\",\"approval_limit\":null},{\"code\":\"warehouse_ledger.view\",\"module\":\"warehouse\",\"description\":\"عرض حركة المخزون\",\"approval_limit\":null},{\"code\":\"warehouse.view\",\"module\":\"warehouse\",\"description\":\"عرض المخازن والأرصدة\",\"approval_limit\":null}]}','{\"id\":4,\"name\":\"مدير مخزن\",\"is_preset\":1,\"is_active\":1,\"permissions\":[{\"code\":\"report.view\",\"module\":\"reports\",\"description\":\"عرض التقارير\",\"approval_limit\":null},{\"code\":\"forecast.view\",\"module\":\"sales\",\"description\":\"عرض الفوركاست\",\"approval_limit\":null},{\"code\":\"lost_sales.view\",\"module\":\"sales\",\"description\":\"عرض تقرير فاقد البيع\",\"approval_limit\":null},{\"code\":\"car_balance.view\",\"module\":\"warehouse\",\"description\":\"عرض رصيد سيارة المندوب\",\"approval_limit\":null},{\"code\":\"issue_voucher.view\",\"module\":\"warehouse\",\"description\":\"عرض أذون الصرف\",\"approval_limit\":null},{\"code\":\"receipt_voucher.create\",\"module\":\"warehouse\",\"description\":\"إنشاء أذون الإضافة\",\"approval_limit\":null},{\"code\":\"receipt_voucher.view\",\"module\":\"warehouse\",\"description\":\"عرض أذون الإضافة\",\"approval_limit\":null},{\"code\":\"rep_stocktake.review\",\"module\":\"warehouse\",\"description\":\"مراجعة جرد مخزن المندوب\",\"approval_limit\":null},{\"code\":\"rep_transfer.view\",\"module\":\"warehouse\",\"description\":\"عرض التحويلات بين المناديب\",\"approval_limit\":null},{\"code\":\"return_voucher.create\",\"module\":\"warehouse\",\"description\":\"إنشاء أذون المرتجع\",\"approval_limit\":null},{\"code\":\"return_voucher.view\",\"module\":\"warehouse\",\"description\":\"عرض أذون المرتجع\",\"approval_limit\":null},{\"code\":\"transfer.create\",\"module\":\"warehouse\",\"description\":\"إنشاء التحويلات\",\"approval_limit\":null},{\"code\":\"transfer.view\",\"module\":\"warehouse\",\"description\":\"عرض التحويلات\",\"approval_limit\":null},{\"code\":\"warehouse_ledger.view\",\"module\":\"warehouse\",\"description\":\"عرض حركة المخزون\",\"approval_limit\":null},{\"code\":\"warehouse.manage\",\"module\":\"warehouse\",\"description\":\"إدارة المخازن والأصناف\",\"approval_limit\":null},{\"code\":\"warehouse.view\",\"module\":\"warehouse\",\"description\":\"عرض المخازن والأرصدة\",\"approval_limit\":null}]}','2026-12-17 00:38:52'),(15,1,'role.update','role',6,'{\"id\":6,\"name\":\"محاسب الخزينة\",\"is_preset\":1,\"is_active\":1,\"permissions\":[{\"code\":\"cash_transfer.confirm\",\"module\":\"finance\",\"description\":\"تأكيد استلام التوريد النقدي\",\"approval_limit\":null},{\"code\":\"collection.review\",\"module\":\"finance\",\"description\":\"مراجعة توزيع التحصيل\",\"approval_limit\":null},{\"code\":\"expense.create\",\"module\":\"finance\",\"description\":\"تسجيل مصروف\",\"approval_limit\":null},{\"code\":\"supplier_payment.approve\",\"module\":\"finance\",\"description\":\"اعتماد سداد مورد\",\"approval_limit\":null},{\"code\":\"supplier_payment.execute\",\"module\":\"finance\",\"description\":\"تنفيذ سداد مورد\",\"approval_limit\":null},{\"code\":\"treasury.view\",\"module\":\"finance\",\"description\":\"عرض الخزائن وحركاتها\",\"approval_limit\":null},{\"code\":\"report.view\",\"module\":\"reports\",\"description\":\"عرض التقارير\",\"approval_limit\":null}]}','{\"id\":6,\"name\":\"محاسب الخزينة\",\"is_preset\":1,\"is_active\":1,\"permissions\":[{\"code\":\"cash_transfer.confirm\",\"module\":\"finance\",\"description\":\"تأكيد استلام التوريد النقدي\",\"approval_limit\":null},{\"code\":\"collection.review\",\"module\":\"finance\",\"description\":\"مراجعة توزيع التحصيل\",\"approval_limit\":null},{\"code\":\"customer_debt.view\",\"module\":\"finance\",\"description\":\"عرض مديونية العملاء\",\"approval_limit\":null},{\"code\":\"customer_statement.view\",\"module\":\"finance\",\"description\":\"عرض كشف حساب العميل\",\"approval_limit\":null},{\"code\":\"expense.create\",\"module\":\"finance\",\"description\":\"تسجيل مصروف\",\"approval_limit\":null},{\"code\":\"supplier_payment.approve\",\"module\":\"finance\",\"description\":\"اعتماد سداد مورد\",\"approval_limit\":null},{\"code\":\"supplier_payment.execute\",\"module\":\"finance\",\"description\":\"تنفيذ سداد مورد\",\"approval_limit\":null},{\"code\":\"supplier_statement.view\",\"module\":\"finance\",\"description\":\"عرض كشف حساب المورد\",\"approval_limit\":null},{\"code\":\"treasury.view\",\"module\":\"finance\",\"description\":\"عرض الخزائن وحركاتها\",\"approval_limit\":null},{\"code\":\"report.view\",\"module\":\"reports\",\"description\":\"عرض التقارير\",\"approval_limit\":null},{\"code\":\"warehouse.view\",\"module\":\"warehouse\",\"description\":\"عرض المخازن والأرصدة\",\"approval_limit\":null}]}','2026-12-17 00:49:04'),(16,1,'user.roles.assign','user',9,'[]','[{\"id\":3,\"name\":\"مشرف\",\"scope\":\"own\"}]','2026-12-17 13:07:03'),(17,1,'user.roles.assign','user',9,'[{\"id\":3,\"name\":\"مشرف\",\"scope\":\"own\"}]','[{\"id\":3,\"name\":\"مشرف\",\"scope\":\"own\"}]','2026-12-17 13:29:38'),(18,1,'user.update','user',9,'{\"id\":9,\"name\":\"karem ali\",\"phone\":\"0103265498755\",\"username\":\"karem.ali\",\"is_active\":1}','{\"id\":\"9\",\"name\":\"karem ali\",\"phone\":\"0103265498755\",\"username\":\"karem.ali\",\"is_active\":1}','2026-12-17 13:29:38'),(19,1,'user.roles.assign','user',7,'[{\"id\":10,\"name\":\"مندوب\",\"scope\":\"own\"}]','[{\"id\":10,\"name\":\"مندوب\",\"scope\":\"own\"}]','2026-12-17 13:29:57'),(20,1,'user.update','user',7,'{\"id\":7,\"name\":\"محمود علي - مندوب\",\"phone\":\"01000000007\",\"username\":\"mahmoud.rep\",\"is_active\":1}','{\"id\":\"7\",\"name\":\"محمود علي - مندوب\",\"phone\":\"01000000007\",\"username\":\"mahmoud.rep\",\"is_active\":1}','2026-12-17 13:29:57'),(21,1,'user.roles.assign','user',7,'[{\"id\":10,\"name\":\"مندوب\",\"scope\":\"own\"}]','[{\"id\":10,\"name\":\"مندوب\",\"scope\":\"own\"}]','2026-12-17 13:30:13'),(22,1,'user.update','user',7,'{\"id\":7,\"name\":\"محمود علي - مندوب\",\"phone\":\"01000000007\",\"username\":\"mahmoud.rep\",\"is_active\":1}','{\"id\":\"7\",\"name\":\"محمود علي - مندوب\",\"phone\":\"01000000007\",\"username\":\"mahmoud.rep\",\"is_active\":1}','2026-12-17 13:30:13'),(23,1,'user.roles.assign','user',6,'[{\"id\":10,\"name\":\"مندوب\",\"scope\":\"own\"}]','[{\"id\":10,\"name\":\"مندوب\",\"scope\":\"own\"}]','2026-12-17 13:30:23'),(24,1,'user.update','user',6,'{\"id\":6,\"name\":\"سيد أحمد - مندوب\",\"phone\":\"01000000006\",\"username\":\"sayed.rep\",\"is_active\":1}','{\"id\":\"6\",\"name\":\"سيد أحمد - مندوب\",\"phone\":\"01000000006\",\"username\":\"sayed.rep\",\"is_active\":1}','2026-12-17 13:30:23'),(25,1,'user.roles.assign','user',9,'[{\"id\":3,\"name\":\"مشرف\",\"scope\":\"own\"}]','[{\"id\":3,\"name\":\"مشرف\",\"scope\":\"team\"}]','2026-12-17 14:24:21'),(26,1,'user.update','user',9,'{\"id\":9,\"name\":\"karem ali\",\"phone\":\"0103265498755\",\"username\":\"karem.ali\",\"is_active\":1}','{\"id\":\"9\",\"name\":\"karem ali\",\"phone\":\"0103265498755\",\"username\":\"karem.ali\",\"is_active\":1}','2026-12-17 14:24:21'),(27,9,'user.password_change','user',9,'{\"password_changed\":true}','{\"password_changed\":true}','2026-12-20 14:33:31'),(28,6,'issue_voucher_accepted','issue_voucher',18,NULL,'{\"status\":\"settled\",\"accepted_by\":6}','2026-12-20 15:36:02'),(29,6,'invoice_draft_cancelled','invoice',27,NULL,'{\"invoiceId\":27,\"invoiceNo\":\"INV-2026-000026\",\"reason\":\"حذف الفاتورة من الزيارة\"}','2026-12-20 20:11:47'),(30,6,'invoice_return_updated','invoice_return',5,'{\"grandTotal\":\"2320.0000\",\"notes\":null}','{\"grandTotal\":\"64.0000\",\"notes\":null,\"visitId\":13}','2026-12-21 09:54:21'),(31,6,'invoice_return_updated','invoice_return',5,'{\"grandTotal\":\"64.0000\",\"notes\":null}','{\"grandTotal\":\"1560.0000\",\"notes\":null,\"visitId\":13}','2026-12-21 09:54:35'),(32,6,'invoice_draft_cancelled','invoice',30,NULL,'{\"invoiceId\":30,\"invoiceNo\":\"INV-2026-000029\",\"reason\":\"حذف الفاتورة من الزيارة\"}','2026-12-21 11:01:29'),(33,6,'invoice_draft_cancelled','invoice',29,NULL,'{\"invoiceId\":29,\"invoiceNo\":\"INV-2026-000028\",\"reason\":\"حذف الفاتورة من الزيارة\"}','2026-12-21 15:14:33'),(34,6,'invoice_draft_cancelled','invoice',31,NULL,'{\"invoiceId\":31,\"invoiceNo\":\"INV-2026-000030\",\"reason\":\"حذف الفاتورة من الزيارة\"}','2026-12-21 15:14:39'),(35,6,'invoice_draft_updated','invoice',32,'{\"grandTotal\":\"1624.0000\",\"paymentType\":\"cash\"}','{\"invoiceId\":32,\"grandTotal\":\"2360.0000\",\"paymentType\":\"cash\"}','2026-12-21 15:15:49'),(36,1,'user.roles.assign','user',5,'[{\"id\":6,\"name\":\"محاسب الخزينة\",\"scope\":\"all\"}]','[{\"id\":6,\"name\":\"محاسب الخزينة\",\"scope\":\"all\"}]','2026-12-21 16:45:34'),(37,1,'user.update','user',5,'{\"id\":5,\"name\":\"أحمد المحاسب\",\"phone\":\"01000000005\",\"username\":\"ahmed.acc\",\"is_active\":1}','{\"id\":\"5\",\"name\":\"محمد نبيل\",\"phone\":\"01000000005\",\"username\":\"mohamed.acc\",\"is_active\":1}','2026-12-21 16:45:34'),(38,6,'invoice_draft_updated','invoice',32,'{\"grandTotal\":\"2360.0000\",\"paymentType\":\"cash\"}','{\"invoiceId\":32,\"grandTotal\":\"5480.0000\",\"paymentType\":\"cash\"}','2026-12-21 22:32:25'),(39,7,'invoice_return_updated','invoice_return',6,'{\"grandTotal\":\"274.0480\",\"notes\":null}','{\"grandTotal\":\"122.8500\",\"notes\":null,\"visitId\":15}','2026-12-22 23:24:50'),(40,7,'invoice_draft_updated','invoice',34,'{\"grandTotal\":\"2286.9000\",\"paymentType\":\"cash\"}','{\"invoiceId\":34,\"grandTotal\":\"2589.3000\",\"paymentType\":\"cash\"}','2026-12-22 23:31:40'),(41,7,'invoice_draft_updated','invoice',34,'{\"grandTotal\":\"2589.3000\",\"paymentType\":\"cash\"}','{\"invoiceId\":34,\"grandTotal\":\"3345.3000\",\"paymentType\":\"cash\"}','2026-12-22 23:41:42'),(42,7,'invoice_draft_updated','invoice',34,'{\"grandTotal\":\"3345.3000\",\"paymentType\":\"cash\"}','{\"invoiceId\":34,\"grandTotal\":\"3345.3000\",\"paymentType\":\"cash\"}','2026-12-22 23:46:53'),(43,7,'invoice_draft_updated','invoice',34,'{\"grandTotal\":\"3345.3000\",\"paymentType\":\"cash\"}','{\"invoiceId\":34,\"grandTotal\":\"2589.3000\",\"paymentType\":\"cash\"}','2026-12-22 23:52:43'),(44,7,'invoice_draft_updated','invoice',34,'{\"grandTotal\":\"2589.3000\",\"paymentType\":\"cash\"}','{\"invoiceId\":34,\"grandTotal\":\"3345.3000\",\"paymentType\":\"cash\"}','2026-12-22 23:52:57'),(45,7,'invoice_return_updated','invoice_return',17,'{\"grandTotal\":\"396.9000\",\"notes\":null}','{\"grandTotal\":\"274.0500\",\"notes\":null,\"visitId\":26}','2026-12-23 22:34:51'),(46,7,'collection_updated','customer_receipt',4,'{\"amount\":\"1500.0000\",\"notes\":null}','{\"amount\":\"1663.3300\",\"notes\":null,\"visitId\":26}','2026-12-24 07:04:26'),(47,7,'day_closed','rep_day_close',2,NULL,'{\"date\":\"2026-12-24\",\"activities_summary\":{\"visits_count\":0,\"invoices_count\":0,\"invoices_cash\":\"0.0000\",\"invoices_credit\":\"0.0000\",\"returns_count\":0,\"returns\":\"0.0000\",\"collections_count\":0,\"collections\":\"0.0000\",\"cash_due\":\"11429.3500\",\"goods_due\":\"212.00\",\"goods_items\":5}}','2026-12-24 07:23:15');
/*!40000 ALTER TABLE `audit_log` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cash_expenses`
--

DROP TABLE IF EXISTS `cash_expenses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cash_expenses` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `expense_no` varchar(30) NOT NULL,
  `expense_date` date NOT NULL,
  `treasury_id` int(10) unsigned NOT NULL,
  `expense_category` varchar(100) NOT NULL,
  `beneficiary` varchar(150) DEFAULT NULL,
  `amount` decimal(18,4) NOT NULL,
  `vat_rate` decimal(7,4) DEFAULT NULL,
  `vat_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `net_amount` decimal(18,4) NOT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `status` enum('posted','cancelled') NOT NULL DEFAULT 'posted',
  `journal_entry_id` bigint(20) unsigned DEFAULT NULL,
  `client_uuid` char(36) DEFAULT NULL,
  `created_by` int(10) unsigned NOT NULL,
  `cancelled_by` int(10) unsigned DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `cancel_reason` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `expense_no` (`expense_no`),
  UNIQUE KEY `uq_cash_expenses_client_uuid` (`client_uuid`),
  KEY `idx_cash_expenses_date` (`expense_date`),
  KEY `idx_cash_expenses_treasury` (`treasury_id`,`expense_date`),
  KEY `fk_cash_expenses_journal` (`journal_entry_id`),
  KEY `fk_cash_expenses_created_by` (`created_by`),
  CONSTRAINT `fk_cash_expenses_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_cash_expenses_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`),
  CONSTRAINT `fk_cash_expenses_treasury` FOREIGN KEY (`treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `chk_cash_expenses_amount` CHECK (`amount` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cash_expenses`
--

LOCK TABLES `cash_expenses` WRITE;
/*!40000 ALTER TABLE `cash_expenses` DISABLE KEYS */;
/*!40000 ALTER TABLE `cash_expenses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cash_receipts`
--

DROP TABLE IF EXISTS `cash_receipts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cash_receipts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `receipt_no` varchar(30) NOT NULL,
  `receipt_date` date NOT NULL,
  `treasury_id` int(10) unsigned NOT NULL,
  `kind` enum('customer_collection','customer_advance','other_income') NOT NULL,
  `customer_id` int(10) unsigned DEFAULT NULL,
  `amount` decimal(18,4) NOT NULL,
  `payment_method` enum('cash') NOT NULL DEFAULT 'cash',
  `reference_no` varchar(60) DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `status` enum('posted','cancelled') NOT NULL DEFAULT 'posted',
  `journal_entry_id` bigint(20) unsigned DEFAULT NULL,
  `client_uuid` char(36) DEFAULT NULL,
  `created_by` int(10) unsigned NOT NULL,
  `cancelled_by` int(10) unsigned DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `cancel_reason` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `receipt_no` (`receipt_no`),
  UNIQUE KEY `uq_cash_receipts_client_uuid` (`client_uuid`),
  KEY `idx_cash_receipts_date` (`receipt_date`),
  KEY `idx_cash_receipts_treasury` (`treasury_id`,`receipt_date`),
  KEY `idx_cash_receipts_customer` (`customer_id`,`receipt_date`),
  KEY `fk_cash_receipts_journal` (`journal_entry_id`),
  KEY `fk_cash_receipts_created_by` (`created_by`),
  CONSTRAINT `fk_cash_receipts_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_cash_receipts_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `fk_cash_receipts_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`),
  CONSTRAINT `fk_cash_receipts_treasury` FOREIGN KEY (`treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `chk_cash_receipts_amount` CHECK (`amount` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cash_receipts`
--

LOCK TABLES `cash_receipts` WRITE;
/*!40000 ALTER TABLE `cash_receipts` DISABLE KEYS */;
/*!40000 ALTER TABLE `cash_receipts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cash_remittances`
--

DROP TABLE IF EXISTS `cash_remittances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cash_remittances` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `voucher_no` varchar(30) NOT NULL,
  `rep_id` int(10) unsigned NOT NULL,
  `from_treasury_id` int(10) unsigned DEFAULT NULL COMMENT 'خزنة المندوب',
  `to_treasury_id` int(10) unsigned DEFAULT NULL COMMENT 'الخزنة الرئيسية',
  `remittance_date` date NOT NULL,
  `expected_amount` decimal(18,4) NOT NULL,
  `remitted_amount` decimal(18,4) NOT NULL,
  `received_by` int(10) unsigned DEFAULT NULL,
  `confirmed_by` int(10) unsigned DEFAULT NULL,
  `confirmed_at` datetime DEFAULT NULL,
  `status` enum('pending','matched','partial','shortage','excess') NOT NULL DEFAULT 'pending',
  `notes` varchar(255) DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `variance` decimal(18,4) GENERATED ALWAYS AS (`remitted_amount` - `expected_amount`) STORED,
  `client_uuid` char(36) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `voucher_no` (`voucher_no`),
  UNIQUE KEY `uq_cash_remittances_client_uuid` (`client_uuid`),
  KEY `rep_id` (`rep_id`),
  KEY `from_treasury_id` (`from_treasury_id`),
  KEY `to_treasury_id` (`to_treasury_id`),
  KEY `received_by` (`received_by`),
  KEY `confirmed_by` (`confirmed_by`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `cash_remittances_ibfk_1` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `cash_remittances_ibfk_2` FOREIGN KEY (`from_treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `cash_remittances_ibfk_3` FOREIGN KEY (`to_treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `cash_remittances_ibfk_4` FOREIGN KEY (`received_by`) REFERENCES `users` (`id`),
  CONSTRAINT `cash_remittances_ibfk_5` FOREIGN KEY (`confirmed_by`) REFERENCES `users` (`id`),
  CONSTRAINT `cash_remittances_ibfk_6` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_cr_confirmed_by` FOREIGN KEY (`confirmed_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_cr_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_cr_from_treasury` FOREIGN KEY (`from_treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `fk_cr_to_treasury` FOREIGN KEY (`to_treasury_id`) REFERENCES `treasuries` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cash_remittances`
--

LOCK TABLES `cash_remittances` WRITE;
/*!40000 ALTER TABLE `cash_remittances` DISABLE KEYS */;
INSERT INTO `cash_remittances` (`id`, `voucher_no`, `rep_id`, `from_treasury_id`, `to_treasury_id`, `remittance_date`, `expected_amount`, `remitted_amount`, `received_by`, `confirmed_by`, `confirmed_at`, `status`, `notes`, `created_by`, `created_at`, `client_uuid`) VALUES (1,'CR-2026-000001',1,2,1,'2026-11-13',100.0000,100.0000,5,5,'2026-11-13 21:06:56','matched','فحص',6,'2026-11-13 21:06:56',NULL),(2,'CR-2026-000002',1,2,1,'2026-12-09',2927.8200,100.0000,5,5,'2026-12-09 19:37:45','partial','فحص',6,'2026-12-09 19:37:45',NULL),(3,'CR-2026-000003',1,2,1,'2026-12-13',1500.0000,1500.0000,1,1,'2026-12-14 10:28:05','matched',NULL,6,'2026-12-13 23:08:58','827e088b-3e53-484c-ba2c-bf6ae4f9ae21'),(4,'CR-2026-000004',1,2,1,'2026-12-20',23165.5800,0.0000,NULL,NULL,NULL,'pending',NULL,6,'2026-12-20 15:36:45','12b8cc31-532d-43ca-bb98-cd0f60501e99'),(5,'CR-2026-000005',2,3,1,'2026-12-23',5230.5700,0.0000,NULL,NULL,NULL,'pending',NULL,7,'2026-12-23 00:10:28','9215679f-1aad-4182-b054-2f2e2c5abdbe');
/*!40000 ALTER TABLE `cash_remittances` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_receipts`
--

DROP TABLE IF EXISTS `customer_receipts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_receipts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `receipt_no` varchar(30) NOT NULL,
  `visit_id` int(10) unsigned DEFAULT NULL,
  `rep_id` int(10) unsigned NOT NULL,
  `customer_id` int(10) unsigned NOT NULL,
  `treasury_id` int(10) unsigned NOT NULL,
  `amount` decimal(18,4) NOT NULL,
  `status` enum('draft','posted','cancelled') NOT NULL DEFAULT 'posted',
  `client_uuid` char(36) DEFAULT NULL,
  `receipt_date` date NOT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `created_by` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `receipt_no` (`receipt_no`),
  UNIQUE KEY `uq_customer_receipts_client_uuid` (`client_uuid`),
  KEY `visit_id` (`visit_id`),
  KEY `rep_id` (`rep_id`),
  KEY `customer_id` (`customer_id`),
  KEY `treasury_id` (`treasury_id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `customer_receipts_ibfk_1` FOREIGN KEY (`visit_id`) REFERENCES `visits` (`id`),
  CONSTRAINT `customer_receipts_ibfk_2` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `customer_receipts_ibfk_3` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `customer_receipts_ibfk_4` FOREIGN KEY (`treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `customer_receipts_ibfk_5` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_receipts`
--

LOCK TABLES `customer_receipts` WRITE;
/*!40000 ALTER TABLE `customer_receipts` DISABLE KEYS */;
INSERT INTO `customer_receipts` VALUES (1,'REC-2026-000002',6,1,2,2,195.0000,'posted','73c14814-e830-45b8-81a1-c7ebea3a01c1','2026-12-18',NULL,6,'2026-12-18 11:38:17'),(3,'REC-2026-000003',20,2,4,3,410.0000,'posted','f712113a-e393-4c97-a9a6-6dfa85bf1f0a','2026-12-23',NULL,7,'2026-12-23 09:01:24'),(4,'REC-2026-000004',26,2,4,3,1663.3300,'posted','00f904c2-a829-4639-9714-6f0c22136b8c','2026-12-23',NULL,7,'2026-12-23 21:25:02');
/*!40000 ALTER TABLE `customer_receipts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customers`
--

DROP TABLE IF EXISTS `customers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `customers` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(200) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL COMMENT 'خط عرض موقع العميل',
  `longitude` decimal(10,7) DEFAULT NULL COMMENT 'خط طول موقع العميل',
  `credit_limit` decimal(14,2) DEFAULT NULL COMMENT 'حد الائتمان - اختياري',
  `balance` decimal(14,2) NOT NULL DEFAULT 0.00 COMMENT 'رصيد آجل مستحق على العميل',
  `default_rep_id` int(10) unsigned DEFAULT NULL,
  `route_id` int(10) unsigned DEFAULT NULL COMMENT 'خط السير (1.12.9)',
  `price_list_id` int(10) unsigned DEFAULT NULL COMMENT 'شريحة سعر العميل (قسم 1.6)',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `default_rep_id` (`default_rep_id`),
  KEY `price_list_id` (`price_list_id`),
  KEY `idx_customers_route` (`route_id`),
  CONSTRAINT `customers_ibfk_1` FOREIGN KEY (`default_rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `customers_ibfk_2` FOREIGN KEY (`price_list_id`) REFERENCES `price_lists` (`id`),
  CONSTRAINT `fk_customer_price_list` FOREIGN KEY (`price_list_id`) REFERENCES `price_lists` (`id`),
  CONSTRAINT `fk_customers_route` FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customers`
--

LOCK TABLES `customers` WRITE;
/*!40000 ALTER TABLE `customers` DISABLE KEYS */;
INSERT INTO `customers` VALUES (1,'سوبر ماركت الأمل - المعادي','01111111111','شارع 9 - المعادي',NULL,NULL,5000.00,1200.00,1,1,1,1,'2026-11-13 21:06:44'),(2,'بقالة الرحمة - البساتين','01111111112','البساتين',NULL,NULL,3000.00,0.00,1,1,1,1,'2026-11-13 21:06:44'),(3,'مينى ماركت النور - المعصرة','01111111113','المعصرة',NULL,NULL,4000.00,850.00,1,1,2,1,'2026-11-13 21:06:44'),(4,'سوبر ماركت السلام - مدينة نصر','01111111114','مدينة نصر',NULL,NULL,6000.00,-200.00,2,2,4,1,'2026-11-13 21:06:44'),(5,'بقالة الخير - النزهة','01111111115','النزهة',NULL,NULL,2500.00,1660.40,2,2,3,1,'2026-11-13 21:06:44'),(6,'سوبر ماركت الأمل - المعادي','01111111111','شارع 9 - المعادي',NULL,NULL,5000.00,1200.00,1,NULL,1,1,'2026-12-23 20:50:01'),(7,'بقالة الرحمة - البساتين','01111111112','البساتين',NULL,NULL,3000.00,0.00,1,NULL,1,1,'2026-12-23 20:50:01'),(8,'مينى ماركت النور - المعصرة','01111111113','المعصرة',NULL,NULL,4000.00,850.00,1,NULL,2,1,'2026-12-23 20:50:01'),(9,'سوبر ماركت السلام - مدينة نصر','01111111114','مدينة نصر',NULL,NULL,6000.00,0.00,2,NULL,4,1,'2026-12-23 20:50:01'),(10,'بقالة الخير - النزهة','01111111115','النزهة',NULL,NULL,2500.00,300.00,2,NULL,3,1,'2026-12-23 20:50:01');
/*!40000 ALTER TABLE `customers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `distribution_route_customers`
--

DROP TABLE IF EXISTS `distribution_route_customers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `distribution_route_customers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `distribution_route_id` int(10) unsigned NOT NULL,
  `customer_id` int(10) unsigned NOT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_distribution_route_customer` (`distribution_route_id`,`customer_id`),
  KEY `idx_distribution_route_customer` (`customer_id`),
  CONSTRAINT `fk_drc_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `fk_drc_distribution_route` FOREIGN KEY (`distribution_route_id`) REFERENCES `distribution_routes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `distribution_route_customers`
--

LOCK TABLES `distribution_route_customers` WRITE;
/*!40000 ALTER TABLE `distribution_route_customers` DISABLE KEYS */;
INSERT INTO `distribution_route_customers` VALUES (1,1,5,1,'2026-12-17 14:33:24'),(2,1,4,2,'2026-12-17 14:33:24');
/*!40000 ALTER TABLE `distribution_route_customers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `distribution_routes`
--

DROP TABLE IF EXISTS `distribution_routes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `distribution_routes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `route_id` int(10) unsigned NOT NULL,
  `code` varchar(30) NOT NULL,
  `name` varchar(150) NOT NULL,
  `weekday` tinyint(3) unsigned NOT NULL COMMENT '0=Sunday..6=Saturday',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_distribution_route_code` (`route_id`,`code`),
  KEY `idx_distribution_route_day` (`route_id`,`weekday`,`is_active`),
  CONSTRAINT `fk_distribution_routes_route` FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `distribution_routes`
--

LOCK TABLES `distribution_routes` WRITE;
/*!40000 ALTER TABLE `distribution_routes` DISABLE KEYS */;
INSERT INTO `distribution_routes` VALUES (1,2,'400','العباسبه - السبت',6,1,'2026-12-17 14:33:24','2026-12-17 14:33:24');
/*!40000 ALTER TABLE `distribution_routes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `document_sequences`
--

DROP TABLE IF EXISTS `document_sequences`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `document_sequences` (
  `prefix` varchar(10) NOT NULL,
  `year` smallint(5) unsigned NOT NULL,
  `last_no` int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`prefix`,`year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `document_sequences`
--

LOCK TABLES `document_sequences` WRITE;
/*!40000 ALTER TABLE `document_sequences` DISABLE KEYS */;
INSERT INTO `document_sequences` VALUES ('CR',2026,5),('INV',2026,44),('ISS',2026,15),('JE',2026,65),('REC',2026,4),('REPTR',2026,14),('RET',2026,16),('RTR',2026,12),('TRF',2026,4),('VIS',2026,26);
/*!40000 ALTER TABLE `document_sequences` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `fiscal_years`
--

DROP TABLE IF EXISTS `fiscal_years`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `fiscal_years` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `status` enum('open','closed') NOT NULL DEFAULT 'open',
  `closed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `fiscal_years`
--

LOCK TABLES `fiscal_years` WRITE;
/*!40000 ALTER TABLE `fiscal_years` DISABLE KEYS */;
INSERT INTO `fiscal_years` VALUES (1,'السنة المالية 2026','2026-01-01','2026-12-31','open',NULL,'2026-12-09 23:48:58');
/*!40000 ALTER TABLE `fiscal_years` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `forecast_items`
--

DROP TABLE IF EXISTS `forecast_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `forecast_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `forecast_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `proposed_qty` decimal(12,2) NOT NULL COMMENT 'اللي اقترحه المندوب',
  `carried_qty` decimal(12,2) NOT NULL DEFAULT 0.00 COMMENT 'فرق فوركاست سابق مترحّل',
  `approved_qty` decimal(12,2) DEFAULT NULL COMMENT 'اللي عدله/اعتمده المدير (إجمالي شامل المرحّل)',
  `issued_qty` decimal(12,2) NOT NULL DEFAULT 0.00 COMMENT 'الكمية المنصرفة فعلياً عند تأكيد إذن الصرف',
  PRIMARY KEY (`id`),
  KEY `forecast_id` (`forecast_id`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `forecast_items_ibfk_1` FOREIGN KEY (`forecast_id`) REFERENCES `forecasts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `forecast_items_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=57 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `forecast_items`
--

LOCK TABLES `forecast_items` WRITE;
/*!40000 ALTER TABLE `forecast_items` DISABLE KEYS */;
INSERT INTO `forecast_items` VALUES (1,1,1,10.00,0.00,10.00,0.00),(2,2,2,20.00,0.00,20.00,0.00),(3,2,1,15.00,0.00,15.00,0.00),(4,2,3,30.00,0.00,30.00,0.00),(5,2,5,155.00,0.00,155.00,0.00),(6,2,4,5.00,0.00,5.00,0.00),(7,2,6,120.00,0.00,120.00,0.00),(8,3,2,20.00,0.00,10.00,0.00),(9,3,3,15.00,0.00,10.00,0.00),(10,3,4,20.00,0.00,10.00,0.00),(11,3,6,20.00,0.00,10.00,0.00),(12,4,2,5.00,10.00,5.00,0.00),(13,4,1,5.00,0.00,5.00,0.00),(14,4,3,5.00,5.00,5.00,0.00),(15,5,2,15.00,0.00,10.00,0.00),(16,5,1,15.00,0.00,10.00,0.00),(17,5,3,15.00,0.00,10.00,0.00),(18,5,5,15.00,0.00,10.00,0.00),(19,4,4,0.00,10.00,0.00,0.00),(20,4,6,0.00,10.00,0.00,0.00),(21,6,2,0.00,5.00,NULL,0.00),(22,6,1,0.00,5.00,10.00,0.00),(23,6,3,0.00,5.00,NULL,0.00),(24,6,5,10.00,5.00,NULL,0.00),(25,6,4,20.00,0.00,NULL,0.00),(26,7,2,15.00,0.00,NULL,0.00),(27,7,1,15.00,0.00,NULL,0.00),(28,7,3,15.00,0.00,NULL,0.00),(30,8,2,12.00,0.00,12.00,0.00),(31,8,1,20.00,0.00,20.00,0.00),(32,8,3,30.00,0.00,30.00,0.00),(33,9,2,20.00,0.00,10.00,0.00),(34,9,1,30.00,0.00,30.00,0.00),(35,9,3,29.99,0.00,29.99,0.00),(36,10,2,10.00,0.00,10.00,0.00),(37,10,1,10.00,0.00,10.00,0.00),(38,10,3,15.00,0.00,15.00,0.00),(39,10,5,15.00,0.00,15.00,0.00),(40,11,2,10.00,0.00,10.00,0.00),(41,11,1,10.00,0.00,10.00,0.00),(42,11,3,10.00,0.00,10.00,0.00),(43,12,2,20.00,0.00,20.00,0.00),(44,12,1,30.00,0.00,30.00,0.00),(45,12,3,30.00,0.00,30.00,0.00),(46,12,5,20.00,0.00,0.00,0.00),(47,13,2,25.00,0.00,20.00,0.00),(48,13,1,25.00,0.00,25.00,0.00),(49,13,3,25.00,0.00,25.00,0.00),(50,13,5,25.00,0.00,0.00,0.00),(51,14,2,15.00,0.00,10.00,10.00),(52,14,1,15.00,0.00,10.00,10.00),(53,14,3,15.00,0.00,15.00,10.00),(54,15,2,5.00,0.00,10.00,15.00),(55,15,1,5.00,0.00,10.00,15.00),(56,15,3,5.00,0.00,10.00,15.00);
/*!40000 ALTER TABLE `forecast_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `forecasts`
--

DROP TABLE IF EXISTS `forecasts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `forecasts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `rep_id` int(10) unsigned NOT NULL,
  `forecast_date` date NOT NULL COMMENT 'تاريخ الجولة المتوقعة',
  `status` enum('proposed','approved','converted','rejected') NOT NULL DEFAULT 'proposed',
  `approved_by` int(10) unsigned DEFAULT NULL COMMENT 'مدير المخزن اللي اعتمد',
  `approved_at` datetime DEFAULT NULL,
  `converted_issue_voucher_id` int(10) unsigned DEFAULT NULL COMMENT 'ربط بإذن الصرف اللي اتولد منه',
  `carried_to_forecast_id` int(10) unsigned DEFAULT NULL COMMENT 'الفوركاست اللي اترحّل له فرق الفاقد',
  `notes` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `rep_id` (`rep_id`),
  KEY `approved_by` (`approved_by`),
  KEY `idx_forecast_date` (`forecast_date`),
  CONSTRAINT `forecasts_ibfk_1` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `forecasts_ibfk_2` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `forecasts`
--

LOCK TABLES `forecasts` WRITE;
/*!40000 ALTER TABLE `forecasts` DISABLE KEYS */;
INSERT INTO `forecasts` VALUES (1,1,'2026-11-14','converted',1,'2026-11-13 21:06:56',1,2,NULL,'2026-11-13 21:06:56'),(2,1,'2026-11-18','converted',1,'2026-11-18 21:04:25',2,5,NULL,'2026-11-18 21:04:02'),(3,2,'2026-11-19','converted',1,'2026-11-18 22:24:59',3,4,NULL,'2026-11-18 22:24:09'),(4,2,'2026-11-18','converted',1,'2026-11-18 23:44:38',4,NULL,NULL,'2026-11-18 23:43:38'),(5,1,'2026-11-18','converted',1,'2026-11-18 23:59:09',5,6,NULL,'2026-11-18 23:58:37'),(6,1,'2026-11-20','converted',1,'2026-12-09 19:37:45',6,7,NULL,'2026-11-19 02:46:21'),(7,1,'2026-12-17','rejected',9,'2026-12-17 14:29:50',NULL,NULL,NULL,'2026-12-17 00:17:39'),(8,1,'2026-12-19','converted',9,'2026-12-18 21:59:15',18,9,NULL,'2026-12-18 20:07:45'),(9,1,'2026-12-21','converted',9,'2026-12-21 21:30:16',19,NULL,NULL,'2026-12-21 21:29:25'),(10,2,'2026-12-21','converted',3,'2026-12-22 00:13:54',21,NULL,NULL,'2026-12-21 23:12:12'),(11,2,'2026-12-22','converted',9,'2026-12-22 03:07:46',22,NULL,NULL,'2026-12-22 03:03:07'),(12,2,'2026-12-23','converted',2,'2026-12-22 16:54:12',23,NULL,NULL,'2026-12-22 15:52:01'),(13,2,'2026-12-24','converted',9,'2026-12-22 17:03:07',24,NULL,NULL,'2026-12-22 16:58:40'),(14,2,'2026-12-25','converted',9,'2026-12-22 18:44:35',25,NULL,NULL,'2026-12-22 18:41:17'),(15,2,'2026-12-30','converted',9,'2026-12-23 14:05:18',26,NULL,NULL,'2026-12-23 14:01:16');
/*!40000 ALTER TABLE `forecasts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invoice_items`
--

DROP TABLE IF EXISTS `invoice_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `invoice_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `invoice_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `qty` decimal(12,2) NOT NULL,
  `unit_price` decimal(18,4) NOT NULL,
  `sale_unit` varchar(30) NOT NULL DEFAULT 'قطعة' COMMENT 'وحدة البيع وقت الفاتورة',
  `units_per_sale` decimal(18,4) NOT NULL DEFAULT 1.0000 COMMENT 'معامل تحويل وحدة البيع لوحدة الأساس',
  `stock_qty` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'الكمية المخصومة من المخزون بوحدة الأساس',
  `discount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `line_total` decimal(18,4) NOT NULL,
  `promotion_id` int(10) unsigned DEFAULT NULL,
  `is_bonus` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'سطر كمية مجانية بسعر صفر',
  `unit_cost` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'Snapshot تكلفة الوحدة وقت البيع (COGS)',
  `tax_code` varchar(30) NOT NULL DEFAULT 'STANDARD',
  `tax_rate` decimal(9,4) NOT NULL DEFAULT 0.0000,
  `tax_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  KEY `invoice_id` (`invoice_id`),
  KEY `promotion_id` (`promotion_id`),
  KEY `idx_item` (`item_id`),
  CONSTRAINT `fk_item_promotion` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`),
  CONSTRAINT `invoice_items_ibfk_1` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`) ON DELETE CASCADE,
  CONSTRAINT `invoice_items_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`),
  CONSTRAINT `invoice_items_ibfk_3` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=121 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invoice_items`
--

LOCK TABLES `invoice_items` WRITE;
/*!40000 ALTER TABLE `invoice_items` DISABLE KEYS */;
INSERT INTO `invoice_items` VALUES (1,1,1,2.00,65.0000,'قطعة',1.0000,2.0000,0.0000,130.0000,NULL,0,0.0000,'STANDARD',0.0000,0.0000),(2,2,1,3.00,65.0000,'قطعة',1.0000,3.0000,0.0000,195.0000,NULL,0,0.0000,'STANDARD',0.0000,0.0000),(3,3,3,2.00,35.2000,'قطعة',1.0000,2.0000,3.5200,66.8800,3,0,0.0000,'STANDARD',0.0000,0.0000),(4,4,5,5.00,54.6000,'قطعة',1.0000,5.0000,0.0000,273.0000,2,0,0.0000,'STANDARD',0.0000,0.0000),(5,4,5,1.00,0.0000,'قطعة',1.0000,1.0000,0.0000,0.0000,2,1,0.0000,'STANDARD',0.0000,0.0000),(6,5,1,4.00,68.2500,'قطعة',1.0000,4.0000,27.3000,245.7000,1,0,0.0000,'STANDARD',0.0000,0.0000),(7,5,2,1.00,152.2500,'قطعة',1.0000,1.0000,15.2300,137.0200,1,0,0.0000,'STANDARD',0.0000,0.0000),(8,6,5,10.00,57.2000,'قطعة',1.0000,10.0000,0.0000,572.0000,2,0,0.0000,'STANDARD',0.0000,0.0000),(9,6,5,2.00,0.0000,'قطعة',1.0000,2.0000,0.0000,0.0000,2,1,0.0000,'STANDARD',0.0000,0.0000),(10,7,1,1.00,61.7500,'قطعة',1.0000,1.0000,0.0000,61.7500,NULL,0,0.0000,'STANDARD',0.0000,0.0000),(11,8,1,1.00,65.0000,'قطعة',1.0000,1.0000,0.0000,65.0000,NULL,0,0.0000,'STANDARD',0.0000,0.0000),(12,9,3,1.00,40.0000,'قطعة',1.0000,1.0000,2.0000,38.0000,3,0,0.0000,'STANDARD',0.0000,0.0000),(13,10,3,2.00,40.0000,'قطعة',1.0000,2.0000,4.0000,76.0000,3,0,0.0000,'STANDARD',0.0000,0.0000),(14,11,5,5.00,54.6000,'قطعة',1.0000,5.0000,0.0000,273.0000,2,0,0.0000,'STANDARD',0.0000,0.0000),(15,11,5,1.00,0.0000,'قطعة',1.0000,1.0000,0.0000,0.0000,2,1,0.0000,'STANDARD',0.0000,0.0000),(16,12,1,4.00,68.2500,'قطعة',1.0000,4.0000,27.3000,245.7000,1,0,0.0000,'STANDARD',0.0000,0.0000),(17,12,2,1.00,152.2500,'قطعة',1.0000,1.0000,15.2300,137.0200,1,0,0.0000,'STANDARD',0.0000,0.0000),(18,13,5,10.00,57.2000,'قطعة',1.0000,10.0000,0.0000,572.0000,2,0,0.0000,'STANDARD',0.0000,0.0000),(19,13,5,2.00,0.0000,'قطعة',1.0000,2.0000,0.0000,0.0000,2,1,0.0000,'STANDARD',0.0000,0.0000),(20,14,1,1.00,61.7500,'قطعة',1.0000,1.0000,0.0000,61.7500,NULL,0,0.0000,'STANDARD',0.0000,0.0000),(21,15,1,1.00,65.0000,'قطعة',1.0000,1.0000,0.0000,65.0000,NULL,0,0.0000,'STANDARD',0.0000,0.0000),(22,16,3,1.00,40.0000,'قطعة',1.0000,1.0000,2.0000,38.0000,3,0,0.0000,'STANDARD',0.0000,0.0000),(23,17,3,15.00,40.0000,'قطعة',1.0000,15.0000,0.0000,600.0000,2,0,30.0000,'STANDARD',0.0000,0.0000),(24,17,5,15.00,57.2000,'قطعة',1.0000,15.0000,0.0000,858.0000,2,0,52.0000,'STANDARD',0.0000,0.0000),(25,17,4,5.00,15.4000,'قطعة',1.0000,5.0000,0.0000,77.0000,2,0,14.0000,'STANDARD',0.0000,0.0000),(26,17,5,3.00,0.0000,'قطعة',1.0000,3.0000,0.0000,0.0000,2,1,52.0000,'STANDARD',0.0000,0.0000),(27,18,2,15.00,159.5000,'قطعة',1.0000,15.0000,119.6300,2272.8700,3,0,145.0000,'STANDARD',0.0000,0.0000),(28,18,1,5.00,71.5000,'قطعة',1.0000,5.0000,17.8700,339.6300,3,0,65.0000,'STANDARD',0.0000,0.0000),(29,19,2,4.00,1160.0000,'كرتونة',8.0000,32.0000,0.0000,4640.0000,NULL,0,145.0000,'STANDARD',14.0000,649.6000),(30,19,1,15.00,780.0000,'كرتونة',12.0000,180.0000,0.0000,11700.0000,NULL,0,65.0000,'STANDARD',14.0000,1638.0000),(31,19,6,5.00,84.0000,'كرتونة',12.0000,60.0000,0.0000,420.0000,NULL,0,7.0000,'STANDARD',14.0000,58.8000),(32,20,2,4.00,1160.0000,'كرتونة',8.0000,32.0000,0.0000,4640.0000,NULL,0,145.0000,'STANDARD',14.0000,649.6000),(33,20,1,21.00,780.0000,'كرتونة',12.0000,252.0000,0.0000,16380.0000,NULL,0,65.0000,'STANDARD',14.0000,2293.2000),(34,20,3,15.00,32.0000,'كرتونة',1.0000,15.0000,0.0000,480.0000,NULL,0,30.0000,'STANDARD',14.0000,67.2000),(35,21,2,4.00,1160.0000,'كرتونة',8.0000,32.0000,0.0000,4640.0000,NULL,0,145.0000,'STANDARD',14.0000,649.6000),(36,21,1,15.00,780.0000,'كرتونة',12.0000,180.0000,0.0000,11700.0000,NULL,0,65.0000,'STANDARD',14.0000,1638.0000),(39,22,2,3.00,159.5000,'قطعة',1.0000,3.0000,23.9300,454.5700,3,0,145.0000,'STANDARD',14.0000,63.6398),(40,22,1,3.00,71.5000,'قطعة',1.0000,3.0000,10.7200,203.7800,3,0,65.0000,'STANDARD',14.0000,28.5292),(41,23,2,3.00,159.5000,'قطعة',1.0000,3.0000,23.9300,454.5700,3,0,145.0000,'STANDARD',14.0000,63.6398),(42,24,2,4.00,1160.0000,'كرتونة',8.0000,32.0000,0.0000,4640.0000,NULL,0,145.0000,'STANDARD',0.0000,0.0000),(43,24,1,15.00,780.0000,'كرتونة',12.0000,180.0000,0.0000,11700.0000,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(44,24,3,20.00,32.0000,'كرتونة',1.0000,20.0000,0.0000,640.0000,NULL,0,30.0000,'STANDARD',0.0000,0.0000),(45,26,2,20.00,159.5000,'قطعة',1.0000,20.0000,159.5000,3030.5000,3,0,145.0000,'STANDARD',0.0000,0.0000),(46,26,1,2.00,71.5000,'قطعة',1.0000,2.0000,7.1500,135.8500,3,0,65.0000,'STANDARD',0.0000,0.0000),(47,26,3,19.00,40.0000,'قطعة',1.0000,19.0000,38.0000,722.0000,3,0,30.0000,'STANDARD',0.0000,0.0000),(48,27,2,3.00,1160.0000,'كرتونة',8.0000,24.0000,0.0000,3480.0000,NULL,0,145.0000,'STANDARD',0.0000,0.0000),(49,27,1,1.00,780.0000,'كرتونة',12.0000,12.0000,0.0000,780.0000,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(50,27,3,1.00,32.0000,'كرتونة',1.0000,1.0000,0.0000,32.0000,NULL,0,30.0000,'STANDARD',0.0000,0.0000),(51,28,2,4.00,152.2500,'قطعة',1.0000,4.0000,60.9000,548.1000,1,0,145.0000,'STANDARD',0.0000,0.0000),(52,28,1,4.00,68.2500,'قطعة',1.0000,4.0000,27.3000,245.7000,1,0,65.0000,'STANDARD',0.0000,0.0000),(53,28,3,4.00,33.6000,'قطعة',1.0000,4.0000,13.4400,120.9600,1,0,30.0000,'STANDARD',0.0000,0.0000),(54,29,1,3.00,780.0000,'كرتونة',12.0000,36.0000,0.0000,2340.0000,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(55,29,3,3.00,32.0000,'كرتونة',1.0000,3.0000,0.0000,96.0000,NULL,0,30.0000,'STANDARD',0.0000,0.0000),(56,29,5,3.00,624.0000,'كرتونة',12.0000,36.0000,0.0000,1872.0000,NULL,0,52.0000,'STANDARD',0.0000,0.0000),(57,30,1,4.00,780.0000,'كرتونة',12.0000,48.0000,0.0000,3120.0000,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(58,30,3,4.00,32.0000,'كرتونة',1.0000,4.0000,0.0000,128.0000,NULL,0,30.0000,'STANDARD',0.0000,0.0000),(59,30,5,4.00,624.0000,'كرتونة',12.0000,48.0000,0.0000,2496.0000,NULL,0,52.0000,'STANDARD',0.0000,0.0000),(60,31,1,5.00,780.0000,'كرتونة',12.0000,60.0000,0.0000,3900.0000,2,0,65.0000,'STANDARD',0.0000,0.0000),(61,31,3,5.00,32.0000,'كرتونة',1.0000,5.0000,0.0000,160.0000,2,0,30.0000,'STANDARD',0.0000,0.0000),(62,31,5,5.00,624.0000,'كرتونة',12.0000,60.0000,0.0000,3120.0000,2,0,52.0000,'STANDARD',0.0000,0.0000),(63,31,5,1.00,0.0000,'كرتونة',12.0000,12.0000,0.0000,0.0000,2,1,52.0000,'STANDARD',0.0000,0.0000),(68,32,1,2.00,780.0000,'كرتونة',12.0000,24.0000,0.0000,1560.0000,2,0,65.0000,'STANDARD',0.0000,0.0000),(69,32,3,25.00,32.0000,'كرتونة',1.0000,25.0000,0.0000,800.0000,2,0,30.0000,'STANDARD',0.0000,0.0000),(70,32,5,5.00,624.0000,'كرتونة',12.0000,60.0000,0.0000,3120.0000,2,0,52.0000,'STANDARD',0.0000,0.0000),(71,32,5,1.00,0.0000,'كرتونة',12.0000,12.0000,0.0000,0.0000,2,1,52.0000,'STANDARD',0.0000,0.0000),(72,33,2,5.00,152.2500,'قطعة',1.0000,5.0000,76.1300,685.1200,1,0,145.0000,'STANDARD',0.0000,0.0000),(73,33,1,6.00,68.2500,'قطعة',1.0000,6.0000,40.9500,368.5500,1,0,65.0000,'STANDARD',0.0000,0.0000),(74,33,3,6.00,33.6000,'قطعة',1.0000,6.0000,20.1600,181.4400,1,0,30.0000,'STANDARD',0.0000,0.0000),(90,34,2,10.00,152.2500,'قطعة',1.0000,10.0000,152.2500,1370.2500,1,0,145.0000,'STANDARD',0.0000,0.0000),(91,34,1,10.00,68.2500,'قطعة',1.0000,10.0000,68.2500,614.2500,1,0,65.0000,'STANDARD',0.0000,0.0000),(92,34,3,45.00,33.6000,'قطعة',1.0000,45.0000,151.2000,1360.8000,1,0,30.0000,'STANDARD',0.0000,0.0000),(93,35,3,2.00,33.6000,'قطعة',1.0000,2.0000,6.7200,60.4800,1,0,30.0000,'STANDARD',0.0000,0.0000),(94,35,4,10.00,14.7000,'قطعة',1.0000,10.0000,14.7000,132.3000,1,0,14.0000,'STANDARD',0.0000,0.0000),(95,36,1,10.00,100.0000,'قطعة',1.0000,10.0000,0.0000,1000.0000,NULL,0,50.0000,'STANDARD',0.0000,0.0000),(96,37,2,10.00,152.2500,'قطعة',1.0000,10.0000,152.2500,1370.2500,1,0,145.0000,'STANDARD',0.0000,0.0000),(97,37,1,10.00,68.2500,'قطعة',1.0000,10.0000,68.2500,614.2500,1,0,65.0000,'STANDARD',0.0000,0.0000),(98,37,6,10.00,7.3500,'قطعة',1.0000,10.0000,7.3500,66.1500,1,0,7.0000,'STANDARD',0.0000,0.0000),(99,38,1,20.00,100.0000,'قطعة',1.0000,20.0000,0.0000,2000.0000,NULL,0,50.0000,'STANDARD',0.0000,0.0000),(100,39,2,2.00,137.7500,'قطعة',1.0000,2.0000,0.0000,275.5000,NULL,0,145.0000,'STANDARD',0.0000,0.0000),(101,39,1,2.00,61.7500,'قطعة',1.0000,2.0000,0.0000,123.5000,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(102,39,6,2.00,6.6500,'قطعة',1.0000,2.0000,0.0000,13.3000,NULL,0,7.0000,'STANDARD',0.0000,0.0000),(103,40,2,10.00,137.7500,'قطعة',1.0000,10.0000,0.0000,1377.5000,NULL,0,145.0000,'STANDARD',0.0000,0.0000),(104,40,1,10.00,61.7500,'قطعة',1.0000,10.0000,0.0000,617.5000,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(105,40,6,10.00,6.6500,'قطعة',1.0000,10.0000,0.0000,66.5000,NULL,0,7.0000,'STANDARD',0.0000,0.0000),(106,41,2,2.00,152.2500,'قطعة',1.0000,2.0000,30.4500,274.0500,1,0,145.0000,'STANDARD',0.0000,0.0000),(107,41,1,2.00,68.2500,'قطعة',1.0000,2.0000,13.6500,122.8500,1,0,65.0000,'STANDARD',0.0000,0.0000),(108,41,6,2.00,7.3500,'قطعة',1.0000,2.0000,1.4700,13.2300,1,0,7.0000,'STANDARD',0.0000,0.0000),(109,42,2,3.00,137.7500,'قطعة',1.0000,3.0000,0.0000,413.2500,NULL,0,145.0000,'STANDARD',0.0000,0.0000),(110,42,1,3.00,61.7500,'قطعة',1.0000,3.0000,0.0000,185.2500,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(111,42,6,3.00,6.6500,'قطعة',1.0000,3.0000,0.0000,19.9500,NULL,0,7.0000,'STANDARD',0.0000,0.0000),(112,43,2,7.00,137.7500,'قطعة',1.0000,7.0000,0.0000,964.2500,NULL,0,145.0000,'STANDARD',0.0000,0.0000),(113,43,1,9.00,61.7500,'قطعة',1.0000,9.0000,0.0000,555.7500,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(114,43,6,3.00,6.6500,'قطعة',1.0000,3.0000,0.0000,19.9500,NULL,0,7.0000,'STANDARD',0.0000,0.0000),(115,44,1,2.00,780.0000,'كرتونة',12.0000,24.0000,0.0000,1560.0000,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(116,45,1,1.00,780.0000,'كرتونة',12.0000,12.0000,0.0000,780.0000,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(117,46,1,1.00,780.0000,'كرتونة',12.0000,12.0000,0.0000,780.0000,NULL,0,65.0000,'STANDARD',0.0000,0.0000),(118,47,2,9.00,152.2500,'قطعة',1.0000,9.0000,137.0300,1233.2200,1,0,145.0000,'STANDARD',0.0000,0.0000),(119,47,1,9.00,68.2500,'قطعة',1.0000,9.0000,61.4300,552.8200,1,0,65.0000,'STANDARD',0.0000,0.0000),(120,47,3,5.00,33.6000,'قطعة',1.0000,5.0000,16.7900,151.2100,1,0,30.0000,'STANDARD',0.0000,0.0000);
/*!40000 ALTER TABLE `invoice_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invoice_return_items`
--

DROP TABLE IF EXISTS `invoice_return_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `invoice_return_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `invoice_return_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `qty` decimal(12,2) NOT NULL,
  `unit_price` decimal(18,4) NOT NULL COMMENT 'صافي سعر الوحدة بعد خصم الفاتورة (Snapshot)',
  `stock_qty` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'الكمية المرتجعة للمخزون بوحدة الأساس',
  `line_total` decimal(18,4) NOT NULL,
  `invoice_item_id` int(10) unsigned DEFAULT NULL COMMENT 'سطر الفاتورة الأصلية (لتتبع المرتجع لكل سطر)',
  `tax_rate` decimal(9,4) NOT NULL DEFAULT 0.0000,
  `tax_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  KEY `invoice_return_id` (`invoice_return_id`),
  KEY `item_id` (`item_id`),
  KEY `idx_return_item` (`invoice_item_id`),
  CONSTRAINT `fk_return_items_invoice_item` FOREIGN KEY (`invoice_item_id`) REFERENCES `invoice_items` (`id`),
  CONSTRAINT `invoice_return_items_ibfk_1` FOREIGN KEY (`invoice_return_id`) REFERENCES `invoice_returns` (`id`) ON DELETE CASCADE,
  CONSTRAINT `invoice_return_items_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=23 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invoice_return_items`
--

LOCK TABLES `invoice_return_items` WRITE;
/*!40000 ALTER TABLE `invoice_return_items` DISABLE KEYS */;
INSERT INTO `invoice_return_items` VALUES (1,1,2,1.00,151.5233,1.0000,151.5233,39,14.0000,21.2132),(2,2,2,2.00,1160.0000,16.0000,2320.0000,42,0.0000,0.0000),(3,4,2,2.00,151.5250,2.0000,303.0500,45,0.0000,0.0000),(6,5,1,2.00,780.0000,24.0000,1560.0000,43,0.0000,0.0000),(8,6,1,2.00,61.4250,2.0000,122.8500,73,0.0000,0.0000),(9,7,3,2.00,30.2400,2.0000,60.4800,74,0.0000,0.0000),(10,8,2,2.00,137.0250,2.0000,274.0500,90,0.0000,0.0000),(11,9,2,2.00,137.7500,2.0000,275.5000,100,0.0000,0.0000),(12,10,1,2.00,61.7500,2.0000,123.5000,101,0.0000,0.0000),(13,11,1,2.00,100.0000,2.0000,200.0000,99,0.0000,0.0000),(14,12,2,2.00,137.7500,2.0000,275.5000,109,0.0000,0.0000),(15,13,1,2.00,61.7500,2.0000,123.5000,110,0.0000,0.0000),(16,14,1,1.00,780.0000,12.0000,780.0000,115,0.0000,0.0000),(17,15,1,1.00,780.0000,12.0000,780.0000,115,0.0000,0.0000),(18,16,2,2.00,137.7500,2.0000,275.5000,112,0.0000,0.0000),(19,16,1,2.00,61.7500,2.0000,123.5000,113,0.0000,0.0000),(22,17,2,2.00,137.0250,2.0000,274.0500,106,0.0000,0.0000);
/*!40000 ALTER TABLE `invoice_return_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invoice_returns`
--

DROP TABLE IF EXISTS `invoice_returns`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `invoice_returns` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `return_no` varchar(30) NOT NULL,
  `invoice_id` int(10) unsigned NOT NULL COMMENT 'الفاتورة الأصلية المرجعية',
  `rep_id` int(10) unsigned NOT NULL,
  `customer_id` int(10) unsigned NOT NULL,
  `return_date` date NOT NULL,
  `grand_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `refund_type` enum('cash','credit') NOT NULL DEFAULT 'credit' COMMENT 'كاش = رد من الخزنة، آجل = خصم من رصيد العميل',
  `visit_id` int(10) unsigned DEFAULT NULL COMMENT 'الزيارة اللي اتعمل فيها المرتجع',
  `treasury_id` int(10) unsigned DEFAULT NULL COMMENT 'خزنة المندوب اللي اترد منها الكاش',
  `status` enum('draft','active','cancelled') NOT NULL DEFAULT 'active',
  `client_uuid` char(36) DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `cancelled_by` int(10) unsigned DEFAULT NULL,
  `cancellation_reason` varchar(255) DEFAULT NULL,
  `tax_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  UNIQUE KEY `return_no` (`return_no`),
  UNIQUE KEY `uq_invoice_returns_client_uuid` (`client_uuid`),
  KEY `invoice_id` (`invoice_id`),
  KEY `rep_id` (`rep_id`),
  KEY `customer_id` (`customer_id`),
  KEY `fk_invoice_returns_treasury` (`treasury_id`),
  KEY `fk_invoice_returns_created_by` (`created_by`),
  KEY `idx_invoice_return_date` (`return_date`),
  KEY `idx_invoice_return_visit` (`visit_id`),
  CONSTRAINT `fk_invoice_returns_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_invoice_returns_treasury` FOREIGN KEY (`treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `fk_invoice_returns_visit` FOREIGN KEY (`visit_id`) REFERENCES `visits` (`id`),
  CONSTRAINT `invoice_returns_ibfk_1` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`),
  CONSTRAINT `invoice_returns_ibfk_2` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `invoice_returns_ibfk_3` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invoice_returns`
--

LOCK TABLES `invoice_returns` WRITE;
/*!40000 ALTER TABLE `invoice_returns` DISABLE KEYS */;
INSERT INTO `invoice_returns` VALUES (1,'RET-2026-000001',22,1,3,'2026-12-16',172.7365,'2026-12-16 02:35:28','cash',5,2,'active','2f703c88-f0e8-4f0b-ae73-27dc675c1570',NULL,6,NULL,NULL,NULL,21.2132),(2,'RET-2026-000002',24,1,2,'2026-12-18',2320.0000,'2026-12-18 11:32:04','cash',6,2,'active','d76b8107-a560-4af3-b15a-5e9d429b6a61',NULL,6,NULL,NULL,NULL,0.0000),(4,'RET-2026-000003',26,1,3,'2026-12-20',303.0500,'2026-12-20 10:36:01','cash',7,2,'active','e1ba923d-5f9e-46e9-a681-0332369c130d',NULL,6,NULL,NULL,NULL,0.0000),(5,'RET-2026-000004',24,1,2,'2026-12-21',1560.0000,'2026-12-21 09:54:03','cash',13,2,'active','66982242-b048-4302-987b-630f2501cb31',NULL,6,NULL,NULL,NULL,0.0000),(6,'RET-2026-000005',33,2,4,'2026-12-22',122.8500,'2026-12-22 23:22:27','cash',15,3,'active','58a8f9f6-ca43-47e4-9e6d-4ae19ac89027',NULL,7,NULL,NULL,NULL,0.0000),(7,'RET-2026-000006',33,2,4,'2026-12-22',60.4800,'2026-12-22 23:25:11','cash',15,3,'active','321fbf0a-d410-4f51-9ac9-b34e170e13ee',NULL,7,NULL,NULL,NULL,0.0000),(8,'RET-2026-000007',34,2,4,'2026-12-22',274.0500,'2026-12-22 23:59:51','cash',16,3,'active','0efcbcd3-5dac-4a8f-89bc-27d21fad9d02',NULL,7,NULL,NULL,NULL,0.0000),(9,'RET-2026-000008',39,2,5,'2026-12-23',275.5000,'2026-12-23 00:22:04','cash',18,3,'active','360c91f2-b902-43d1-ba70-249667a8500a',NULL,7,NULL,NULL,NULL,0.0000),(10,'RET-2026-000009',39,2,5,'2026-12-23',123.5000,'2026-12-23 01:05:45','cash',19,3,'active','938fdb0b-4527-4bbe-befa-f533009e1e27',NULL,7,NULL,NULL,NULL,0.0000),(11,'RET-2026-000010',38,2,4,'2026-12-23',200.0000,'2026-12-23 01:11:48','credit',20,NULL,'active','f382d0e2-4607-46f7-b40f-2248736688ce',NULL,7,NULL,NULL,NULL,0.0000),(12,'RET-2026-000011',42,2,5,'2026-12-23',275.5000,'2026-12-23 12:50:07','credit',22,NULL,'active','2cb7a4e2-744a-46f4-9881-f457503769ff',NULL,7,NULL,NULL,NULL,0.0000),(13,'RET-2026-000012',42,2,5,'2026-12-23',123.5000,'2026-12-23 12:50:41','credit',22,NULL,'active','96502f1a-a206-4e7c-a3c0-d13a016d47a8',NULL,7,NULL,NULL,NULL,0.0000),(14,'RET-2026-000013',44,1,1,'2026-12-23',780.0000,'2026-12-23 13:32:04','cash',23,2,'active',NULL,'مرتجع كاش اختبار',6,NULL,NULL,NULL,0.0000),(15,'RET-2026-000014',44,1,1,'2026-12-23',780.0000,'2026-12-23 13:32:04','cash',23,2,'active',NULL,NULL,6,NULL,NULL,NULL,0.0000),(16,'RET-2026-000015',43,2,5,'2026-12-23',399.0000,'2026-12-23 21:07:57','credit',22,NULL,'active','d1ae4fce-739f-46de-ac46-521c3a90c139',NULL,7,NULL,NULL,NULL,0.0000),(17,'RET-2026-000016',41,2,4,'2026-12-23',274.0500,'2026-12-23 21:20:35','credit',26,NULL,'active','bb8571e8-9b9e-4246-a6b3-276825010e50',NULL,7,NULL,NULL,NULL,0.0000);
/*!40000 ALTER TABLE `invoice_returns` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invoices`
--

DROP TABLE IF EXISTS `invoices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `invoices` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `invoice_no` varchar(30) NOT NULL,
  `rep_id` int(10) unsigned NOT NULL,
  `customer_id` int(10) unsigned NOT NULL,
  `warehouse_id` int(10) unsigned DEFAULT NULL COMMENT 'مخزن المندوب اللي اتخصمت منه البضاعة',
  `treasury_id` int(10) unsigned DEFAULT NULL COMMENT 'خزنة المندوب لو بيع كاش',
  `payment_type` enum('cash','credit') NOT NULL,
  `subtotal` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `promotion_id` int(10) unsigned DEFAULT NULL COMMENT 'العرض اللي اتطبق على الفاتورة',
  `discount_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `tax_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `grand_total` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `paid_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `returned_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `remaining_amount` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `payment_status` enum('unpaid','partial','paid') NOT NULL DEFAULT 'unpaid',
  `invoice_date` date NOT NULL,
  `invoice_time` datetime NOT NULL DEFAULT current_timestamp(),
  `status` enum('draft','active','cancelled') NOT NULL DEFAULT 'active',
  `client_uuid` char(36) DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `visit_id` int(10) unsigned DEFAULT NULL COMMENT 'الزيارة اللي اتسجلت فيها الفاتورة',
  `cancelled_at` datetime DEFAULT NULL,
  `cancelled_by` int(10) unsigned DEFAULT NULL,
  `cancellation_reason` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `invoice_no` (`invoice_no`),
  UNIQUE KEY `uq_invoices_client_uuid` (`client_uuid`),
  KEY `customer_id` (`customer_id`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `treasury_id` (`treasury_id`),
  KEY `promotion_id` (`promotion_id`),
  KEY `created_by` (`created_by`),
  KEY `idx_invoice_date` (`invoice_date`),
  KEY `idx_rep_date` (`rep_id`,`invoice_date`),
  KEY `idx_invoices_visit` (`visit_id`),
  CONSTRAINT `fk_inv_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_inv_treasury` FOREIGN KEY (`treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `fk_inv_warehouse` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `fk_invoice_promotion` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`),
  CONSTRAINT `fk_invoices_visit` FOREIGN KEY (`visit_id`) REFERENCES `visits` (`id`),
  CONSTRAINT `invoices_ibfk_1` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `invoices_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `invoices_ibfk_3` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `invoices_ibfk_4` FOREIGN KEY (`treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `invoices_ibfk_5` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`),
  CONSTRAINT `invoices_ibfk_6` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=48 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invoices`
--

LOCK TABLES `invoices` WRITE;
/*!40000 ALTER TABLE `invoices` DISABLE KEYS */;
INSERT INTO `invoices` VALUES (1,'INV-2026-000001',1,1,2,2,'cash',130.0000,NULL,0.0000,0.0000,130.0000,0.0000,0.0000,130.0000,'unpaid','2026-11-13','2026-11-13 21:06:56','active',NULL,6,'2026-11-13 21:06:56',NULL,NULL,NULL,NULL),(2,'INV-2026-000002',1,2,2,NULL,'credit',195.0000,NULL,0.0000,0.0000,195.0000,195.0000,0.0000,0.0000,'paid','2026-11-13','2026-11-13 21:06:56','active',NULL,6,'2026-11-13 21:06:56',NULL,NULL,NULL,NULL),(3,'INV-2026-000003',1,3,2,2,'cash',70.4000,3,3.5200,0.0000,66.8800,0.0000,0.0000,66.8800,'unpaid','2026-11-13','2026-11-13 21:06:57','active',NULL,6,'2026-11-13 21:06:57',NULL,NULL,NULL,NULL),(4,'INV-2026-000004',1,4,2,2,'cash',273.0000,2,0.0000,0.0000,273.0000,0.0000,0.0000,273.0000,'unpaid','2026-11-13','2026-11-13 21:06:57','active',NULL,6,'2026-11-13 21:06:57',NULL,NULL,NULL,NULL),(5,'INV-2026-000005',1,4,2,2,'cash',425.2500,1,42.5300,0.0000,382.7200,0.0000,0.0000,382.7200,'unpaid','2026-11-13','2026-11-13 21:06:57','active',NULL,6,'2026-11-13 21:06:57',NULL,NULL,NULL,NULL),(6,'INV-2026-000006',1,3,2,2,'cash',572.0000,2,0.0000,0.0000,572.0000,0.0000,0.0000,572.0000,'unpaid','2026-11-13','2026-11-13 21:06:57','active',NULL,6,'2026-11-13 21:06:57',NULL,NULL,NULL,NULL),(7,'INV-2026-000007',1,5,2,2,'cash',61.7500,NULL,0.0000,0.0000,61.7500,0.0000,0.0000,61.7500,'unpaid','2026-11-13','2026-11-13 21:06:57','active',NULL,6,'2026-11-13 21:06:57',NULL,NULL,NULL,NULL),(8,'INV-2026-000008',1,2,2,2,'cash',65.0000,NULL,0.0000,0.0000,65.0000,0.0000,0.0000,65.0000,'unpaid','2026-11-13','2026-11-13 21:06:57','active',NULL,6,'2026-11-13 21:06:57',NULL,NULL,NULL,NULL),(9,'INV-2026-000009',1,3,2,2,'cash',40.0000,3,2.0000,0.0000,38.0000,0.0000,0.0000,38.0000,'unpaid','2026-11-13','2026-11-13 21:06:57','active',NULL,6,'2026-11-13 21:06:57',NULL,NULL,NULL,NULL),(10,'INV-2026-000010',1,3,2,2,'cash',80.0000,3,4.0000,0.0000,76.0000,0.0000,0.0000,76.0000,'unpaid','2026-11-13','2026-11-13 23:54:08','active',NULL,6,'2026-11-13 23:54:08',NULL,NULL,NULL,NULL),(11,'INV-2026-000011',1,4,2,2,'cash',273.0000,2,0.0000,0.0000,273.0000,0.0000,0.0000,273.0000,'unpaid','2026-11-13','2026-11-13 23:54:08','active',NULL,6,'2026-11-13 23:54:08',NULL,NULL,NULL,NULL),(12,'INV-2026-000012',1,4,2,2,'cash',425.2500,1,42.5300,0.0000,382.7200,0.0000,0.0000,382.7200,'unpaid','2026-11-13','2026-11-13 23:54:08','active',NULL,6,'2026-11-13 23:54:08',NULL,NULL,NULL,NULL),(13,'INV-2026-000013',1,3,2,2,'cash',572.0000,2,0.0000,0.0000,572.0000,0.0000,0.0000,572.0000,'unpaid','2026-11-13','2026-11-13 23:54:08','active',NULL,6,'2026-11-13 23:54:08',NULL,NULL,NULL,NULL),(14,'INV-2026-000014',1,5,2,2,'cash',61.7500,NULL,0.0000,0.0000,61.7500,0.0000,0.0000,61.7500,'unpaid','2026-11-13','2026-11-13 23:54:08','active',NULL,6,'2026-11-13 23:54:08',NULL,NULL,NULL,NULL),(15,'INV-2026-000015',1,2,2,2,'cash',65.0000,NULL,0.0000,0.0000,65.0000,0.0000,0.0000,65.0000,'unpaid','2026-11-13','2026-11-13 23:54:08','active',NULL,6,'2026-11-13 23:54:08',NULL,NULL,NULL,NULL),(16,'INV-2026-000016',1,3,2,2,'cash',40.0000,3,2.0000,0.0000,38.0000,0.0000,0.0000,38.0000,'unpaid','2026-11-13','2026-11-13 23:54:08','active',NULL,6,'2026-11-13 23:54:08',NULL,NULL,NULL,NULL),(17,'INV-2026-000017',1,3,2,2,'cash',1535.0000,2,0.0000,0.0000,1535.0000,1535.0000,0.0000,0.0000,'paid','2026-12-14','2026-12-14 09:13:56','active','59c18719-5703-4bbb-8097-5cb9eb8a1a94',6,'2026-12-14 09:13:56',3,NULL,NULL,NULL),(18,'INV-2026-000018',1,3,2,2,'cash',2750.0000,3,137.5000,0.0000,2612.5000,2612.5000,0.0000,0.0000,'paid','2026-12-14','2026-12-14 09:22:45','active','f6baccbe-3e9e-4a3d-9f06-827b03cd099e',6,'2026-12-14 09:22:45',3,NULL,NULL,NULL),(19,'INV-2026-000019',1,1,2,2,'cash',16760.0000,NULL,0.0000,2346.4000,19106.4000,0.0000,0.0000,19106.4000,'unpaid','2026-12-15','2026-12-15 18:58:29','cancelled','aa37d117-b713-463d-938a-3fb5fb562a09',6,'2026-12-15 18:58:29',2,'2026-12-16 02:09:13',6,'حذف الفاتورة من الزيارة'),(20,'INV-2026-000020',1,1,2,2,'cash',21500.0000,NULL,0.0000,3010.0000,24510.0000,0.0000,0.0000,24510.0000,'unpaid','2026-12-15','2026-12-15 19:21:34','cancelled','6fea182c-1a65-42d3-a838-afafaee19a07',6,'2026-12-15 19:21:34',2,'2026-12-16 02:09:11',6,'حذف الفاتورة من الزيارة'),(21,'INV-2026-000021',1,1,2,2,'cash',16340.0000,NULL,0.0000,2287.6000,18627.6000,0.0000,0.0000,18627.6000,'unpaid','2026-12-15','2026-12-15 19:26:11','cancelled','7f7ab5ab-fdb6-44e5-afab-5b508b30ecb3',6,'2026-12-15 19:26:11',4,'2026-12-16 02:08:50',6,'حذف الفاتورة من الزيارة'),(22,'INV-2026-000022',1,3,2,2,'cash',693.0000,3,34.6500,92.1690,750.5190,750.5190,172.7365,0.0000,'paid','2026-12-16','2026-12-16 02:18:31','active','a29a70ed-9f42-439a-86fa-e2f7a86da17b',6,'2026-12-16 02:18:31',5,NULL,NULL,NULL),(23,'INV-2026-000023',1,3,2,2,'cash',478.5000,3,23.9300,63.6398,518.2098,0.0000,0.0000,518.2098,'unpaid','2026-12-16','2026-12-16 12:52:41','cancelled','f3ad940e-aeba-4a88-8237-5087744eeada',6,'2026-12-16 12:52:41',5,'2026-12-16 21:14:03',6,'حذف الفاتورة من الزيارة'),(24,'INV-2026-000024',1,2,2,2,'cash',16980.0000,NULL,0.0000,0.0000,16980.0000,16980.0000,3880.0000,0.0000,'paid','2026-12-18','2026-12-18 11:29:49','active','8d89196a-3b56-4567-a950-3df7efe22f63',6,'2026-12-18 11:29:49',6,NULL,NULL,NULL),(26,'INV-2026-000025',1,3,2,2,'cash',4093.0000,3,204.6500,0.0000,3888.3500,3888.3500,303.0500,0.0000,'paid','2026-12-19','2026-12-19 22:37:57','active','f486750d-2aee-44be-a6fc-f89fcc975158',6,'2026-12-19 22:37:57',7,NULL,NULL,NULL),(27,'INV-2026-000026',1,1,2,2,'cash',4292.0000,NULL,0.0000,0.0000,4292.0000,0.0000,0.0000,4292.0000,'unpaid','2026-12-20','2026-12-20 16:35:39','cancelled',NULL,6,'2026-12-20 16:35:39',8,'2026-12-20 20:11:47',6,'حذف الفاتورة من الزيارة'),(28,'INV-2026-000027',2,4,3,3,'cash',1016.4000,1,101.6400,0.0000,914.7600,914.7600,0.0000,0.0000,'paid','2026-12-20','2026-12-20 20:15:46','active','27dca01e-cf4e-446d-8737-1064a1851d01',7,'2026-12-20 20:15:46',9,NULL,NULL,NULL),(29,'INV-2026-000028',1,2,2,2,'cash',4308.0000,NULL,0.0000,0.0000,4308.0000,0.0000,0.0000,4308.0000,'unpaid','2026-12-21','2026-12-21 10:13:37','cancelled','05ee41df-387d-486c-bcd9-62fc22910d96',6,'2026-12-21 10:13:37',13,'2026-12-21 15:14:33',6,'حذف الفاتورة من الزيارة'),(30,'INV-2026-000029',1,2,2,2,'cash',5744.0000,NULL,0.0000,0.0000,5744.0000,0.0000,0.0000,5744.0000,'unpaid','2026-12-21','2026-12-21 11:01:21','cancelled','15698fb3-3ddd-4539-b692-ccb31484e707',6,'2026-12-21 11:01:21',13,'2026-12-21 11:01:29',6,'حذف الفاتورة من الزيارة'),(31,'INV-2026-000030',1,2,2,2,'cash',7180.0000,2,0.0000,0.0000,7180.0000,0.0000,0.0000,7180.0000,'unpaid','2026-12-21','2026-12-21 11:01:45','cancelled','a2240acb-c017-473d-b363-114e3736a358',6,'2026-12-21 11:01:45',13,'2026-12-21 15:14:39',6,'حذف الفاتورة من الزيارة'),(32,'INV-2026-000031',1,2,2,2,'cash',5480.0000,2,0.0000,0.0000,5480.0000,5480.0000,0.0000,0.0000,'paid','2026-12-21','2026-12-21 15:14:51','active','3ce3804a-bfc9-4941-894e-5750c18ba78e',6,'2026-12-21 15:14:51',13,NULL,NULL,NULL),(33,'INV-2026-000032',2,4,3,3,'cash',1372.3500,1,137.2400,0.0000,1235.1100,1235.1100,183.3300,0.0000,'paid','2026-12-22','2026-12-22 21:24:44','active','feca6900-061e-4821-9c03-50ea88916244',7,'2026-12-22 21:24:44',14,NULL,NULL,NULL),(34,'INV-2026-000033',2,4,3,3,'cash',3717.0000,1,371.7000,0.0000,3345.3000,3345.3000,274.0500,0.0000,'paid','2026-12-22','2026-12-22 23:21:32','active','0bbf6271-4bef-4d79-bfee-0f8eeb80f1b9',7,'2026-12-22 23:21:32',15,NULL,NULL,NULL),(35,'INV-2026-000034',2,4,3,3,'cash',214.2000,1,21.4200,0.0000,192.7800,192.7800,0.0000,0.0000,'paid','2026-12-22','2026-12-22 23:59:25','active','2feec2f1-48e4-48e0-9905-7cea37d41021',7,'2026-12-22 23:59:25',16,NULL,NULL,NULL),(36,'INV-TEST-CREDIT-001',1,2,1,1,'credit',1000.0000,NULL,0.0000,0.0000,1000.0000,0.0000,0.0000,1000.0000,'unpaid','2026-12-23','2026-12-23 00:12:57','active',NULL,1,'2026-12-23 00:12:57',1,NULL,NULL,NULL),(37,'INV-2026-000035',2,4,3,3,'cash',2278.5000,1,227.8500,0.0000,2050.6500,2050.6500,0.0000,0.0000,'paid','2026-12-23','2026-12-23 00:16:12','active','5a2c94d4-4628-474f-91de-1fd6f065d668',7,'2026-12-23 00:16:12',17,NULL,NULL,NULL),(38,'INV-MAHMOUD-CREDIT-001',2,4,3,2,'credit',2000.0000,NULL,0.0000,0.0000,2000.0000,0.0000,200.0000,1800.0000,'partial','2026-12-23','2026-12-23 00:18:27','active',NULL,2,'2026-12-23 00:18:27',15,NULL,NULL,NULL),(39,'INV-2026-000036',2,5,3,3,'cash',412.3000,NULL,0.0000,0.0000,412.3000,412.3000,399.0000,0.0000,'paid','2026-12-23','2026-12-23 00:21:47','active','d1f0e967-ddd4-4978-a009-aed74205c309',7,'2026-12-23 00:21:47',18,NULL,NULL,NULL),(40,'INV-2026-000037',2,5,3,3,'cash',2061.5000,NULL,0.0000,0.0000,2061.5000,2061.5000,0.0000,0.0000,'paid','2026-12-23','2026-12-23 01:05:10','active','8a9d9adb-611b-4d2a-8626-0eacbfe13305',7,'2026-12-23 01:05:10',19,NULL,NULL,NULL),(41,'INV-2026-000038',2,4,3,NULL,'credit',455.7000,1,45.5700,0.0000,410.1300,410.0000,274.0500,0.0000,'paid','2026-12-23','2026-12-23 01:11:20','active','7cc9b4b4-6cc5-43a7-8cf2-704c0b8dd954',7,'2026-12-23 01:11:20',20,NULL,NULL,NULL),(42,'INV-2026-000039',2,5,3,NULL,'credit',618.4500,NULL,0.0000,0.0000,618.4500,0.0000,399.0000,219.4500,'partial','2026-12-23','2026-12-23 09:11:32','active','93e85df3-a0c4-4092-82af-02810e89a66b',7,'2026-12-23 09:11:32',21,NULL,NULL,NULL),(43,'INV-2026-000040',2,5,3,NULL,'credit',1539.9500,NULL,0.0000,0.0000,1539.9500,0.0000,399.0000,1140.9500,'partial','2026-12-23','2026-12-23 12:49:47','active','90eaa906-5b89-467a-9cbb-ec0c38fc3dad',7,'2026-12-23 12:49:47',22,NULL,NULL,NULL),(44,'INV-2026-000041',1,1,2,2,'cash',1560.0000,NULL,0.0000,0.0000,1560.0000,1560.0000,1560.0000,0.0000,'paid','2026-12-23','2026-12-23 13:32:04','active',NULL,6,'2026-12-23 13:32:04',23,NULL,NULL,NULL),(45,'INV-2026-000042',1,1,2,2,'cash',780.0000,NULL,0.0000,0.0000,780.0000,780.0000,0.0000,0.0000,'paid','2026-12-23','2026-12-23 13:32:04','active',NULL,6,'2026-12-23 13:32:04',23,NULL,NULL,NULL),(46,'INV-2026-000043',1,1,2,2,'cash',780.0000,NULL,0.0000,0.0000,780.0000,0.0000,0.0000,780.0000,'unpaid','2026-12-23','2026-12-23 13:32:04','draft',NULL,6,'2026-12-23 13:32:04',25,NULL,NULL,NULL),(47,'INV-2026-000044',2,4,3,NULL,'credit',2152.5000,1,215.2500,0.0000,1937.2500,1663.3300,0.0000,0.0000,'paid','2026-12-23','2026-12-23 21:20:16','active','c7f92ae7-f452-4d4a-b504-fce9a77558ad',7,'2026-12-23 21:20:16',26,NULL,NULL,NULL);
/*!40000 ALTER TABLE `invoices` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `issue_voucher_items`
--

DROP TABLE IF EXISTS `issue_voucher_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `issue_voucher_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `issue_voucher_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `qty` decimal(12,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `issue_voucher_id` (`issue_voucher_id`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `issue_voucher_items_ibfk_1` FOREIGN KEY (`issue_voucher_id`) REFERENCES `issue_vouchers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `issue_voucher_items_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=72 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `issue_voucher_items`
--

LOCK TABLES `issue_voucher_items` WRITE;
/*!40000 ALTER TABLE `issue_voucher_items` DISABLE KEYS */;
INSERT INTO `issue_voucher_items` VALUES (1,1,1,10.00),(2,2,2,20.00),(3,2,1,15.00),(4,2,3,30.00),(5,2,5,155.00),(6,2,4,5.00),(7,2,6,120.00),(8,3,2,10.00),(9,3,3,10.00),(10,3,4,10.00),(11,3,6,10.00),(12,4,2,5.00),(13,4,1,5.00),(14,4,3,5.00),(15,5,2,10.00),(16,5,1,10.00),(17,5,3,10.00),(18,5,5,10.00),(19,6,1,10.00),(20,7,1,10.00),(21,8,2,5.00),(22,9,1,4.00),(23,10,1,4.00),(24,11,1,4.00),(25,12,1,4.00),(26,13,1,4.00),(27,14,1,4.00),(28,15,1,5.00),(29,16,1,3.00),(33,18,2,12.00),(34,18,1,20.00),(35,18,3,30.00),(36,19,2,10.00),(37,19,1,30.00),(38,19,3,29.99),(39,20,2,20.00),(40,20,1,20.00),(41,21,2,10.00),(42,21,1,10.00),(43,21,3,15.00),(44,21,5,15.00),(48,22,2,5.00),(49,22,1,10.00),(50,22,3,10.00),(54,23,2,10.00),(55,23,1,30.00),(56,23,3,20.00),(57,24,2,20.00),(58,24,1,25.00),(59,24,3,25.00),(63,25,2,10.00),(64,25,1,10.00),(65,25,3,10.00),(69,26,2,15.00),(70,26,1,15.00),(71,26,3,15.00);
/*!40000 ALTER TABLE `issue_voucher_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `issue_vouchers`
--

DROP TABLE IF EXISTS `issue_vouchers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `issue_vouchers` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `voucher_no` varchar(30) NOT NULL,
  `warehouse_id` int(10) unsigned NOT NULL COMMENT 'المخزن المصدر (الرئيسي)',
  `to_warehouse_id` int(10) unsigned DEFAULT NULL COMMENT 'مخزن المندوب الهدف (يتحدد تلقائياً من reps.warehouse_id)',
  `rep_id` int(10) unsigned NOT NULL,
  `forecast_id` int(10) unsigned DEFAULT NULL COMMENT 'لو اتولد من فوركاست',
  `status` enum('draft','pending','completed','cancelled','issued','in_transit','received','rejected','settled') NOT NULL DEFAULT 'draft',
  `issued_by` int(10) unsigned DEFAULT NULL COMMENT 'أمين المخزن',
  `issued_at` datetime DEFAULT NULL,
  `confirmed_by` int(10) unsigned DEFAULT NULL,
  `confirmed_at` datetime DEFAULT NULL,
  `settled_by` int(10) unsigned DEFAULT NULL COMMENT 'المندوب الذي قبل البضاعة',
  `settled_at` datetime DEFAULT NULL COMMENT 'تاريخ القبول',
  `rejected_by` int(10) unsigned DEFAULT NULL COMMENT 'المندوب الذي رفض البضاعة',
  `rejected_at` datetime DEFAULT NULL COMMENT 'تاريخ الرفض',
  `rejection_reason` varchar(255) DEFAULT NULL COMMENT 'سبب الرفض',
  `voucher_date` date NOT NULL,
  `client_uuid` char(36) DEFAULT NULL COMMENT 'مفتاح منع تكرار طلب الإذن',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `voucher_no` (`voucher_no`),
  UNIQUE KEY `uq_issue_vouchers_client_uuid` (`client_uuid`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `to_warehouse_id` (`to_warehouse_id`),
  KEY `rep_id` (`rep_id`),
  KEY `forecast_id` (`forecast_id`),
  KEY `issued_by` (`issued_by`),
  CONSTRAINT `fk_iv_to_warehouse` FOREIGN KEY (`to_warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `issue_vouchers_ibfk_1` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `issue_vouchers_ibfk_2` FOREIGN KEY (`to_warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `issue_vouchers_ibfk_3` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `issue_vouchers_ibfk_4` FOREIGN KEY (`forecast_id`) REFERENCES `forecasts` (`id`),
  CONSTRAINT `issue_vouchers_ibfk_5` FOREIGN KEY (`issued_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=27 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `issue_vouchers`
--

LOCK TABLES `issue_vouchers` WRITE;
/*!40000 ALTER TABLE `issue_vouchers` DISABLE KEYS */;
INSERT INTO `issue_vouchers` VALUES (1,'ISS-2026-000001',1,2,1,1,'issued',3,'2026-11-13 21:06:56',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-11-13',NULL,'2026-11-13 21:06:56'),(2,'ISS-2026-000002',1,2,1,2,'issued',1,'2026-11-18 21:06:26',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-11-18',NULL,'2026-11-18 21:04:25'),(3,'ISS-2026-000003',1,3,2,3,'issued',1,'2026-11-18 22:25:08',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-11-18',NULL,'2026-11-18 22:24:59'),(4,'ISS-2026-000004',1,3,2,4,'draft',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-11-18',NULL,'2026-11-18 23:44:38'),(5,'ISS-2026-000005',1,2,1,5,'issued',1,'2026-11-18 23:59:16',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-11-18',NULL,'2026-11-18 23:59:09'),(6,'ISS-2026-000006',1,2,1,6,'issued',3,'2026-12-09 19:37:45',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-12-09',NULL,'2026-12-09 19:37:45'),(7,'ISS-TEST-298789',1,3,2,NULL,'received',1,'2026-12-15 13:08:15',NULL,NULL,7,'2026-12-15 13:09:01',NULL,NULL,NULL,'2026-12-15',NULL,'2026-12-15 12:24:58'),(8,'ISS-U4-2941611',1,3,2,NULL,'rejected',1,'2026-12-15 13:09:01',NULL,NULL,NULL,NULL,7,'2026-12-15 13:09:01','الصنف 2: الكمية الموجودة 4 بدل 5','2026-12-15',NULL,'2026-12-15 13:09:01'),(9,'ISS-SMK-3375313',1,3,2,NULL,'rejected',1,'2026-12-15 13:16:15',NULL,NULL,NULL,NULL,7,'2026-12-15 13:16:15','الصنف ناقص كمية واحدة','2026-12-15',NULL,'2026-12-15 13:16:15'),(10,'ISS-SMK-3375398',1,3,2,NULL,'received',1,'2026-12-15 13:16:15',NULL,NULL,7,'2026-12-15 13:16:15',NULL,NULL,NULL,'2026-12-15',NULL,'2026-12-15 13:16:15'),(11,'ISS-SMK-3423121',1,3,2,NULL,'rejected',1,'2026-12-15 13:17:03',NULL,NULL,NULL,NULL,7,'2026-12-15 13:17:03','الصنف ناقص كمية واحدة','2026-12-15',NULL,'2026-12-15 13:17:03'),(12,'ISS-SMK-3423202',1,3,2,NULL,'received',1,'2026-12-15 13:17:03',NULL,NULL,7,'2026-12-15 13:17:03',NULL,NULL,NULL,'2026-12-15',NULL,'2026-12-15 13:17:03'),(13,'ISS-SMK-3550058',1,3,2,NULL,'rejected',1,'2026-12-15 13:19:10',NULL,NULL,NULL,NULL,7,'2026-12-15 13:19:10','الصنف ناقص كمية واحدة','2026-12-15',NULL,'2026-12-15 13:19:10'),(14,'ISS-SMK-3550128',1,3,2,NULL,'received',1,'2026-12-15 13:19:10',NULL,NULL,7,'2026-12-15 13:19:10',NULL,NULL,NULL,'2026-12-15',NULL,'2026-12-15 13:19:10'),(15,'ISS-TEST-088276',1,3,2,NULL,'draft',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-12-15',NULL,'2026-12-15 13:28:08'),(16,'ISS-FINAL-407867',1,3,2,NULL,'settled',1,'2026-12-15 13:34:19',NULL,NULL,7,'2026-12-15 13:34:23',NULL,NULL,NULL,'2026-12-15',NULL,'2026-12-15 13:33:27'),(18,'ISS-2026-000007',1,2,1,8,'settled',1,'2026-12-19 10:03:48',NULL,NULL,6,'2026-12-20 15:36:02',NULL,NULL,NULL,'2026-12-18',NULL,'2026-12-18 21:59:15'),(19,'ISS-2026-000008',1,2,1,9,'settled',3,'2026-12-21 23:26:25',NULL,NULL,6,'2026-12-21 23:30:22',NULL,NULL,NULL,'2026-12-21',NULL,'2026-12-21 21:30:16'),(20,'ISS-2026-000009',1,2,1,NULL,'in_transit',3,'2026-12-22 00:05:56',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-12-22',NULL,'2026-12-22 00:05:48'),(21,'ISS-2026-000010',1,3,2,10,'in_transit',3,'2026-12-22 00:14:01',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-12-22',NULL,'2026-12-22 00:13:54'),(22,'ISS-2026-000011',1,3,2,11,'completed',3,'2026-12-22 03:08:17',7,'2026-12-22 15:44:58',NULL,NULL,NULL,NULL,NULL,'2026-12-22',NULL,'2026-12-22 03:07:46'),(23,'ISS-2026-000012',1,3,2,12,'cancelled',2,'2026-12-22 16:54:48',7,'2026-12-22 16:56:13',NULL,NULL,NULL,NULL,NULL,'2026-12-22',NULL,'2026-12-22 16:54:12'),(24,'ISS-2026-000013',1,3,2,13,'completed',2,'2026-12-22 17:58:00',7,'2026-12-22 17:58:37',NULL,NULL,NULL,NULL,NULL,'2026-12-22',NULL,'2026-12-22 17:03:07'),(25,'ISS-2026-000014',1,3,2,14,'completed',2,'2026-12-22 18:47:27',7,'2026-12-22 21:11:49',NULL,NULL,NULL,NULL,NULL,'2026-12-22',NULL,'2026-12-22 18:44:35'),(26,'ISS-2026-000015',1,3,2,15,'completed',2,'2026-12-23 14:06:17',7,'2026-12-23 14:06:41',NULL,NULL,NULL,NULL,NULL,'2026-12-23',NULL,'2026-12-23 14:05:18');
/*!40000 ALTER TABLE `issue_vouchers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `item_batches`
--

DROP TABLE IF EXISTS `item_batches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `item_batches` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `item_id` int(10) unsigned NOT NULL,
  `batch_no` varchar(80) NOT NULL,
  `expiry_date` date DEFAULT NULL,
  `unit_cost` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_item_batch` (`item_id`,`batch_no`),
  KEY `idx_batch_expiry` (`item_id`,`expiry_date`),
  CONSTRAINT `item_batches_ibfk_1` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=55 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `item_batches`
--

LOCK TABLES `item_batches` WRITE;
/*!40000 ALTER TABLE `item_batches` DISABLE KEYS */;
INSERT INTO `item_batches` VALUES (1,1,'OPENING-1-1',NULL,65.0000,'2026-12-13 10:22:18'),(2,1,'OPENING-2-1',NULL,65.0000,'2026-12-13 10:22:18'),(3,2,'OPENING-1-2',NULL,145.0000,'2026-12-13 10:22:18'),(4,2,'OPENING-2-2',NULL,145.0000,'2026-12-13 10:22:18'),(5,2,'OPENING-3-2',NULL,145.0000,'2026-12-13 10:22:18'),(6,3,'OPENING-1-3',NULL,30.0000,'2026-12-13 10:22:18'),(7,3,'OPENING-2-3',NULL,30.0000,'2026-12-13 10:22:18'),(8,3,'OPENING-3-3',NULL,30.0000,'2026-12-13 10:22:18'),(9,4,'OPENING-1-4',NULL,14.0000,'2026-12-13 10:22:18'),(10,4,'OPENING-2-4',NULL,14.0000,'2026-12-13 10:22:18'),(11,4,'OPENING-3-4',NULL,14.0000,'2026-12-13 10:22:18'),(12,5,'OPENING-1-5',NULL,52.0000,'2026-12-13 10:22:18'),(13,5,'OPENING-2-5',NULL,52.0000,'2026-12-13 10:22:18'),(14,6,'OPENING-1-6',NULL,7.0000,'2026-12-13 10:22:18'),(15,6,'OPENING-2-6',NULL,7.0000,'2026-12-13 10:22:18'),(16,6,'OPENING-3-6',NULL,7.0000,'2026-12-13 10:22:18'),(17,2,'AUTO-issue_vouchers-8-2',NULL,0.0000,'2026-12-15 13:09:01'),(18,1,'AUTO-issue_vouchers-7-1',NULL,0.0000,'2026-12-15 13:09:01'),(19,1,'AUTO-rep_transfers-1-1',NULL,0.0000,'2026-12-15 13:14:15'),(20,1,'AUTO-issue_vouchers-9-1',NULL,0.0000,'2026-12-15 13:16:15'),(21,1,'AUTO-issue_vouchers-10-1',NULL,0.0000,'2026-12-15 13:16:15'),(22,1,'AUTO-issue_vouchers-11-1',NULL,0.0000,'2026-12-15 13:17:03'),(23,1,'AUTO-issue_vouchers-12-1',NULL,0.0000,'2026-12-15 13:17:03'),(24,1,'AUTO-rep_transfers-4-1',NULL,0.0000,'2026-12-15 13:17:23'),(25,1,'AUTO-rep_transfers-7-1',NULL,0.0000,'2026-12-15 13:17:35'),(26,1,'AUTO-rep_transfers-10-1',NULL,0.0000,'2026-12-15 13:19:09'),(27,1,'AUTO-issue_vouchers-13-1',NULL,0.0000,'2026-12-15 13:19:10'),(28,1,'AUTO-issue_vouchers-14-1',NULL,0.0000,'2026-12-15 13:19:10'),(29,2,'AUTO-invoice_returns-1-2',NULL,0.0000,'2026-12-16 21:20:12'),(32,2,'TRANSFER-transfer_vouchers-5-2',NULL,0.0000,'2026-12-18 22:15:57'),(34,2,'TRANSFER-transfer_vouchers-6-2',NULL,0.0000,'2026-12-19 10:01:47'),(35,2,'AUTO-invoice_returns-2-2',NULL,0.0000,'2026-12-19 16:38:49'),(36,2,'AUTO-invoice_returns-4-2',NULL,0.0000,'2026-12-20 15:14:09'),(37,1,'AUTO-invoice_returns-5-1',NULL,0.0000,'2026-12-22 00:16:28'),(38,1,'AUTO-invoice_returns-6-1',NULL,0.0000,'2026-12-22 23:57:16'),(39,3,'AUTO-invoice_returns-7-3',NULL,0.0000,'2026-12-22 23:57:16'),(40,2,'AUTO-invoice_returns-8-2',NULL,0.0000,'2026-12-23 00:00:06'),(41,2,'AUTO-invoice_returns-9-2',NULL,0.0000,'2026-12-23 00:22:22'),(42,1,'AUTO-invoice_returns-10-1',NULL,0.0000,'2026-12-23 01:06:02'),(43,1,'AUTO-invoice_returns-11-1',NULL,0.0000,'2026-12-23 09:08:56'),(44,1,'AUTO-smoke_test_visits-1-1',NULL,0.0000,'2026-12-23 13:32:03'),(45,1,'AUTO-invoice_returns-14-1',NULL,0.0000,'2026-12-23 13:32:04'),(46,1,'AUTO-invoice_returns-15-1',NULL,0.0000,'2026-12-23 13:32:04'),(47,2,'AUTO-invoice_returns-12-2',NULL,0.0000,'2026-12-23 21:10:49'),(48,1,'AUTO-invoice_returns-13-1',NULL,0.0000,'2026-12-23 21:10:49'),(49,2,'AUTO-invoice_returns-16-2',NULL,0.0000,'2026-12-23 21:10:49'),(50,1,'AUTO-invoice_returns-16-1',NULL,0.0000,'2026-12-23 21:10:49'),(54,2,'AUTO-invoice_returns-17-2',NULL,0.0000,'2026-12-24 07:04:34');
/*!40000 ALTER TABLE `item_batches` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `item_categories`
--

DROP TABLE IF EXISTS `item_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `item_categories` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `sort_order` int(10) unsigned NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_item_cat_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `item_categories`
--

LOCK TABLES `item_categories` WRITE;
/*!40000 ALTER TABLE `item_categories` DISABLE KEYS */;
/*!40000 ALTER TABLE `item_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `item_prices`
--

DROP TABLE IF EXISTS `item_prices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `item_prices` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `item_id` int(10) unsigned NOT NULL,
  `price_list_id` int(10) unsigned NOT NULL,
  `price` decimal(18,4) NOT NULL,
  `sale_unit` varchar(30) NOT NULL DEFAULT 'قطعة' COMMENT 'وحدة البيع في هذه الشريحة',
  `units_per_sale` decimal(18,4) NOT NULL DEFAULT 1.0000 COMMENT 'وحدات الأساس داخل وحدة البيع',
  `updated_by` int(10) unsigned DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_item_pricelist` (`item_id`,`price_list_id`),
  KEY `price_list_id` (`price_list_id`),
  KEY `updated_by` (`updated_by`),
  CONSTRAINT `item_prices_ibfk_1` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`) ON DELETE CASCADE,
  CONSTRAINT `item_prices_ibfk_2` FOREIGN KEY (`price_list_id`) REFERENCES `price_lists` (`id`) ON DELETE CASCADE,
  CONSTRAINT `item_prices_ibfk_3` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=46 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `item_prices`
--

LOCK TABLES `item_prices` WRITE;
/*!40000 ALTER TABLE `item_prices` DISABLE KEYS */;
INSERT INTO `item_prices` VALUES (1,1,1,780.0000,'كرتونة',12.0000,NULL,'2026-12-10 00:08:03'),(2,2,1,1160.0000,'كرتونة',8.0000,NULL,'2026-12-10 00:08:03'),(3,3,1,32.0000,'كرتونة',1.0000,NULL,'2026-12-10 00:08:03'),(4,4,1,168.0000,'كرتونة',12.0000,NULL,'2026-12-10 00:08:03'),(5,5,1,624.0000,'كرتونة',12.0000,NULL,'2026-12-10 00:08:03'),(6,6,1,84.0000,'كرتونة',12.0000,NULL,'2026-12-10 00:08:03'),(7,1,2,71.5000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(8,2,2,159.5000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(9,3,2,40.0000,'قطعة',1.0000,1,'2026-11-13 21:06:57'),(10,4,2,15.4000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(11,5,2,57.2000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(12,6,2,7.7000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(13,1,3,61.7500,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(14,2,3,137.7500,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(15,3,3,30.4000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(16,4,3,13.3000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(17,5,3,49.4000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(18,6,3,6.6500,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(19,1,4,68.2500,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(20,2,4,152.2500,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(21,3,4,33.6000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(22,4,4,14.7000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(23,5,4,54.6000,'قطعة',1.0000,NULL,'2026-11-13 21:06:44'),(24,6,4,7.3500,'قطعة',1.0000,NULL,'2026-11-13 21:06:44');
/*!40000 ALTER TABLE `item_prices` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `items`
--

DROP TABLE IF EXISTS `items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `sku` varchar(50) NOT NULL,
  `name` varchar(200) NOT NULL,
  `unit` varchar(30) NOT NULL DEFAULT 'قطعة',
  `package_unit` varchar(30) DEFAULT NULL COMMENT 'وحدة الشراء مثل كرتونة',
  `units_per_package` decimal(18,4) NOT NULL DEFAULT 1.0000 COMMENT 'عدد وحدات الأساس داخل عبوة الشراء',
  `purchase_price` decimal(12,2) NOT NULL DEFAULT 0.00,
  `sale_price` decimal(12,2) NOT NULL DEFAULT 0.00,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `avg_cost` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'متوسط التكلفة المتحرك على مستوى الشركة (FR-026)',
  `tax_code` varchar(30) NOT NULL DEFAULT 'STANDARD',
  `category_id` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sku` (`sku`),
  KEY `fk_items_category` (`category_id`),
  CONSTRAINT `fk_items_category` FOREIGN KEY (`category_id`) REFERENCES `item_categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `items`
--

LOCK TABLES `items` WRITE;
/*!40000 ALTER TABLE `items` DISABLE KEYS */;
INSERT INTO `items` VALUES (1,'SKU-001','زيت عباد الشمس 1 لتر','قطعة','كرتونة',12.0000,780.00,65.00,1,'2026-11-13 21:06:44','2026-12-09 23:49:50',65.0000,'STANDARD',NULL),(2,'SKU-002','أرز أبو كاس 5 كيلو','كيس','كرتونة',8.0000,1160.00,145.00,1,'2026-11-13 21:06:44','2026-12-09 23:49:50',145.0000,'STANDARD',NULL),(3,'SKU-003','سكر ناعم كيلو','كيس',NULL,1.0000,30.00,32.00,1,'2026-11-13 21:06:44','2026-12-09 23:49:50',30.0000,'STANDARD',NULL),(4,'SKU-004','معجون طماطم 400 جم','علبة','كرتونة',12.0000,168.00,14.00,1,'2026-11-13 21:06:44','2026-12-09 23:49:50',14.0000,'STANDARD',NULL),(5,'SKU-005','شاي العروسة 250 جم','علبة','كرتونة',12.0000,624.00,52.00,1,'2026-11-13 21:06:44','2026-12-09 23:49:50',52.0000,'STANDARD',NULL),(6,'SKU-006','مياه معدنية 1.5 لتر','زجاجة','كرتونة',12.0000,84.00,7.00,1,'2026-11-13 21:06:44','2026-12-09 23:49:50',7.0000,'STANDARD',NULL);
/*!40000 ALTER TABLE `items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `journal_entries`
--

DROP TABLE IF EXISTS `journal_entries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `journal_entries` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `entry_no` varchar(30) NOT NULL,
  `entry_date` date NOT NULL,
  `fiscal_year_id` int(10) unsigned NOT NULL,
  `period_id` int(10) unsigned NOT NULL,
  `description` varchar(255) NOT NULL,
  `source_type` varchar(50) NOT NULL,
  `source_id` bigint(20) unsigned NOT NULL,
  `event_type` varchar(30) NOT NULL DEFAULT 'sale',
  `status` enum('posted','reversed') NOT NULL DEFAULT 'posted',
  `reversed_entry_id` bigint(20) unsigned DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `entry_no` (`entry_no`),
  UNIQUE KEY `uq_journal_source` (`source_type`,`source_id`,`event_type`),
  KEY `idx_journal_entry_date` (`entry_date`),
  KEY `idx_journal_period` (`period_id`),
  KEY `fiscal_year_id` (`fiscal_year_id`),
  KEY `reversed_entry_id` (`reversed_entry_id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `journal_entries_ibfk_1` FOREIGN KEY (`fiscal_year_id`) REFERENCES `fiscal_years` (`id`),
  CONSTRAINT `journal_entries_ibfk_2` FOREIGN KEY (`period_id`) REFERENCES `accounting_periods` (`id`),
  CONSTRAINT `journal_entries_ibfk_3` FOREIGN KEY (`reversed_entry_id`) REFERENCES `journal_entries` (`id`),
  CONSTRAINT `journal_entries_ibfk_4` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=84 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `journal_entries`
--

LOCK TABLES `journal_entries` WRITE;
/*!40000 ALTER TABLE `journal_entries` DISABLE KEYS */;
INSERT INTO `journal_entries` VALUES (1,'JE-2026-000001','2026-12-13',1,12,'تسوية جرد 2','settlement',2,'variance','posted',NULL,6,'2026-12-13 16:26:03'),(2,'JE-2026-000002','2026-12-14',1,12,'تأكيد توريد نقدية CR-2026-000003','cash_remittance',3,'remittance','posted',NULL,1,'2026-12-14 10:28:05'),(3,'JE-2026-000003','2026-12-15',1,12,'إذن صرف للمندوب ISS-TEST-298789 (في الطريق)','issue_voucher',7,'transfer','posted',NULL,1,'2026-12-15 12:28:46'),(4,'JE-2026-000004','2026-12-15',1,12,'تصحيح تصنيف: تحويل قيمة إذن الصرف 7 إلى حساب بضاعة في الطريق','issue_voucher',7,'reclass','posted',NULL,1,'2026-12-15 13:08:15'),(5,'JE-2026-000005','2026-12-15',1,12,'إذن صرف ISS-U4-2941611 — بضاعة في الطريق','issue_voucher',8,'transfer','posted',NULL,1,'2026-12-15 13:09:01'),(6,'JE-2026-000006','2026-12-15',1,12,'رفض إذن الصرف ISS-U4-2941611 — إرجاع للمخزن الرئيسي','issue_voucher',8,'reject','posted',NULL,7,'2026-12-15 13:09:01'),(7,'JE-2026-000007','2026-12-15',1,12,'قبول إذن الصرف ISS-TEST-298789 بمخزن المندوب','issue_voucher',7,'receive','posted',NULL,7,'2026-12-15 13:09:01'),(8,'JE-2026-000008','2026-12-15',1,12,'إذن صرف ISS-SMK-3375313 — بضاعة في الطريق','issue_voucher',9,'transfer','posted',NULL,1,'2026-12-15 13:16:15'),(9,'JE-2026-000009','2026-12-15',1,12,'رفض إذن الصرف ISS-SMK-3375313 — إرجاع للمخزن الرئيسي','issue_voucher',9,'reject','posted',NULL,7,'2026-12-15 13:16:15'),(10,'JE-2026-000010','2026-12-15',1,12,'إذن صرف ISS-SMK-3375398 — بضاعة في الطريق','issue_voucher',10,'transfer','posted',NULL,1,'2026-12-15 13:16:15'),(11,'JE-2026-000011','2026-12-15',1,12,'قبول إذن الصرف ISS-SMK-3375398 بمخزن المندوب','issue_voucher',10,'receive','posted',NULL,7,'2026-12-15 13:16:15'),(12,'JE-2026-000012','2026-12-15',1,12,'إذن صرف ISS-SMK-3423121 — بضاعة في الطريق','issue_voucher',11,'transfer','posted',NULL,1,'2026-12-15 13:17:03'),(13,'JE-2026-000013','2026-12-15',1,12,'رفض إذن الصرف ISS-SMK-3423121 — إرجاع للمخزن الرئيسي','issue_voucher',11,'reject','posted',NULL,7,'2026-12-15 13:17:03'),(14,'JE-2026-000014','2026-12-15',1,12,'إذن صرف ISS-SMK-3423202 — بضاعة في الطريق','issue_voucher',12,'transfer','posted',NULL,1,'2026-12-15 13:17:03'),(15,'JE-2026-000015','2026-12-15',1,12,'قبول إذن الصرف ISS-SMK-3423202 بمخزن المندوب','issue_voucher',12,'receive','posted',NULL,7,'2026-12-15 13:17:03'),(16,'JE-2026-000016','2026-12-15',1,12,'إذن صرف ISS-SMK-3550058 — بضاعة في الطريق','issue_voucher',13,'transfer','posted',NULL,1,'2026-12-15 13:19:10'),(17,'JE-2026-000017','2026-12-15',1,12,'رفض إذن الصرف ISS-SMK-3550058 — إرجاع للمخزن الرئيسي','issue_voucher',13,'reject','posted',NULL,7,'2026-12-15 13:19:10'),(18,'JE-2026-000018','2026-12-15',1,12,'إذن صرف ISS-SMK-3550128 — بضاعة في الطريق','issue_voucher',14,'transfer','posted',NULL,1,'2026-12-15 13:19:10'),(19,'JE-2026-000019','2026-12-15',1,12,'قبول إذن الصرف ISS-SMK-3550128 بمخزن المندوب','issue_voucher',14,'receive','posted',NULL,7,'2026-12-15 13:19:10'),(20,'JE-2026-000020','2026-12-15',1,12,'إذن صرف للمندوب ISS-TEST-088276 (في الطريق)','issue_voucher',15,'transfer','posted',NULL,1,'2026-12-15 13:29:15'),(21,'JE-2026-000021','2026-12-15',1,12,'إذن صرف للمندوب ISS-FINAL-407867 (في الطريق)','issue_voucher',16,'transfer','posted',NULL,1,'2026-12-15 13:34:19'),(22,'JE-2026-000022','2026-12-14',1,12,'فاتورة بيع كاش INV-2026-000017 - مينى ماركت النور - المعصرة','invoice',17,'sale','posted',NULL,6,'2026-12-15 18:58:02'),(23,'JE-2026-000023','2026-12-14',1,12,'فاتورة بيع كاش INV-2026-000018 - مينى ماركت النور - المعصرة','invoice',18,'sale','posted',NULL,6,'2026-12-15 18:58:02'),(26,'JE-2026-000024','2026-12-16',1,12,'فاتورة بيع كاش INV-2026-000022 - مينى ماركت النور - المعصرة','invoice',22,'sale','posted',NULL,6,'2026-12-16 21:20:12'),(27,'JE-2026-000025','2026-12-16',1,12,'مرتجع بيع RET-2026-000001','invoice_return',1,'return','posted',NULL,6,'2026-12-16 21:20:12'),(30,'JE-2026-000026','2026-12-18',1,12,'تحويل مخزني TRF-2026-000003','transfer_voucher',5,'transfer','posted',NULL,1,'2026-12-18 22:15:57'),(36,'JE-2026-000027','2026-12-19',1,12,'تحويل مخزني TRF-2026-000004','transfer_voucher',6,'transfer','posted',NULL,1,'2026-12-19 10:01:47'),(37,'JE-2026-000028','2026-12-19',1,12,'إذن صرف معلق بين المخزن والمندوب ISS-2026-000007','issue_voucher',18,'transfer','posted',NULL,1,'2026-12-19 10:03:48'),(38,'JE-2026-000029','2026-12-18',1,12,'فاتورة بيع كاش INV-2026-000024 - بقالة الرحمة - البساتين','invoice',24,'sale','posted',NULL,6,'2026-12-19 16:38:49'),(39,'JE-2026-000030','2026-12-18',1,12,'تحصيل REC-2026-000002','customer_receipt',1,'collection','posted',NULL,6,'2026-12-19 16:38:49'),(40,'JE-2026-000031','2026-12-18',1,12,'مرتجع بيع RET-2026-000002','invoice_return',2,'return','posted',NULL,6,'2026-12-19 16:38:49'),(41,'JE-2026-000032','2026-12-19',1,12,'فاتورة بيع كاش INV-2026-000025 - مينى ماركت النور - المعصرة','invoice',26,'sale','posted',NULL,6,'2026-12-20 15:14:09'),(42,'JE-2026-000033','2026-12-20',1,12,'مرتجع بيع RET-2026-000003','invoice_return',4,'return','posted',NULL,6,'2026-12-20 15:14:09'),(43,'JE-2026-000034','2026-12-20',1,12,'فاتورة بيع كاش INV-2026-000027 - سوبر ماركت السلام - مدينة نصر','invoice',28,'sale','posted',NULL,7,'2026-12-20 20:38:56'),(44,'JE-2026-000035','2026-12-21',1,12,'إذن صرف معلق بين المخزن والمندوب ISS-2026-000008','issue_voucher',19,'transfer','posted',NULL,3,'2026-12-21 23:26:25'),(45,'JE-2026-000036','2026-12-22',1,12,'إذن صرف معلق بين المخزن والمندوب ISS-2026-000009','issue_voucher',20,'transfer','posted',NULL,3,'2026-12-22 00:05:56'),(46,'JE-2026-000037','2026-12-22',1,12,'إذن صرف معلق بين المخزن والمندوب ISS-2026-000010','issue_voucher',21,'transfer','posted',NULL,3,'2026-12-22 00:14:01'),(47,'JE-2026-000038','2026-12-21',1,12,'فاتورة بيع كاش INV-2026-000031 - بقالة الرحمة - البساتين','invoice',32,'sale','posted',NULL,6,'2026-12-22 00:16:28'),(48,'JE-2026-000039','2026-12-21',1,12,'مرتجع بيع RET-2026-000004','invoice_return',5,'return','posted',NULL,6,'2026-12-22 00:16:28'),(49,'JE-2026-000040','2026-12-22',1,12,'فاتورة بيع كاش INV-2026-000032 - سوبر ماركت السلام - مدينة نصر','invoice',33,'sale','posted',NULL,7,'2026-12-22 23:20:47'),(50,'JE-2026-000041','2026-12-22',1,12,'فاتورة بيع كاش INV-2026-000033 - سوبر ماركت السلام - مدينة نصر','invoice',34,'sale','posted',NULL,7,'2026-12-22 23:57:16'),(51,'JE-2026-000042','2026-12-22',1,12,'مرتجع بيع RET-2026-000005','invoice_return',6,'return','posted',NULL,7,'2026-12-22 23:57:16'),(52,'JE-2026-000043','2026-12-22',1,12,'مرتجع بيع RET-2026-000006','invoice_return',7,'return','posted',NULL,7,'2026-12-22 23:57:16'),(53,'JE-2026-000044','2026-12-22',1,12,'فاتورة بيع كاش INV-2026-000034 - سوبر ماركت السلام - مدينة نصر','invoice',35,'sale','posted',NULL,7,'2026-12-23 00:00:06'),(54,'JE-2026-000045','2026-12-22',1,12,'مرتجع بيع RET-2026-000007','invoice_return',8,'return','posted',NULL,7,'2026-12-23 00:00:06'),(55,'JE-2026-000046','2026-12-23',1,12,'فاتورة بيع كاش INV-2026-000035 - سوبر ماركت السلام - مدينة نصر','invoice',37,'sale','posted',NULL,7,'2026-12-23 00:16:15'),(56,'JE-2026-000047','2026-12-23',1,12,'فاتورة بيع كاش INV-2026-000036 - بقالة الخير - النزهة','invoice',39,'sale','posted',NULL,7,'2026-12-23 00:22:22'),(57,'JE-2026-000048','2026-12-23',1,12,'مرتجع بيع RET-2026-000008','invoice_return',9,'return','posted',NULL,7,'2026-12-23 00:22:22'),(58,'JE-2026-000049','2026-12-23',1,12,'فاتورة بيع كاش INV-2026-000037 - بقالة الخير - النزهة','invoice',40,'sale','posted',NULL,7,'2026-12-23 01:06:02'),(59,'JE-2026-000050','2026-12-23',1,12,'مرتجع بيع RET-2026-000009','invoice_return',10,'return','posted',NULL,7,'2026-12-23 01:06:02'),(60,'JE-2026-000051','2026-12-23',1,12,'فاتورة بيع آجل INV-2026-000038 - سوبر ماركت السلام - مدينة نصر','invoice',41,'sale','posted',NULL,7,'2026-12-23 09:08:56'),(61,'JE-2026-000052','2026-12-23',1,12,'تحصيل REC-2026-000003','customer_receipt',3,'collection','posted',NULL,7,'2026-12-23 09:08:56'),(62,'JE-2026-000053','2026-12-23',1,12,'مرتجع بيع RET-2026-000010','invoice_return',11,'return','posted',NULL,7,'2026-12-23 09:08:56'),(63,'JE-2026-000054','2026-12-23',1,12,'فاتورة بيع آجل INV-2026-000039 - بقالة الخير - النزهة','invoice',42,'sale','posted',NULL,7,'2026-12-23 09:11:35'),(64,'JE-2026-000055','2026-12-23',1,12,'فاتورة بيع كاش INV-2026-000041 - سوبر ماركت الأمل - المعادي','invoice',44,'sale','posted',NULL,6,'2026-12-23 13:32:04'),(65,'JE-2026-000056','2026-12-23',1,12,'فاتورة بيع كاش INV-2026-000042 - سوبر ماركت الأمل - المعادي','invoice',45,'sale','posted',NULL,6,'2026-12-23 13:32:04'),(66,'JE-2026-000057','2026-12-23',1,12,'مرتجع بيع RET-2026-000013','invoice_return',14,'return','posted',NULL,6,'2026-12-23 13:32:04'),(67,'JE-2026-000058','2026-12-23',1,12,'مرتجع بيع RET-2026-000014','invoice_return',15,'return','posted',NULL,6,'2026-12-23 13:32:04'),(68,'JE-2026-000059','2026-12-23',1,12,'فاتورة بيع آجل INV-2026-000040 - بقالة الخير - النزهة','invoice',43,'sale','posted',NULL,7,'2026-12-23 21:10:49'),(69,'JE-2026-000060','2026-12-23',1,12,'مرتجع بيع RET-2026-000011','invoice_return',12,'return','posted',NULL,7,'2026-12-23 21:10:49'),(70,'JE-2026-000061','2026-12-23',1,12,'مرتجع بيع RET-2026-000012','invoice_return',13,'return','posted',NULL,7,'2026-12-23 21:10:49'),(71,'JE-2026-000062','2026-12-23',1,12,'مرتجع بيع RET-2026-000015','invoice_return',16,'return','posted',NULL,7,'2026-12-23 21:10:49'),(81,'JE-2026-000063','2026-12-23',1,12,'فاتورة بيع آجل INV-2026-000044 - سوبر ماركت السلام - مدينة نصر','invoice',47,'sale','posted',NULL,7,'2026-12-24 07:04:34'),(82,'JE-2026-000064','2026-12-23',1,12,'تحصيل REC-2026-000004','customer_receipt',4,'collection','posted',NULL,7,'2026-12-24 07:04:34'),(83,'JE-2026-000065','2026-12-23',1,12,'مرتجع بيع RET-2026-000016','invoice_return',17,'return','posted',NULL,7,'2026-12-24 07:04:34');
/*!40000 ALTER TABLE `journal_entries` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `journal_lines`
--

DROP TABLE IF EXISTS `journal_lines`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `journal_lines` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `journal_entry_id` bigint(20) unsigned NOT NULL,
  `line_no` smallint(5) unsigned NOT NULL,
  `account_id` int(10) unsigned NOT NULL,
  `debit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `credit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `party_type` enum('customer','rep_treasury') DEFAULT NULL,
  `party_id` int(10) unsigned DEFAULT NULL,
  `description` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_journal_line_no` (`journal_entry_id`,`line_no`),
  KEY `idx_journal_account` (`account_id`),
  KEY `idx_journal_party` (`party_type`,`party_id`),
  CONSTRAINT `journal_lines_ibfk_1` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`),
  CONSTRAINT `journal_lines_ibfk_2` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`),
  CONSTRAINT `chk_journal_line_amount` CHECK ((`debit` = 0 or `credit` = 0) and `debit` + `credit` > 0)
) ENGINE=InnoDB AUTO_INCREMENT=270 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `journal_lines`
--

LOCK TABLES `journal_lines` WRITE;
/*!40000 ALTER TABLE `journal_lines` DISABLE KEYS */;
INSERT INTO `journal_lines` VALUES (1,1,1,47,1327.8200,0.0000,NULL,NULL,'عجز جرد نقدي'),(2,1,2,18,0.0000,1327.8200,'rep_treasury',2,'عجز جرد نقدي'),(3,2,1,10,1500.0000,0.0000,NULL,NULL,NULL),(4,2,2,18,0.0000,1500.0000,'rep_treasury',2,NULL),(5,3,1,14,650.0000,0.0000,NULL,NULL,NULL),(6,3,2,13,0.0000,650.0000,NULL,NULL,NULL),(7,4,1,52,650.0000,0.0000,NULL,NULL,'بضاعة في الطريق'),(8,4,2,14,0.0000,650.0000,NULL,NULL,'إلغاء التصنيف القديم'),(9,5,1,52,725.0000,0.0000,NULL,NULL,'بضاعة في الطريق'),(10,5,2,13,0.0000,725.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(11,6,1,13,725.0000,0.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(12,6,2,52,0.0000,725.0000,NULL,NULL,'بضاعة في الطريق'),(13,7,1,14,650.0000,0.0000,NULL,NULL,'مخزون مخزن المندوب'),(14,7,2,52,0.0000,650.0000,NULL,NULL,'بضاعة في الطريق'),(15,8,1,52,260.0000,0.0000,NULL,NULL,'بضاعة في الطريق'),(16,8,2,13,0.0000,260.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(17,9,1,13,260.0000,0.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(18,9,2,52,0.0000,260.0000,NULL,NULL,'بضاعة في الطريق'),(19,10,1,52,260.0000,0.0000,NULL,NULL,'بضاعة في الطريق'),(20,10,2,13,0.0000,260.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(21,11,1,14,260.0000,0.0000,NULL,NULL,'مخزون مخزن المندوب'),(22,11,2,52,0.0000,260.0000,NULL,NULL,'بضاعة في الطريق'),(23,12,1,52,260.0000,0.0000,NULL,NULL,'بضاعة في الطريق'),(24,12,2,13,0.0000,260.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(25,13,1,13,260.0000,0.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(26,13,2,52,0.0000,260.0000,NULL,NULL,'بضاعة في الطريق'),(27,14,1,52,260.0000,0.0000,NULL,NULL,'بضاعة في الطريق'),(28,14,2,13,0.0000,260.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(29,15,1,14,260.0000,0.0000,NULL,NULL,'مخزون مخزن المندوب'),(30,15,2,52,0.0000,260.0000,NULL,NULL,'بضاعة في الطريق'),(31,16,1,52,260.0000,0.0000,NULL,NULL,'بضاعة في الطريق'),(32,16,2,13,0.0000,260.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(33,17,1,13,260.0000,0.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(34,17,2,52,0.0000,260.0000,NULL,NULL,'بضاعة في الطريق'),(35,18,1,52,260.0000,0.0000,NULL,NULL,'بضاعة في الطريق'),(36,18,2,13,0.0000,260.0000,NULL,NULL,'مخزون المخزن الرئيسي'),(37,19,1,14,260.0000,0.0000,NULL,NULL,'مخزون مخزن المندوب'),(38,19,2,52,0.0000,260.0000,NULL,NULL,'بضاعة في الطريق'),(39,20,1,14,325.0000,0.0000,NULL,NULL,NULL),(40,20,2,13,0.0000,325.0000,NULL,NULL,NULL),(41,21,1,14,195.0000,0.0000,NULL,NULL,NULL),(42,21,2,13,0.0000,195.0000,NULL,NULL,NULL),(43,22,1,18,1535.0000,0.0000,'rep_treasury',2,'فاتورة بيع كاش INV-2026-000017 - مينى ماركت النور - المعصرة'),(44,22,2,34,0.0000,1535.0000,NULL,NULL,'إيراد مبيعات INV-2026-000017'),(45,22,3,38,1456.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000017'),(46,22,4,14,0.0000,1456.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000017'),(47,23,1,18,2612.5000,0.0000,'rep_treasury',2,'فاتورة بيع كاش INV-2026-000018 - مينى ماركت النور - المعصرة'),(48,23,2,37,137.5000,0.0000,NULL,NULL,'خصم مبيعات INV-2026-000018'),(49,23,3,34,0.0000,2750.0000,NULL,NULL,'إيراد مبيعات INV-2026-000018'),(50,23,4,38,2500.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000018'),(51,23,5,14,0.0000,2500.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000018'),(62,26,1,18,750.5190,0.0000,'rep_treasury',2,'فاتورة بيع كاش INV-2026-000022 - مينى ماركت النور - المعصرة'),(63,26,2,37,34.6500,0.0000,NULL,NULL,'خصم مبيعات INV-2026-000022'),(64,26,3,34,0.0000,693.0000,NULL,NULL,'إيراد مبيعات INV-2026-000022'),(65,26,4,24,0.0000,92.1690,NULL,NULL,'ضريبة مخرجات INV-2026-000022'),(66,26,5,38,630.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000022'),(67,26,6,14,0.0000,630.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000022'),(68,27,1,35,151.5233,0.0000,NULL,NULL,'مردودات بيع RET-2026-000001'),(69,27,2,24,21.2132,0.0000,NULL,NULL,'عكس ضريبة مخرجات RET-2026-000001'),(70,27,3,18,0.0000,172.7365,'rep_treasury',2,NULL),(71,27,4,14,145.0000,0.0000,NULL,NULL,NULL),(72,27,5,38,0.0000,145.0000,NULL,NULL,NULL),(77,30,1,14,870.0000,0.0000,NULL,NULL,NULL),(78,30,2,13,0.0000,870.0000,NULL,NULL,NULL),(89,36,1,14,580.0000,0.0000,NULL,NULL,NULL),(90,36,2,13,0.0000,580.0000,NULL,NULL,NULL),(91,37,1,14,3940.0000,0.0000,NULL,NULL,NULL),(92,37,2,13,0.0000,3940.0000,NULL,NULL,NULL),(93,38,1,18,16980.0000,0.0000,'rep_treasury',2,'فاتورة بيع كاش INV-2026-000024 - بقالة الرحمة - البساتين'),(94,38,2,34,0.0000,16980.0000,NULL,NULL,'إيراد مبيعات INV-2026-000024'),(95,38,3,38,16940.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000024'),(96,38,4,14,0.0000,16940.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000024'),(97,39,1,18,195.0000,0.0000,'rep_treasury',2,NULL),(98,39,2,12,0.0000,195.0000,'customer',2,NULL),(99,40,1,35,2320.0000,0.0000,NULL,NULL,'مردودات بيع RET-2026-000002'),(100,40,2,18,0.0000,2320.0000,'rep_treasury',2,NULL),(101,40,3,14,2320.0000,0.0000,NULL,NULL,NULL),(102,40,4,38,0.0000,2320.0000,NULL,NULL,NULL),(103,41,1,18,3888.3500,0.0000,'rep_treasury',2,'فاتورة بيع كاش INV-2026-000025 - مينى ماركت النور - المعصرة'),(104,41,2,37,204.6500,0.0000,NULL,NULL,'خصم مبيعات INV-2026-000025'),(105,41,3,34,0.0000,4093.0000,NULL,NULL,'إيراد مبيعات INV-2026-000025'),(106,41,4,38,3600.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000025'),(107,41,5,14,0.0000,3600.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000025'),(108,42,1,35,303.0500,0.0000,NULL,NULL,'مردودات بيع RET-2026-000003'),(109,42,2,18,0.0000,303.0500,'rep_treasury',2,NULL),(110,42,3,14,290.0000,0.0000,NULL,NULL,NULL),(111,42,4,38,0.0000,290.0000,NULL,NULL,NULL),(112,43,1,18,914.7600,0.0000,'rep_treasury',3,'فاتورة بيع كاش INV-2026-000027 - سوبر ماركت السلام - مدينة نصر'),(113,43,2,37,101.6400,0.0000,NULL,NULL,'خصم مبيعات INV-2026-000027'),(114,43,3,34,0.0000,1016.4000,NULL,NULL,'إيراد مبيعات INV-2026-000027'),(115,43,4,38,960.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000027'),(116,43,5,14,0.0000,960.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000027'),(117,44,1,14,4299.7000,0.0000,NULL,NULL,NULL),(118,44,2,13,0.0000,4299.7000,NULL,NULL,NULL),(119,45,1,14,4200.0000,0.0000,NULL,NULL,NULL),(120,45,2,13,0.0000,4200.0000,NULL,NULL,NULL),(121,46,1,14,3330.0000,0.0000,NULL,NULL,NULL),(122,46,2,13,0.0000,3330.0000,NULL,NULL,NULL),(123,47,1,18,5480.0000,0.0000,'rep_treasury',2,'فاتورة بيع كاش INV-2026-000031 - بقالة الرحمة - البساتين'),(124,47,2,34,0.0000,5480.0000,NULL,NULL,'إيراد مبيعات INV-2026-000031'),(125,47,3,38,6054.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000031'),(126,47,4,14,0.0000,6054.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000031'),(127,48,1,35,1560.0000,0.0000,NULL,NULL,'مردودات بيع RET-2026-000004'),(128,48,2,18,0.0000,1560.0000,'rep_treasury',2,NULL),(129,48,3,14,1560.0000,0.0000,NULL,NULL,NULL),(130,48,4,38,0.0000,1560.0000,NULL,NULL,NULL),(131,49,1,18,1235.1100,0.0000,'rep_treasury',3,'فاتورة بيع كاش INV-2026-000032 - سوبر ماركت السلام - مدينة نصر'),(132,49,2,37,137.2400,0.0000,NULL,NULL,'خصم مبيعات INV-2026-000032'),(133,49,3,34,0.0000,1372.3500,NULL,NULL,'إيراد مبيعات INV-2026-000032'),(134,49,4,38,1295.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000032'),(135,49,5,14,0.0000,1295.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000032'),(136,50,1,18,3345.3000,0.0000,'rep_treasury',3,'فاتورة بيع كاش INV-2026-000033 - سوبر ماركت السلام - مدينة نصر'),(137,50,2,37,371.7000,0.0000,NULL,NULL,'خصم مبيعات INV-2026-000033'),(138,50,3,34,0.0000,3717.0000,NULL,NULL,'إيراد مبيعات INV-2026-000033'),(139,50,4,38,3450.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000033'),(140,50,5,14,0.0000,3450.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000033'),(141,51,1,35,122.8500,0.0000,NULL,NULL,'مردودات بيع RET-2026-000005'),(142,51,2,18,0.0000,122.8500,'rep_treasury',3,NULL),(143,51,3,14,130.0000,0.0000,NULL,NULL,NULL),(144,51,4,38,0.0000,130.0000,NULL,NULL,NULL),(145,52,1,35,60.4800,0.0000,NULL,NULL,'مردودات بيع RET-2026-000006'),(146,52,2,18,0.0000,60.4800,'rep_treasury',3,NULL),(147,52,3,14,60.0000,0.0000,NULL,NULL,NULL),(148,52,4,38,0.0000,60.0000,NULL,NULL,NULL),(149,53,1,18,192.7800,0.0000,'rep_treasury',3,'فاتورة بيع كاش INV-2026-000034 - سوبر ماركت السلام - مدينة نصر'),(150,53,2,37,21.4200,0.0000,NULL,NULL,'خصم مبيعات INV-2026-000034'),(151,53,3,34,0.0000,214.2000,NULL,NULL,'إيراد مبيعات INV-2026-000034'),(152,53,4,38,200.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000034'),(153,53,5,14,0.0000,200.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000034'),(154,54,1,35,274.0500,0.0000,NULL,NULL,'مردودات بيع RET-2026-000007'),(155,54,2,18,0.0000,274.0500,'rep_treasury',3,NULL),(156,54,3,14,290.0000,0.0000,NULL,NULL,NULL),(157,54,4,38,0.0000,290.0000,NULL,NULL,NULL),(158,55,1,18,2050.6500,0.0000,'rep_treasury',3,'فاتورة بيع كاش INV-2026-000035 - سوبر ماركت السلام - مدينة نصر'),(159,55,2,37,227.8500,0.0000,NULL,NULL,'خصم مبيعات INV-2026-000035'),(160,55,3,34,0.0000,2278.5000,NULL,NULL,'إيراد مبيعات INV-2026-000035'),(161,55,4,38,2170.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000035'),(162,55,5,14,0.0000,2170.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000035'),(163,56,1,18,412.3000,0.0000,'rep_treasury',3,'فاتورة بيع كاش INV-2026-000036 - بقالة الخير - النزهة'),(164,56,2,34,0.0000,412.3000,NULL,NULL,'إيراد مبيعات INV-2026-000036'),(165,56,3,38,434.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000036'),(166,56,4,14,0.0000,434.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000036'),(167,57,1,35,275.5000,0.0000,NULL,NULL,'مردودات بيع RET-2026-000008'),(168,57,2,18,0.0000,275.5000,'rep_treasury',3,NULL),(169,57,3,14,290.0000,0.0000,NULL,NULL,NULL),(170,57,4,38,0.0000,290.0000,NULL,NULL,NULL),(171,58,1,18,2061.5000,0.0000,'rep_treasury',3,'فاتورة بيع كاش INV-2026-000037 - بقالة الخير - النزهة'),(172,58,2,34,0.0000,2061.5000,NULL,NULL,'إيراد مبيعات INV-2026-000037'),(173,58,3,38,2170.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000037'),(174,58,4,14,0.0000,2170.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000037'),(175,59,1,35,123.5000,0.0000,NULL,NULL,'مردودات بيع RET-2026-000009'),(176,59,2,18,0.0000,123.5000,'rep_treasury',3,NULL),(177,59,3,14,130.0000,0.0000,NULL,NULL,NULL),(178,59,4,38,0.0000,130.0000,NULL,NULL,NULL),(179,60,1,12,410.1300,0.0000,'customer',4,'فاتورة بيع آجل INV-2026-000038 - سوبر ماركت السلام - مدينة نصر'),(180,60,2,37,45.5700,0.0000,NULL,NULL,'خصم مبيعات INV-2026-000038'),(181,60,3,34,0.0000,455.7000,NULL,NULL,'إيراد مبيعات INV-2026-000038'),(182,60,4,38,434.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000038'),(183,60,5,14,0.0000,434.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000038'),(184,61,1,18,410.0000,0.0000,'rep_treasury',3,NULL),(185,61,2,12,0.0000,410.0000,'customer',4,NULL),(186,62,1,35,200.0000,0.0000,NULL,NULL,'مردودات بيع RET-2026-000010'),(187,62,2,12,0.0000,200.0000,'customer',4,NULL),(188,62,3,14,100.0000,0.0000,NULL,NULL,NULL),(189,62,4,38,0.0000,100.0000,NULL,NULL,NULL),(190,63,1,12,618.4500,0.0000,'customer',5,'فاتورة بيع آجل INV-2026-000039 - بقالة الخير - النزهة'),(191,63,2,34,0.0000,618.4500,NULL,NULL,'إيراد مبيعات INV-2026-000039'),(192,63,3,38,651.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000039'),(193,63,4,14,0.0000,651.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000039'),(194,64,1,18,1560.0000,0.0000,'rep_treasury',2,'فاتورة بيع كاش INV-2026-000041 - سوبر ماركت الأمل - المعادي'),(195,64,2,34,0.0000,1560.0000,NULL,NULL,'إيراد مبيعات INV-2026-000041'),(196,64,3,38,1560.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000041'),(197,64,4,14,0.0000,1560.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000041'),(198,65,1,18,780.0000,0.0000,'rep_treasury',2,'فاتورة بيع كاش INV-2026-000042 - سوبر ماركت الأمل - المعادي'),(199,65,2,34,0.0000,780.0000,NULL,NULL,'إيراد مبيعات INV-2026-000042'),(200,65,3,38,780.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000042'),(201,65,4,14,0.0000,780.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000042'),(202,66,1,35,780.0000,0.0000,NULL,NULL,'مردودات بيع RET-2026-000013'),(203,66,2,18,0.0000,780.0000,'rep_treasury',2,NULL),(204,66,3,14,780.0000,0.0000,NULL,NULL,NULL),(205,66,4,38,0.0000,780.0000,NULL,NULL,NULL),(206,67,1,35,780.0000,0.0000,NULL,NULL,'مردودات بيع RET-2026-000014'),(207,67,2,18,0.0000,780.0000,'rep_treasury',2,NULL),(208,67,3,14,780.0000,0.0000,NULL,NULL,NULL),(209,67,4,38,0.0000,780.0000,NULL,NULL,NULL),(210,68,1,12,1539.9500,0.0000,'customer',5,'فاتورة بيع آجل INV-2026-000040 - بقالة الخير - النزهة'),(211,68,2,34,0.0000,1539.9500,NULL,NULL,'إيراد مبيعات INV-2026-000040'),(212,68,3,38,1621.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000040'),(213,68,4,14,0.0000,1621.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000040'),(214,69,1,35,275.5000,0.0000,NULL,NULL,'مردودات بيع RET-2026-000011'),(215,69,2,12,0.0000,275.5000,'customer',5,NULL),(216,69,3,14,290.0000,0.0000,NULL,NULL,NULL),(217,69,4,38,0.0000,290.0000,NULL,NULL,NULL),(218,70,1,35,123.5000,0.0000,NULL,NULL,'مردودات بيع RET-2026-000012'),(219,70,2,12,0.0000,123.5000,'customer',5,NULL),(220,70,3,14,130.0000,0.0000,NULL,NULL,NULL),(221,70,4,38,0.0000,130.0000,NULL,NULL,NULL),(222,71,1,35,399.0000,0.0000,NULL,NULL,'مردودات بيع RET-2026-000015'),(223,71,2,12,0.0000,399.0000,'customer',5,NULL),(224,71,3,14,420.0000,0.0000,NULL,NULL,NULL),(225,71,4,38,0.0000,420.0000,NULL,NULL,NULL),(259,81,1,12,1937.2500,0.0000,'customer',4,'فاتورة بيع آجل INV-2026-000044 - سوبر ماركت السلام - مدينة نصر'),(260,81,2,37,215.2500,0.0000,NULL,NULL,'خصم مبيعات INV-2026-000044'),(261,81,3,34,0.0000,2152.5000,NULL,NULL,'إيراد مبيعات INV-2026-000044'),(262,81,4,38,2040.0000,0.0000,NULL,NULL,'تكلفة مبيعات INV-2026-000044'),(263,81,5,14,0.0000,2040.0000,NULL,NULL,'صرف مخزون مندوب INV-2026-000044'),(264,82,1,18,1663.3300,0.0000,'rep_treasury',3,NULL),(265,82,2,12,0.0000,1663.3300,'customer',4,NULL),(266,83,1,35,274.0500,0.0000,NULL,NULL,'مردودات بيع RET-2026-000016'),(267,83,2,12,0.0000,274.0500,'customer',4,NULL),(268,83,3,14,290.0000,0.0000,NULL,NULL,NULL),(269,83,4,38,0.0000,290.0000,NULL,NULL,NULL);
/*!40000 ALTER TABLE `journal_lines` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `login_attempts`
--

DROP TABLE IF EXISTS `login_attempts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `login_attempts` (
  `attempt_key` char(64) NOT NULL,
  `window_started_at` datetime NOT NULL,
  `attempt_count` int(10) unsigned NOT NULL DEFAULT 0,
  `expires_at` datetime NOT NULL,
  PRIMARY KEY (`attempt_key`),
  KEY `idx_login_attempts_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `login_attempts`
--

LOCK TABLES `login_attempts` WRITE;
/*!40000 ALTER TABLE `login_attempts` DISABLE KEYS */;
INSERT INTO `login_attempts` VALUES ('376419397937ac5df9ac50476102385e196a7995e8c4ad7cb3d57f4e39afbaa4','2026-12-22 17:02:18',1,'2026-12-22 17:17:18'),('4556db2df5b282c5e964636a7b237a6f8a7de1c32b8f454d48dcdd74659cd686','2026-12-24 06:34:47',1,'2026-12-24 06:49:47'),('4cbf8e0d91191e2fff4102e15b7155cb4648d347c407cf7632bb224556b835a4','2026-12-23 08:13:04',1,'2026-12-23 08:28:04'),('5916c8a2a371a99004ec061cb22db151669b215433a73d14b69ed2ee0009de35','2026-12-23 00:11:22',1,'2026-12-23 00:26:22'),('7d9a6337a0bff762938cfed268e6de3fbfb3f92811047be4d891cb0a7e4921f0','2026-12-24 07:09:57',1,'2026-12-24 07:24:57'),('8abe80424e27c7157020207906eb99759c7a0898ce34941cd704e97e36da3601','2026-12-22 18:44:12',1,'2026-12-22 18:59:12'),('9252e69b4917e4a1ba0be005f1868df8f08b5fb5444a0a155048f6339cf3a06c','2026-12-23 13:30:17',2,'2026-12-23 13:45:17'),('a2447e79e160c404858c99c9ea89a1affdb60f9a6a9e3fe1bea4d9e1dcf406fb','2026-12-24 07:37:30',2,'2026-12-24 07:52:30'),('a3853fc124b7f0db17f1948742455f331fce1cc4b0e9deec2d9d972e9eac7e87','2026-12-24 09:15:50',1,'2026-12-24 09:30:50'),('b4c5c9ee7a7c159f442fe023d1ceba476145363cd93c7b2dcf7f883100759087','2026-12-23 08:20:23',1,'2026-12-23 08:35:23'),('f4d2af4b7d09a5d86546ed915af5481cbc0660efa6f81cddaae31d7d7dbefe64','2026-12-22 15:27:42',1,'2026-12-22 15:42:42');
/*!40000 ALTER TABLE `login_attempts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `manual_journal_docs`
--

DROP TABLE IF EXISTS `manual_journal_docs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `manual_journal_docs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `doc_no` varchar(30) NOT NULL,
  `entry_date` date NOT NULL,
  `description` varchar(255) NOT NULL,
  `status` enum('posted','cancelled') NOT NULL DEFAULT 'posted',
  `journal_entry_id` bigint(20) unsigned DEFAULT NULL,
  `created_by` int(10) unsigned NOT NULL,
  `cancelled_by` int(10) unsigned DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `cancel_reason` varchar(255) DEFAULT NULL,
  `client_uuid` char(36) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `doc_no` (`doc_no`),
  UNIQUE KEY `uq_mjd_client_uuid` (`client_uuid`),
  KEY `idx_mjd_date` (`entry_date`),
  KEY `fk_mjd_journal` (`journal_entry_id`),
  KEY `fk_mjd_created_by` (`created_by`),
  CONSTRAINT `fk_mjd_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_mjd_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `manual_journal_docs`
--

LOCK TABLES `manual_journal_docs` WRITE;
/*!40000 ALTER TABLE `manual_journal_docs` DISABLE KEYS */;
/*!40000 ALTER TABLE `manual_journal_docs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `type` varchar(40) NOT NULL,
  `entity_type` varchar(60) NOT NULL,
  `entity_id` bigint(20) unsigned NOT NULL,
  `title` varchar(255) NOT NULL,
  `body` text DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `read_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_notif_user_read` (`user_id`,`is_read`),
  KEY `idx_notif_entity` (`entity_type`,`entity_id`),
  CONSTRAINT `notifications_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=72 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notifications`
--

LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
INSERT INTO `notifications` VALUES (1,7,'issue_voucher_in_transit','issue_voucher',7,'إذن صرف في الطريق: ISS-TEST-298789','هناك إذن صرف جديد في طريقك للموافقة أو الرفض. عدد الأصناف: 1.',0,NULL,'2026-12-15 12:28:46'),(4,7,'issue_voucher_in_transit','issue_voucher',8,'إذن صرف في الطريق: ISS-U4-2941611','هناك إذن صرف جديد في طريقك للموافقة أو الرفض. عدد الأصناف: 1.',0,NULL,'2026-12-15 13:09:01'),(5,1,'issue_voucher_rejected','issue_voucher',8,'تم رفض إذن الصرف: ISS-U4-2941611','رفض المندوب 2 الإذن. السبب: الصنف 2: الكمية الموجودة 4 بدل 5. الأصناف: أرز أبو كاس 5 كيلو (5).',0,NULL,'2026-12-15 13:09:01'),(6,2,'issue_voucher_rejected','issue_voucher',8,'تم رفض إذن الصرف: ISS-U4-2941611','رفض المندوب 2 الإذن. السبب: الصنف 2: الكمية الموجودة 4 بدل 5. الأصناف: أرز أبو كاس 5 كيلو (5).',0,NULL,'2026-12-15 13:09:01'),(7,4,'issue_voucher_rejected','issue_voucher',8,'تم رفض إذن الصرف: ISS-U4-2941611','رفض المندوب 2 الإذن. السبب: الصنف 2: الكمية الموجودة 4 بدل 5. الأصناف: أرز أبو كاس 5 كيلو (5).',0,NULL,'2026-12-15 13:09:01'),(8,1,'issue_voucher_received','issue_voucher',7,'تم قبول إذن الصرف: ISS-TEST-298789','المندوب 2 قبل البضاعة في إذن الصرف ISS-TEST-298789.',0,NULL,'2026-12-15 13:09:01'),(9,2,'issue_voucher_received','issue_voucher',7,'تم قبول إذن الصرف: ISS-TEST-298789','المندوب 2 قبل البضاعة في إذن الصرف ISS-TEST-298789.',0,NULL,'2026-12-15 13:09:01'),(10,4,'issue_voucher_received','issue_voucher',7,'تم قبول إذن الصرف: ISS-TEST-298789','المندوب 2 قبل البضاعة في إذن الصرف ISS-TEST-298789.',0,NULL,'2026-12-15 13:09:01'),(11,7,'rep_transfer_incoming','rep_transfer',1,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000001','كود التحويل: 027727\nالأصناف: زيت عباد الشمس 1 لتر (10)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:14:14'),(12,7,'rep_transfer_completed','rep_transfer',1,'تم إتمام التحويل الوارد: RTR-2026-000001','البضاعة دخلت مخزنك بعد التحقق من الكود.',0,NULL,'2026-12-15 13:14:15'),(13,7,'rep_transfer_incoming','rep_transfer',2,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000002','كود التحويل: 871381\nالأصناف: زيت عباد الشمس 1 لتر (3)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:14:15'),(14,7,'rep_transfer_cancelled','rep_transfer',2,'تم إلغاء التحويل الوارد: RTR-2026-000002','ألغى المندوب المرسل الإشعار، والكود لم يعد صالحًا.',0,NULL,'2026-12-15 13:14:15'),(15,7,'rep_transfer_incoming','rep_transfer',3,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000003','كود التحويل: 955191\nالأصناف: زيت عباد الشمس 1 لتر (1)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:14:15'),(16,7,'rep_transfer_cancelled','rep_transfer',3,'تم إلغاء التحويل الوارد: RTR-2026-000003','ألغى المندوب المرسل الإشعار، والكود لم يعد صالحًا.',0,NULL,'2026-12-15 13:14:15'),(17,7,'issue_voucher_in_transit','issue_voucher',9,'إذن صرف في الطريق: ISS-SMK-3375313','هناك إذن صرف جديد في طريقك للموافقة أو الرفض. عدد الأصناف: 1.',0,NULL,'2026-12-15 13:16:15'),(18,1,'issue_voucher_rejected','issue_voucher',9,'تم رفض إذن الصرف: ISS-SMK-3375313','رفض المندوب 2 الإذن. السبب: الصنف ناقص كمية واحدة. الأصناف: زيت عباد الشمس 1 لتر (4).',0,NULL,'2026-12-15 13:16:15'),(19,2,'issue_voucher_rejected','issue_voucher',9,'تم رفض إذن الصرف: ISS-SMK-3375313','رفض المندوب 2 الإذن. السبب: الصنف ناقص كمية واحدة. الأصناف: زيت عباد الشمس 1 لتر (4).',0,NULL,'2026-12-15 13:16:15'),(20,4,'issue_voucher_rejected','issue_voucher',9,'تم رفض إذن الصرف: ISS-SMK-3375313','رفض المندوب 2 الإذن. السبب: الصنف ناقص كمية واحدة. الأصناف: زيت عباد الشمس 1 لتر (4).',0,NULL,'2026-12-15 13:16:15'),(21,7,'issue_voucher_in_transit','issue_voucher',10,'إذن صرف في الطريق: ISS-SMK-3375398','هناك إذن صرف جديد في طريقك للموافقة أو الرفض. عدد الأصناف: 1.',0,NULL,'2026-12-15 13:16:15'),(22,1,'issue_voucher_received','issue_voucher',10,'تم قبول إذن الصرف: ISS-SMK-3375398','المندوب 2 قبل البضاعة في إذن الصرف ISS-SMK-3375398.',0,NULL,'2026-12-15 13:16:15'),(23,2,'issue_voucher_received','issue_voucher',10,'تم قبول إذن الصرف: ISS-SMK-3375398','المندوب 2 قبل البضاعة في إذن الصرف ISS-SMK-3375398.',0,NULL,'2026-12-15 13:16:15'),(24,4,'issue_voucher_received','issue_voucher',10,'تم قبول إذن الصرف: ISS-SMK-3375398','المندوب 2 قبل البضاعة في إذن الصرف ISS-SMK-3375398.',0,NULL,'2026-12-15 13:16:15'),(25,7,'issue_voucher_in_transit','issue_voucher',11,'إذن صرف في الطريق: ISS-SMK-3423121','هناك إذن صرف جديد في طريقك للموافقة أو الرفض. عدد الأصناف: 1.',0,NULL,'2026-12-15 13:17:03'),(26,1,'issue_voucher_rejected','issue_voucher',11,'تم رفض إذن الصرف: ISS-SMK-3423121','رفض المندوب 2 الإذن. السبب: الصنف ناقص كمية واحدة. الأصناف: زيت عباد الشمس 1 لتر (4).',0,NULL,'2026-12-15 13:17:03'),(27,2,'issue_voucher_rejected','issue_voucher',11,'تم رفض إذن الصرف: ISS-SMK-3423121','رفض المندوب 2 الإذن. السبب: الصنف ناقص كمية واحدة. الأصناف: زيت عباد الشمس 1 لتر (4).',0,NULL,'2026-12-15 13:17:03'),(28,4,'issue_voucher_rejected','issue_voucher',11,'تم رفض إذن الصرف: ISS-SMK-3423121','رفض المندوب 2 الإذن. السبب: الصنف ناقص كمية واحدة. الأصناف: زيت عباد الشمس 1 لتر (4).',0,NULL,'2026-12-15 13:17:03'),(29,7,'issue_voucher_in_transit','issue_voucher',12,'إذن صرف في الطريق: ISS-SMK-3423202','هناك إذن صرف جديد في طريقك للموافقة أو الرفض. عدد الأصناف: 1.',0,NULL,'2026-12-15 13:17:03'),(30,1,'issue_voucher_received','issue_voucher',12,'تم قبول إذن الصرف: ISS-SMK-3423202','المندوب 2 قبل البضاعة في إذن الصرف ISS-SMK-3423202.',0,NULL,'2026-12-15 13:17:03'),(31,2,'issue_voucher_received','issue_voucher',12,'تم قبول إذن الصرف: ISS-SMK-3423202','المندوب 2 قبل البضاعة في إذن الصرف ISS-SMK-3423202.',0,NULL,'2026-12-15 13:17:03'),(32,4,'issue_voucher_received','issue_voucher',12,'تم قبول إذن الصرف: ISS-SMK-3423202','المندوب 2 قبل البضاعة في إذن الصرف ISS-SMK-3423202.',0,NULL,'2026-12-15 13:17:03'),(33,7,'rep_transfer_incoming','rep_transfer',4,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000004','كود التحويل: 185593\nالأصناف: زيت عباد الشمس 1 لتر (10)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:17:23'),(34,7,'rep_transfer_completed','rep_transfer',4,'تم إتمام التحويل الوارد: RTR-2026-000004','البضاعة دخلت مخزنك بعد التحقق من الكود.',0,NULL,'2026-12-15 13:17:23'),(35,7,'rep_transfer_incoming','rep_transfer',5,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000005','كود التحويل: 311499\nالأصناف: زيت عباد الشمس 1 لتر (3)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:17:23'),(36,7,'rep_transfer_cancelled','rep_transfer',5,'تم إلغاء التحويل الوارد: RTR-2026-000005','ألغى المندوب المرسل الإشعار، والكود لم يعد صالحًا.',0,NULL,'2026-12-15 13:17:23'),(37,7,'rep_transfer_incoming','rep_transfer',6,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000006','كود التحويل: 981945\nالأصناف: زيت عباد الشمس 1 لتر (1)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:17:23'),(38,7,'rep_transfer_cancelled','rep_transfer',6,'تم إلغاء التحويل الوارد: RTR-2026-000006','ألغى المندوب المرسل الإشعار، والكود لم يعد صالحًا.',0,NULL,'2026-12-15 13:17:23'),(39,7,'rep_transfer_incoming','rep_transfer',7,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000007','كود التحويل: 235289\nالأصناف: زيت عباد الشمس 1 لتر (10)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:17:35'),(40,7,'rep_transfer_completed','rep_transfer',7,'تم إتمام التحويل الوارد: RTR-2026-000007','البضاعة دخلت مخزنك بعد التحقق من الكود.',0,NULL,'2026-12-15 13:17:35'),(41,7,'rep_transfer_incoming','rep_transfer',8,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000008','كود التحويل: 400287\nالأصناف: زيت عباد الشمس 1 لتر (3)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:17:35'),(42,7,'rep_transfer_cancelled','rep_transfer',8,'تم إلغاء التحويل الوارد: RTR-2026-000008','ألغى المندوب المرسل الإشعار، والكود لم يعد صالحًا.',0,NULL,'2026-12-15 13:17:35'),(43,7,'rep_transfer_incoming','rep_transfer',9,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000009','كود التحويل: 529597\nالأصناف: زيت عباد الشمس 1 لتر (1)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:17:35'),(44,7,'rep_transfer_cancelled','rep_transfer',9,'تم إلغاء التحويل الوارد: RTR-2026-000009','ألغى المندوب المرسل الإشعار، والكود لم يعد صالحًا.',0,NULL,'2026-12-15 13:17:35'),(45,7,'rep_transfer_incoming','rep_transfer',10,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000010','كود التحويل: 947875\nالأصناف: زيت عباد الشمس 1 لتر (10)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:19:09'),(46,7,'rep_transfer_completed','rep_transfer',10,'تم إتمام التحويل الوارد: RTR-2026-000010','البضاعة دخلت مخزنك بعد التحقق من الكود.',0,NULL,'2026-12-15 13:19:09'),(47,7,'rep_transfer_incoming','rep_transfer',11,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000011','كود التحويل: 367120\nالأصناف: زيت عباد الشمس 1 لتر (3)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:19:09'),(48,7,'rep_transfer_cancelled','rep_transfer',11,'تم إلغاء التحويل الوارد: RTR-2026-000011','ألغى المندوب المرسل الإشعار، والكود لم يعد صالحًا.',0,NULL,'2026-12-15 13:19:09'),(49,7,'rep_transfer_incoming','rep_transfer',12,'إشعار تحويل وارد من سيد أحمد - مندوب: RTR-2026-000012','كود التحويل: 265428\nالأصناف: زيت عباد الشمس 1 لتر (1)\nسلّم الكود للمندوب المرسل لإتمام التحويل.',0,NULL,'2026-12-15 13:19:09'),(50,7,'rep_transfer_cancelled','rep_transfer',12,'تم إلغاء التحويل الوارد: RTR-2026-000012','ألغى المندوب المرسل الإشعار، والكود لم يعد صالحًا.',0,NULL,'2026-12-15 13:19:09'),(51,7,'issue_voucher_in_transit','issue_voucher',13,'إذن صرف في الطريق: ISS-SMK-3550058','هناك إذن صرف جديد في طريقك للموافقة أو الرفض. عدد الأصناف: 1.',0,NULL,'2026-12-15 13:19:10'),(52,1,'issue_voucher_rejected','issue_voucher',13,'تم رفض إذن الصرف: ISS-SMK-3550058','رفض المندوب 2 الإذن. السبب: الصنف ناقص كمية واحدة. الأصناف: زيت عباد الشمس 1 لتر (4).',0,NULL,'2026-12-15 13:19:10'),(53,2,'issue_voucher_rejected','issue_voucher',13,'تم رفض إذن الصرف: ISS-SMK-3550058','رفض المندوب 2 الإذن. السبب: الصنف ناقص كمية واحدة. الأصناف: زيت عباد الشمس 1 لتر (4).',0,NULL,'2026-12-15 13:19:10'),(54,4,'issue_voucher_rejected','issue_voucher',13,'تم رفض إذن الصرف: ISS-SMK-3550058','رفض المندوب 2 الإذن. السبب: الصنف ناقص كمية واحدة. الأصناف: زيت عباد الشمس 1 لتر (4).',0,NULL,'2026-12-15 13:19:10'),(55,7,'issue_voucher_in_transit','issue_voucher',14,'إذن صرف في الطريق: ISS-SMK-3550128','هناك إذن صرف جديد في طريقك للموافقة أو الرفض. عدد الأصناف: 1.',0,NULL,'2026-12-15 13:19:10'),(56,1,'issue_voucher_received','issue_voucher',14,'تم قبول إذن الصرف: ISS-SMK-3550128','المندوب 2 قبل البضاعة في إذن الصرف ISS-SMK-3550128.',0,NULL,'2026-12-15 13:19:10'),(57,2,'issue_voucher_received','issue_voucher',14,'تم قبول إذن الصرف: ISS-SMK-3550128','المندوب 2 قبل البضاعة في إذن الصرف ISS-SMK-3550128.',0,NULL,'2026-12-15 13:19:10'),(58,4,'issue_voucher_received','issue_voucher',14,'تم قبول إذن الصرف: ISS-SMK-3550128','المندوب 2 قبل البضاعة في إذن الصرف ISS-SMK-3550128.',0,NULL,'2026-12-15 13:19:10'),(59,7,'issue_voucher_in_transit','issue_voucher',15,'إذن صرف في الطريق: ISS-TEST-088276','هناك إذن صرف جديد في طريقك للموافقة أو الرفض. عدد الأصناف: 1.',0,NULL,'2026-12-15 13:29:15'),(62,7,'issue_voucher_in_transit','issue_voucher',16,'إذن صرف في الطريق: ISS-FINAL-407867','هناك إذن صرف جديد في طريقك للموافقة أو الرفض. عدد الأصناف: 1.',0,NULL,'2026-12-15 13:34:19'),(63,6,'issue_voucher_in_transit','issue_voucher',18,'إذن صرف معلق بين المخزن والمندوب: ISS-2026-000007','هناك إذن صرف جديد بانتظار قبولك أو رفضك. عدد الأصناف: 3.',0,NULL,'2026-12-19 10:03:48'),(64,6,'voucher_create','issue_voucher',19,'إذن صرف معلق بين المخزن والمندوب: ISS-2026-000008','هناك إذن صرف جديد بانتظار قبولك أو رفضك. عدد الأصناف: 3.',0,NULL,'2026-12-21 23:26:25'),(65,6,'voucher_create','issue_voucher',20,'إذن صرف معلق بين المخزن والمندوب: ISS-2026-000009','هناك إذن صرف جديد بانتظار قبولك أو رفضك. عدد الأصناف: 2.',0,NULL,'2026-12-22 00:05:56'),(66,7,'voucher_create','issue_voucher',21,'إذن صرف معلق بين المخزن والمندوب: ISS-2026-000010','هناك إذن صرف جديد بانتظار قبولك أو رفضك. عدد الأصناف: 4.',0,NULL,'2026-12-22 00:14:01'),(67,7,'voucher_create','issue_voucher',22,'إذن صرف جديد بانتظار تأكيدك: ISS-2026-000011','هناك إذن صرف جديد من المخزن الرئيسي بانتظار تأكيدك لاستلام الأصناف. عدد الأصناف: 3.',0,NULL,'2026-12-22 03:08:17'),(68,7,'voucher_create','issue_voucher',23,'إذن صرف جديد بانتظار تأكيدك: ISS-2026-000012','هناك إذن صرف جديد من المخزن الرئيسي بانتظار تأكيدك لاستلام الأصناف. عدد الأصناف: 3.',0,NULL,'2026-12-22 16:54:48'),(69,7,'voucher_create','issue_voucher',24,'إذن صرف جديد بانتظار تأكيدك: ISS-2026-000013','هناك إذن صرف جديد من المخزن الرئيسي بانتظار تأكيدك لاستلام الأصناف. عدد الأصناف: 3.',0,NULL,'2026-12-22 17:58:00'),(70,7,'voucher_create','issue_voucher',25,'إذن صرف جديد بانتظار تأكيدك: ISS-2026-000014','هناك إذن صرف جديد من المخزن الرئيسي بانتظار تأكيدك لاستلام الأصناف. عدد الأصناف: 3.',0,NULL,'2026-12-22 18:47:27'),(71,7,'voucher_create','issue_voucher',26,'إذن صرف جديد بانتظار تأكيدك: ISS-2026-000015','هناك إذن صرف جديد من المخزن الرئيسي بانتظار تأكيدك لاستلام الأصناف. عدد الأصناف: 3.',0,NULL,'2026-12-23 14:06:17');
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `opening_balance_batches`
--

DROP TABLE IF EXISTS `opening_balance_batches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `opening_balance_batches` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `batch_no` varchar(30) NOT NULL,
  `opening_date` date NOT NULL,
  `status` enum('draft','posted','cancelled') NOT NULL DEFAULT 'draft',
  `total_debit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `total_credit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `notes` varchar(255) DEFAULT NULL,
  `journal_entry_id` bigint(20) unsigned DEFAULT NULL,
  `posted_by` int(10) unsigned DEFAULT NULL,
  `posted_at` datetime DEFAULT NULL,
  `created_by` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `batch_no` (`batch_no`),
  KEY `idx_ob_status` (`status`),
  KEY `idx_ob_journal` (`journal_entry_id`),
  KEY `fk_ob_created_by` (`created_by`),
  KEY `fk_ob_posted_by` (`posted_by`),
  CONSTRAINT `fk_ob_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_ob_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`),
  CONSTRAINT `fk_ob_posted_by` FOREIGN KEY (`posted_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `opening_balance_batches`
--

LOCK TABLES `opening_balance_batches` WRITE;
/*!40000 ALTER TABLE `opening_balance_batches` DISABLE KEYS */;
/*!40000 ALTER TABLE `opening_balance_batches` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `opening_balance_lines`
--

DROP TABLE IF EXISTS `opening_balance_lines`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `opening_balance_lines` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `batch_id` bigint(20) unsigned NOT NULL,
  `account_id` int(10) unsigned NOT NULL,
  `party_type` enum('customer','supplier','rep_treasury') DEFAULT NULL,
  `party_id` int(10) unsigned DEFAULT NULL,
  `debit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `credit` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `line_note` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ob_line_party` (`batch_id`,`account_id`,`party_type`,`party_id`),
  KEY `idx_ob_line_batch` (`batch_id`),
  KEY `idx_ob_line_account` (`account_id`),
  CONSTRAINT `fk_ob_line_account` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`),
  CONSTRAINT `fk_ob_line_batch` FOREIGN KEY (`batch_id`) REFERENCES `opening_balance_batches` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_ob_line_amount` CHECK ((`debit` = 0 or `credit` = 0) and `debit` + `credit` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `opening_balance_lines`
--

LOCK TABLES `opening_balance_lines` WRITE;
/*!40000 ALTER TABLE `opening_balance_lines` DISABLE KEYS */;
/*!40000 ALTER TABLE `opening_balance_lines` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `permissions`
--

DROP TABLE IF EXISTS `permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `permissions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(100) NOT NULL,
  `module` varchar(50) NOT NULL,
  `description` varchar(255) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `idx_permissions_module` (`module`,`code`)
) ENGINE=InnoDB AUTO_INCREMENT=175 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `permissions`
--

LOCK TABLES `permissions` WRITE;
/*!40000 ALTER TABLE `permissions` DISABLE KEYS */;
INSERT INTO `permissions` VALUES (1,'settings.manage','settings','إدارة إعدادات النظام',1,'2026-12-09 19:37:13'),(2,'users.manage','users','إدارة المستخدمين وإسناد الأدوار',1,'2026-12-09 19:37:13'),(3,'roles.manage','users','إدارة الأدوار والصلاحيات',1,'2026-12-09 19:37:13'),(4,'price.manage','pricing','إدارة شرائح الأسعار',1,'2026-12-09 19:37:13'),(5,'promotion.manage','pricing','إدارة العروض',1,'2026-12-09 19:37:13'),(6,'offline.toggle','settings','تفعيل أو إيقاف العمل دون اتصال',1,'2026-12-09 19:37:13'),(7,'audit.view','audit','عرض سجل التدقيق',1,'2026-12-09 19:37:13'),(8,'target.set','sales','تحديد مستهدفات المناديب',1,'2026-12-09 19:37:13'),(9,'forecast.propose','sales','إنشاء أو تعديل فوركاست المندوب',1,'2026-12-09 19:37:13'),(10,'forecast.approve','sales','اعتماد أو رفض الفوركاست',1,'2026-12-09 19:37:13'),(11,'forecast.view','sales','عرض الفوركاست',1,'2026-12-09 19:37:13'),(12,'visit.create','sales','إنشاء وإقفال الزيارة',1,'2026-12-09 19:37:13'),(13,'invoice.create','sales','إنشاء فاتورة بيع',1,'2026-12-09 19:37:13'),(14,'invoice.view','sales','عرض فواتير البيع',1,'2026-12-09 19:37:13'),(15,'invoice_return.create','sales','إنشاء مرتجع عميل',1,'2026-12-09 19:37:13'),(16,'invoice_return.view','sales','عرض مرتجعات العملاء',1,'2026-12-09 19:37:13'),(17,'sales_stats.view','sales','عرض إحصائيات المبيعات',1,'2026-12-09 19:37:13'),(18,'lost_sales.view','sales','عرض تقرير فاقد البيع',1,'2026-12-09 19:37:13'),(19,'rep_daily_followup.view','sales','متابعة المناديب اليومية',1,'2026-12-09 19:37:13'),(20,'warehouse.view','warehouse','عرض المخازن والأرصدة',1,'2026-12-09 19:37:13'),(21,'warehouse.manage','warehouse','إدارة المخازن والأصناف',1,'2026-12-09 19:37:13'),(22,'issue_voucher.view','warehouse','عرض أذون الصرف',1,'2026-12-09 19:37:13'),(23,'issue_voucher.approve','warehouse','اعتماد أذون الصرف',1,'2026-12-09 19:37:13'),(24,'receipt_voucher.view','warehouse','عرض أذون الإضافة',1,'2026-12-09 19:37:13'),(25,'receipt_voucher.create','warehouse','إنشاء أذون الإضافة',1,'2026-12-09 19:37:13'),(26,'return_voucher.view','warehouse','عرض أذون المرتجع',1,'2026-12-09 19:37:13'),(27,'return_voucher.create','warehouse','إنشاء أذون المرتجع',1,'2026-12-09 19:37:13'),(28,'transfer.view','warehouse','عرض التحويلات',1,'2026-12-09 19:37:13'),(29,'transfer.create','warehouse','إنشاء التحويلات',1,'2026-12-09 19:37:13'),(30,'rep_stocktake.review','warehouse','مراجعة جرد مخزن المندوب',1,'2026-12-09 19:37:13'),(31,'car_balance.view','warehouse','عرض رصيد سيارة المندوب',1,'2026-12-09 19:37:13'),(32,'warehouse_ledger.view','warehouse','عرض حركة المخزون',1,'2026-12-09 19:37:13'),(33,'cash_transfer.request','finance','طلب توريد نقدية',1,'2026-12-09 19:37:13'),(34,'cash_transfer.confirm','finance','تأكيد استلام التوريد النقدي',1,'2026-12-09 19:37:13'),(35,'collection.review','finance','مراجعة توزيع التحصيل',1,'2026-12-09 19:37:13'),(36,'supplier_payment.request','finance','طلب سداد مورد',1,'2026-12-09 19:37:13'),(37,'supplier_payment.approve','finance','اعتماد سداد مورد',1,'2026-12-09 19:37:13'),(38,'supplier_payment.execute','finance','تنفيذ سداد مورد',1,'2026-12-09 19:37:13'),(39,'expense.create','finance','تسجيل مصروف',1,'2026-12-09 19:37:13'),(40,'treasury.view','finance','عرض الخزائن وحركاتها',1,'2026-12-09 19:37:13'),(41,'customer_statement.view','finance','عرض كشف حساب العميل',1,'2026-12-09 19:37:13'),(42,'customer_debt.view','finance','عرض مديونية العملاء',1,'2026-12-09 19:37:13'),(43,'aging.view','finance','عرض أعمار الديون',1,'2026-12-09 19:37:13'),(44,'supplier_statement.view','finance','عرض كشف حساب المورد',1,'2026-12-09 19:37:13'),(45,'rep_statement.view','finance','عرض كشف حساب المندوب',1,'2026-12-09 19:37:13'),(46,'customer.manage','customers','إدارة العملاء',1,'2026-12-09 19:37:13'),(47,'supplier.manage','suppliers','إدارة الموردين',1,'2026-12-09 19:37:13'),(48,'report.view','reports','عرض التقارير',1,'2026-12-09 19:37:13'),(49,'invoice_return.review','sales','مراجعة مرتجعات العملاء',1,'2026-12-09 19:37:13'),(79,'rep_stocktake.submit','warehouse','إنشاء تسوية جرد مخزن المندوب',1,'2026-12-09 23:51:35'),(150,'visit.schedule','visits','إدارة جدول الزيارات المجدولة',1,'2026-12-13 10:07:20'),(151,'urgent_visit.assign','sales','إنشاء وتكليف زيارة عاجلة',1,'2026-12-13 10:07:21'),(152,'issue_voucher.accept','warehouse','قبول إذن الصرف واستلام البضاعة',1,'2026-12-15 12:17:46'),(153,'issue_voucher.reject','warehouse','رفض إذن الصرف وإرجاع البضاعة',1,'2026-12-15 12:17:46'),(154,'rep_transfer.view','warehouse','عرض التحويلات بين المناديب',1,'2026-12-15 13:10:32'),(155,'rep_transfer.create','warehouse','إنشاء إشعار تحويل لمندوب آخر',1,'2026-12-15 13:10:32'),(156,'rep_transfer.complete','warehouse','إتمام التحويل بكود التحقق',1,'2026-12-15 13:10:32'),(157,'rep_transfer.cancel','sales','إلغاء تحويل بين مندوبين من قبل المرسل',1,'2026-12-15 13:10:32'),(158,'rep_transfer.confirm','sales','تأكيد استلام تحويل بين مندوبين',1,'2026-12-15 13:41:24'),(159,'rep_transfer.reject','warehouse','رفض تحويل من مندوب آخر',1,'2026-12-15 13:41:24'),(163,'issue_voucher.create','warehouse','إنشاء إذن صرف',1,'2026-12-21 23:37:13'),(164,'issue_voucher.edit','warehouse','تعديل إذن الصرف',1,'2026-12-21 23:37:13'),(168,'issue_voucher.confirm','warehouse','تأكيد استلام إذن الصرف من قبل المندوب',1,'2026-12-22 14:49:05'),(169,'issue_voucher.cancel','warehouse','إلغاء إذن الصرف من قبل المندوب المرسل',1,'2026-12-22 14:49:05'),(173,'day_close.create','sales','إقفال يوم المندوب (ملخص وتثبيت فقط)',1,'2026-12-23 20:50:01');
/*!40000 ALTER TABLE `permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `price_lists`
--

DROP TABLE IF EXISTS `price_lists`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `price_lists` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `code` varchar(30) NOT NULL COMMENT 'wholesale, retail, supplies, hyper',
  `is_default` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'الشريحة الافتراضية لو العميل مش محدد له شريحة',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `price_lists`
--

LOCK TABLES `price_lists` WRITE;
/*!40000 ALTER TABLE `price_lists` DISABLE KEYS */;
INSERT INTO `price_lists` VALUES (1,'جملة','wholesale',0,1,'2026-11-13 21:06:44'),(2,'تجزئة','retail',1,1,'2026-11-13 21:06:44'),(3,'توريدات','supplies',0,1,'2026-11-13 21:06:44'),(4,'هايبر','hyper',0,1,'2026-11-13 21:06:44'),(5,'نصف جملة','half_wholesale',0,1,'2026-12-09 13:59:54');
/*!40000 ALTER TABLE `price_lists` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotions`
--

DROP TABLE IF EXISTS `promotions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `code` varchar(30) DEFAULT NULL,
  `promotion_type` enum('percent_invoice','quantity_offer') NOT NULL,
  `price_list_id` int(10) unsigned DEFAULT NULL COMMENT 'NULL = تنطبق على كل الشرائح',
  `item_id` int(10) unsigned DEFAULT NULL COMMENT 'مطلوب في عرض الكمية',
  `discount_percent` decimal(5,2) DEFAULT NULL COMMENT 'في عرض النسبة فقط (0-100)',
  `min_invoice_total` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'أقل إجمالي للفاتورة لتفعيل عرض النسبة',
  `buy_qty` decimal(12,2) DEFAULT NULL COMMENT 'في عرض الكمية: الكمية المشتراة',
  `bonus_qty` decimal(12,2) DEFAULT NULL COMMENT 'في عرض الكمية: الكمية المجانية',
  `start_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `priority` int(11) NOT NULL DEFAULT 0 COMMENT 'لو أكتر من عرض نفس القيمة، الأعلى أولوية',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `price_list_id` (`price_list_id`),
  KEY `item_id` (`item_id`),
  KEY `created_by` (`created_by`),
  KEY `idx_promo_dates` (`start_date`,`end_date`,`is_active`),
  CONSTRAINT `promotions_ibfk_1` FOREIGN KEY (`price_list_id`) REFERENCES `price_lists` (`id`),
  CONSTRAINT `promotions_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`),
  CONSTRAINT `promotions_ibfk_3` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotions`
--

LOCK TABLES `promotions` WRITE;
/*!40000 ALTER TABLE `promotions` DISABLE KEYS */;
INSERT INTO `promotions` VALUES (1,'خصم الهايبر 10%','HYPER10','percent_invoice',4,NULL,10.00,200.0000,NULL,NULL,'2026-11-13',NULL,10,1,NULL,'2026-11-13 21:06:44'),(2,'عرض الشاي - اشتري 5 وخد 1','TEA5+1','quantity_offer',NULL,5,NULL,0.0000,5.00,1.00,'2026-11-13',NULL,5,1,NULL,'2026-11-13 21:06:44'),(3,'خصم التجزئة 5%','RETAIL5','percent_invoice',2,NULL,5.00,0.0000,NULL,NULL,'2026-11-13',NULL,0,1,NULL,'2026-11-13 21:06:44');
/*!40000 ALTER TABLE `promotions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `receipt_allocations`
--

DROP TABLE IF EXISTS `receipt_allocations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `receipt_allocations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `receipt_id` int(10) unsigned NOT NULL,
  `invoice_id` int(10) unsigned NOT NULL,
  `amount` decimal(18,4) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_receipt_invoice` (`receipt_id`,`invoice_id`),
  KEY `invoice_id` (`invoice_id`),
  CONSTRAINT `receipt_allocations_ibfk_1` FOREIGN KEY (`receipt_id`) REFERENCES `customer_receipts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `receipt_allocations_ibfk_2` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `receipt_allocations`
--

LOCK TABLES `receipt_allocations` WRITE;
/*!40000 ALTER TABLE `receipt_allocations` DISABLE KEYS */;
INSERT INTO `receipt_allocations` VALUES (1,1,2,195.0000,'2026-12-18 11:38:17'),(3,3,41,410.0000,'2026-12-23 09:01:24'),(5,4,47,1663.3300,'2026-12-24 07:04:26');
/*!40000 ALTER TABLE `receipt_allocations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `receipt_voucher_items`
--

DROP TABLE IF EXISTS `receipt_voucher_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `receipt_voucher_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `receipt_voucher_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `qty` decimal(18,4) NOT NULL,
  `unit_cost` decimal(18,4) NOT NULL,
  `batch_no` varchar(80) DEFAULT NULL,
  `expiry_date` date DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `receipt_voucher_id` (`receipt_voucher_id`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `receipt_voucher_items_ibfk_1` FOREIGN KEY (`receipt_voucher_id`) REFERENCES `receipt_vouchers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `receipt_voucher_items_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `receipt_voucher_items`
--

LOCK TABLES `receipt_voucher_items` WRITE;
/*!40000 ALTER TABLE `receipt_voucher_items` DISABLE KEYS */;
INSERT INTO `receipt_voucher_items` VALUES (1,1,1,200.0000,780.0000,NULL,NULL),(2,1,2,150.0000,1160.0000,NULL,NULL),(3,1,3,300.0000,30.0000,NULL,NULL),(4,1,4,250.0000,168.0000,NULL,NULL),(5,1,5,180.0000,624.0000,NULL,NULL),(6,1,6,400.0000,84.0000,NULL,NULL),(7,1,1,200.0000,780.0000,NULL,NULL),(8,1,2,150.0000,1160.0000,NULL,NULL),(9,1,3,300.0000,30.0000,NULL,NULL),(10,1,4,250.0000,168.0000,NULL,NULL),(11,1,5,180.0000,624.0000,NULL,NULL),(12,1,6,400.0000,84.0000,NULL,NULL);
/*!40000 ALTER TABLE `receipt_voucher_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `receipt_vouchers`
--

DROP TABLE IF EXISTS `receipt_vouchers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `receipt_vouchers` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `voucher_no` varchar(30) NOT NULL,
  `warehouse_id` int(10) unsigned NOT NULL,
  `supplier_id` int(10) unsigned NOT NULL,
  `supplier_invoice_no` varchar(50) DEFAULT NULL,
  `payment_type` enum('cash','credit') NOT NULL DEFAULT 'credit',
  `voucher_date` date NOT NULL,
  `client_uuid` char(36) DEFAULT NULL COMMENT 'مفتاح منع تكرار طلب الإذن',
  `created_by` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `voucher_no` (`voucher_no`),
  UNIQUE KEY `uq_receipt_vouchers_client_uuid` (`client_uuid`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `supplier_id` (`supplier_id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `receipt_vouchers_ibfk_1` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `receipt_vouchers_ibfk_2` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`),
  CONSTRAINT `receipt_vouchers_ibfk_3` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `receipt_vouchers`
--

LOCK TABLES `receipt_vouchers` WRITE;
/*!40000 ALTER TABLE `receipt_vouchers` DISABLE KEYS */;
INSERT INTO `receipt_vouchers` VALUES (1,'REC-2026-000001',1,1,'SUP-INV-9001','credit','2026-11-13',NULL,3,'2026-11-13 21:06:44');
/*!40000 ALTER TABLE `receipt_vouchers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `rep_targets`
--

DROP TABLE IF EXISTS `rep_targets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `rep_targets` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `rep_id` int(10) unsigned NOT NULL,
  `target_month` date NOT NULL,
  `target_type` enum('value','quantity') NOT NULL,
  `item_id` int(10) unsigned DEFAULT NULL,
  `target_value` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `created_by` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_rep_target` (`rep_id`,`target_month`,`target_type`,`item_id`),
  KEY `item_id` (`item_id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `rep_targets_ibfk_1` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `rep_targets_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`),
  CONSTRAINT `rep_targets_ibfk_3` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `rep_targets`
--

LOCK TABLES `rep_targets` WRITE;
/*!40000 ALTER TABLE `rep_targets` DISABLE KEYS */;
/*!40000 ALTER TABLE `rep_targets` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `rep_transfer_items`
--

DROP TABLE IF EXISTS `rep_transfer_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `rep_transfer_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `rep_transfer_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `qty` decimal(12,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `rep_transfer_id` (`rep_transfer_id`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `rep_transfer_items_ibfk_1` FOREIGN KEY (`rep_transfer_id`) REFERENCES `rep_transfers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `rep_transfer_items_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=26 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `rep_transfer_items`
--

LOCK TABLES `rep_transfer_items` WRITE;
/*!40000 ALTER TABLE `rep_transfer_items` DISABLE KEYS */;
INSERT INTO `rep_transfer_items` VALUES (1,1,1,10.00),(2,2,1,3.00),(3,3,1,1.00),(4,4,1,10.00),(5,5,1,3.00),(6,6,1,1.00),(7,7,1,10.00),(8,8,1,3.00),(9,9,1,1.00),(10,10,1,10.00),(11,11,1,3.00),(12,12,1,1.00),(13,14,2,5.00),(14,15,1,1.00),(15,16,1,1.00),(16,17,2,5.00),(17,17,1,5.00),(18,18,2,19.00),(19,18,6,120.00),(20,19,1,1.00),(21,20,1,1.00),(22,21,1,5.00),(23,21,3,5.00),(24,22,2,5.00),(25,22,1,5.00);
/*!40000 ALTER TABLE `rep_transfer_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `rep_transfers`
--

DROP TABLE IF EXISTS `rep_transfers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `rep_transfers` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `transfer_no` varchar(30) NOT NULL,
  `from_rep_id` int(10) unsigned NOT NULL,
  `to_rep_id` int(10) unsigned NOT NULL,
  `from_warehouse_id` int(10) unsigned NOT NULL,
  `to_warehouse_id` int(10) unsigned NOT NULL,
  `status` enum('pending','completed','cancelled') NOT NULL DEFAULT 'pending',
  `code_hash` varchar(255) NOT NULL,
  `secret_code_plain` varchar(6) DEFAULT NULL,
  `code_attempts` int(10) unsigned NOT NULL DEFAULT 0,
  `code_locked_until` datetime DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `created_by` int(10) unsigned NOT NULL,
  `client_uuid` char(36) DEFAULT NULL COMMENT 'مفتاح منع تكرار طلب التحويل',
  `completed_by` int(10) unsigned DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `cancelled_by` int(10) unsigned DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `rejection_reason` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `expires_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `transfer_no` (`transfer_no`),
  UNIQUE KEY `uq_rep_transfers_client_uuid` (`client_uuid`),
  KEY `from_warehouse_id` (`from_warehouse_id`),
  KEY `to_warehouse_id` (`to_warehouse_id`),
  KEY `created_by` (`created_by`),
  KEY `idx_rep_transfers_from` (`from_rep_id`,`status`),
  KEY `idx_rep_transfers_to` (`to_rep_id`,`status`),
  CONSTRAINT `rep_transfers_ibfk_1` FOREIGN KEY (`from_rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `rep_transfers_ibfk_2` FOREIGN KEY (`to_rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `rep_transfers_ibfk_3` FOREIGN KEY (`from_warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `rep_transfers_ibfk_4` FOREIGN KEY (`to_warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `rep_transfers_ibfk_5` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=23 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `rep_transfers`
--

LOCK TABLES `rep_transfers` WRITE;
/*!40000 ALTER TABLE `rep_transfers` DISABLE KEYS */;
INSERT INTO `rep_transfers` VALUES (1,'RTR-2026-000001',1,2,2,3,'completed','$2a$10$PM6vzigxzNhDRj5b5.AvvOUHbeCpDQThqSgE/cwRLi.Adr/KF81j6',NULL,0,NULL,'تحويل تجربة',6,NULL,6,'2026-12-15 13:14:15',NULL,NULL,NULL,'2026-12-15 13:14:14','2026-12-16 13:49:05'),(2,'RTR-2026-000002',1,2,2,3,'cancelled','$2a$10$BQSIFyDGYw/qlzU8sPPa5euTbQnpeUXfQM1CVR.wpUUmy0pKi5yZC',NULL,0,NULL,NULL,6,NULL,NULL,NULL,6,'2026-12-15 13:14:15',NULL,'2026-12-15 13:14:15','2026-12-16 13:49:05'),(3,'RTR-2026-000003',1,2,2,3,'cancelled','$2a$10$ysjh09IVf/bWuCK5l337zO2zs.FV3fLIrq2UcgK8E2WSpulTGUtP6',NULL,0,NULL,NULL,6,NULL,NULL,NULL,6,'2026-12-15 13:14:15',NULL,'2026-12-15 13:14:15','2026-12-16 13:49:05'),(4,'RTR-2026-000004',1,2,2,3,'completed','$2a$10$o6YNGrzTFCJp2FiH4RYe7ujxZW6q5S3WpXygXViPFMbtzyZ2iKwUm',NULL,0,NULL,'تحويل فحص',6,NULL,6,'2026-12-15 13:17:23',NULL,NULL,NULL,'2026-12-15 13:17:23','2026-12-16 13:49:05'),(5,'RTR-2026-000005',1,2,2,3,'cancelled','$2a$10$Nb0Vc1zkmFYgPPbg9bfeH.grMSXHIz/FJ5vMm4MQ8eeKZzOb3Lvq2',NULL,0,NULL,NULL,6,NULL,NULL,NULL,6,'2026-12-15 13:17:23',NULL,'2026-12-15 13:17:23','2026-12-16 13:49:05'),(6,'RTR-2026-000006',1,2,2,3,'cancelled','$2a$10$i4J0ubnovXOg9IxeXNy15O9563d2ExTbM.SDujTQ06/5fh2dvgB.K',NULL,0,NULL,NULL,6,NULL,NULL,NULL,6,'2026-12-15 13:17:23',NULL,'2026-12-15 13:17:23','2026-12-16 13:49:05'),(7,'RTR-2026-000007',1,2,2,3,'completed','$2a$10$t5Op9FqBQzBnEZX59R7cKush51ED94BBQPqe4nxuCfGBRUZBunzAq',NULL,0,NULL,'تحويل فحص',6,NULL,6,'2026-12-15 13:17:35',NULL,NULL,NULL,'2026-12-15 13:17:35','2026-12-16 13:49:05'),(8,'RTR-2026-000008',1,2,2,3,'cancelled','$2a$10$BHJOfnLqpVpcrQWk5WIg/.KIQoRX/H9eEPoXurFxBp34/HRBqCclW',NULL,0,NULL,NULL,6,NULL,NULL,NULL,6,'2026-12-15 13:17:35',NULL,'2026-12-15 13:17:35','2026-12-16 13:49:05'),(9,'RTR-2026-000009',1,2,2,3,'cancelled','$2a$10$9RRjD6vvyu4zzVCIRBt4kurTF8AjAPLbWAlGSqgb4vRTuOysxyfju',NULL,0,NULL,NULL,6,NULL,NULL,NULL,6,'2026-12-15 13:17:35',NULL,'2026-12-15 13:17:35','2026-12-16 13:49:05'),(10,'RTR-2026-000010',1,2,2,3,'completed','$2a$10$42u5O3pHhmDGsgJWBvyFA./T6ghMzmiRcLapGaccSMe6lKkxI6oU.',NULL,0,NULL,'تحويل فحص',6,NULL,6,'2026-12-15 13:19:09',NULL,NULL,NULL,'2026-12-15 13:19:09','2026-12-16 13:49:05'),(11,'RTR-2026-000011',1,2,2,3,'cancelled','$2a$10$ugA3VMweUuM6iTDcsmfaVeGNctWmM8ikOgg94BCGEAWsbaIYyFxuS',NULL,0,NULL,NULL,6,NULL,NULL,NULL,6,'2026-12-15 13:19:09',NULL,'2026-12-15 13:19:09','2026-12-16 13:49:05'),(12,'RTR-2026-000012',1,2,2,3,'cancelled','$2a$10$WUTZDJZi4wQl/5awyeAmXeCYIqGonUtCRTOPDwnqEX/.ABr.W0Kqy',NULL,0,NULL,NULL,6,NULL,NULL,NULL,6,'2026-12-15 13:19:09',NULL,'2026-12-15 13:19:09','2026-12-16 13:49:05'),(14,'REPTR-2026-000001',2,1,3,2,'','$2a$10$kYpDa5xsT33lvYIiyfqmqeMhwkKnnK2xKPi0wvPfBqjBPUmTZxa8a','615507',0,NULL,'test',7,NULL,6,'2026-12-15 13:58:33',NULL,NULL,NULL,'2026-12-15 13:56:59','2026-12-16 13:56:59'),(15,'REPTR-2026-000007',1,2,2,3,'','$2a$10$qQ2dm7.biA1SyhEppkMr8u/9uN8iOMWYD7AuJnjAF7uDGylVCgn.2','352627',0,NULL,'اختبار',6,NULL,NULL,NULL,6,'2026-12-20 19:28:26','اى حاجه','2026-12-20 18:59:49','2026-12-21 18:59:49'),(16,'REPTR-2026-000008',1,2,2,3,'','$2a$10$Gw66EhTxOhVnwk7SQ5qER.zLNP4ptd4MB4h0ZMV38tVtSqbpMscfa','801946',0,NULL,'اختبار',6,NULL,NULL,NULL,6,'2026-12-20 19:00:16','اختبار آلي','2026-12-20 19:00:16','2026-12-21 19:00:16'),(17,'REPTR-2026-000009',1,2,2,3,'','$2a$10$R.qvuq/nh9P1FPHeFNjWVucykHrfJK7x1CuUvQ23CfQYCyL90IrtW','950833',0,NULL,NULL,6,'6981e3bc-3325-4244-9215-bdd145fb7353',7,'2026-12-20 19:11:03',NULL,NULL,NULL,'2026-12-20 19:02:02','2026-12-21 19:02:02'),(18,'REPTR-2026-000010',1,2,2,3,'','$2a$10$H.kH167nAHeWJ84lbhg5ruseI1pCGa1NOcVwgJJrmEWM7w2FLvNmm','513733',0,NULL,NULL,6,'12883763-0bea-4c90-b1b2-8db343934e5e',7,'2026-12-20 19:14:26',NULL,NULL,NULL,'2026-12-20 19:11:53','2026-12-21 19:11:53'),(19,'REPTR-2026-000011',1,2,2,3,'pending','$2a$10$PPJ7hlB7eFSO8HWT43dcxOB0YJ25p9tc5m702s9tG.RKnOuTPV486','846585',0,NULL,'test no code flow',6,NULL,NULL,NULL,NULL,NULL,NULL,'2026-12-20 19:48:46','2026-12-21 19:48:46'),(20,'REPTR-2026-000012',1,2,2,3,'pending','$2a$10$x5DsiqzgNZOd7f3Qe4oKq.21hAqREt53V9C7uvgsdPilg0HIWwgXK','276093',0,NULL,'test no code flow',6,NULL,NULL,NULL,NULL,NULL,NULL,'2026-12-20 19:48:54','2026-12-21 19:48:54'),(21,'REPTR-2026-000013',1,2,2,3,'pending','$2a$10$n6JBl7jJhOkK4EHEjefWwuFdwAVTUZDVNj4ENOg.VQu3I/rXdz.Uy','870345',0,NULL,NULL,6,'5af433f1-98af-42c7-8b99-9cb26f02ba58',NULL,NULL,NULL,NULL,NULL,'2026-12-20 21:22:39','2026-12-21 21:22:39'),(22,'REPTR-2026-000014',2,1,3,2,'pending','$2a$10$8V6keIOotvO3Zgxgt3c8Q.a80pKqbke4irZNUooGKtjAO17FMcP1m','482607',0,NULL,NULL,7,'5351e781-8e65-4884-8d29-17fb654b44b0',NULL,NULL,NULL,NULL,NULL,'2026-12-20 23:34:47','2026-12-21 23:34:47');
/*!40000 ALTER TABLE `rep_transfers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `reps`
--

DROP TABLE IF EXISTS `reps`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `reps` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `warehouse_id` int(10) unsigned NOT NULL COMMENT 'مخزن المندوب الخاص (type=rep)',
  `region` varchar(150) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `supervisor_id` int(10) unsigned DEFAULT NULL COMMENT 'معرّف مستخدم المشرف المسؤول',
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `idx_reps_supervisor` (`supervisor_id`),
  CONSTRAINT `fk_reps_supervisor_user` FOREIGN KEY (`supervisor_id`) REFERENCES `users` (`id`),
  CONSTRAINT `reps_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `reps_ibfk_2` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `reps`
--

LOCK TABLES `reps` WRITE;
/*!40000 ALTER TABLE `reps` DISABLE KEYS */;
INSERT INTO `reps` VALUES (1,6,2,'المعادي والبساتين',1,'2026-11-13 21:06:44',9),(2,7,3,'مدينة نصر والنزهة',1,'2026-11-13 21:06:44',9);
/*!40000 ALTER TABLE `reps` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `return_voucher_items`
--

DROP TABLE IF EXISTS `return_voucher_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `return_voucher_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `return_voucher_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `qty` decimal(12,2) NOT NULL,
  `unit_cost` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'لقطة تكلفة وحدة الأساس وقت المرتجع',
  PRIMARY KEY (`id`),
  KEY `return_voucher_id` (`return_voucher_id`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `return_voucher_items_ibfk_1` FOREIGN KEY (`return_voucher_id`) REFERENCES `return_vouchers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `return_voucher_items_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `return_voucher_items`
--

LOCK TABLES `return_voucher_items` WRITE;
/*!40000 ALTER TABLE `return_voucher_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `return_voucher_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `return_vouchers`
--

DROP TABLE IF EXISTS `return_vouchers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `return_vouchers` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `voucher_no` varchar(30) NOT NULL,
  `warehouse_id` int(10) unsigned NOT NULL,
  `return_type` enum('expired','quality','production_defect') NOT NULL,
  `disposition` enum('written_off','returned_to_supplier') NOT NULL COMMENT 'اكسبير/جودة = written_off، عيب إنتاج = returned_to_supplier',
  `supplier_id` int(10) unsigned DEFAULT NULL COMMENT 'مطلوب فقط لو disposition = returned_to_supplier',
  `voucher_date` date NOT NULL,
  `client_uuid` char(36) DEFAULT NULL COMMENT 'مفتاح منع تكرار طلب الإذن',
  `created_by` int(10) unsigned NOT NULL COMMENT 'أمين المخزن وقت الجرد',
  `notes` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `cancelled_at` datetime DEFAULT NULL,
  `cancelled_by` int(10) unsigned DEFAULT NULL,
  `cancellation_reason` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `voucher_no` (`voucher_no`),
  UNIQUE KEY `uq_return_vouchers_client_uuid` (`client_uuid`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `supplier_id` (`supplier_id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `return_vouchers_ibfk_1` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `return_vouchers_ibfk_2` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`),
  CONSTRAINT `return_vouchers_ibfk_3` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `return_vouchers`
--

LOCK TABLES `return_vouchers` WRITE;
/*!40000 ALTER TABLE `return_vouchers` DISABLE KEYS */;
/*!40000 ALTER TABLE `return_vouchers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `role_permissions`
--

DROP TABLE IF EXISTS `role_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_permissions` (
  `role_id` int(10) unsigned NOT NULL,
  `permission_id` int(10) unsigned NOT NULL,
  `approval_limit` decimal(18,4) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`role_id`,`permission_id`),
  KEY `permission_id` (`permission_id`),
  CONSTRAINT `role_permissions_ibfk_1` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`),
  CONSTRAINT `role_permissions_ibfk_2` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `role_permissions`
--

LOCK TABLES `role_permissions` WRITE;
/*!40000 ALTER TABLE `role_permissions` DISABLE KEYS */;
INSERT INTO `role_permissions` VALUES (1,1,NULL,'2026-12-09 19:37:13'),(1,2,NULL,'2026-12-09 19:37:13'),(1,3,NULL,'2026-12-09 19:37:13'),(1,4,NULL,'2026-12-09 19:37:13'),(1,5,NULL,'2026-12-09 19:37:13'),(1,6,NULL,'2026-12-09 19:37:13'),(1,7,NULL,'2026-12-09 19:37:13'),(1,8,NULL,'2026-12-09 19:37:13'),(1,9,NULL,'2026-12-09 19:37:13'),(1,10,NULL,'2026-12-09 19:37:13'),(1,11,NULL,'2026-12-09 19:37:13'),(1,12,NULL,'2026-12-09 19:37:13'),(1,13,NULL,'2026-12-09 19:37:13'),(1,14,NULL,'2026-12-09 19:37:13'),(1,15,NULL,'2026-12-09 19:37:13'),(1,16,NULL,'2026-12-09 19:37:13'),(1,17,NULL,'2026-12-09 19:37:13'),(1,18,NULL,'2026-12-09 19:37:13'),(1,19,NULL,'2026-12-09 19:37:13'),(1,20,NULL,'2026-12-09 19:37:13'),(1,21,NULL,'2026-12-09 19:37:13'),(1,22,NULL,'2026-12-09 19:37:13'),(1,23,NULL,'2026-12-09 19:37:13'),(1,24,NULL,'2026-12-09 19:37:13'),(1,25,NULL,'2026-12-09 19:37:13'),(1,26,NULL,'2026-12-09 19:37:13'),(1,27,NULL,'2026-12-09 19:37:13'),(1,28,NULL,'2026-12-09 19:37:13'),(1,29,NULL,'2026-12-09 19:37:13'),(1,30,NULL,'2026-12-09 19:37:13'),(1,31,NULL,'2026-12-09 19:37:13'),(1,32,NULL,'2026-12-09 19:37:13'),(1,33,NULL,'2026-12-09 19:37:13'),(1,34,NULL,'2026-12-09 19:37:13'),(1,35,NULL,'2026-12-09 19:37:13'),(1,36,NULL,'2026-12-09 19:37:13'),(1,37,NULL,'2026-12-09 19:37:13'),(1,38,NULL,'2026-12-09 19:37:13'),(1,39,NULL,'2026-12-09 19:37:13'),(1,40,NULL,'2026-12-09 19:37:13'),(1,41,NULL,'2026-12-09 19:37:13'),(1,42,NULL,'2026-12-09 19:37:13'),(1,43,NULL,'2026-12-09 19:37:13'),(1,44,NULL,'2026-12-09 19:37:13'),(1,45,NULL,'2026-12-09 19:37:13'),(1,46,NULL,'2026-12-09 19:37:13'),(1,47,NULL,'2026-12-09 19:37:13'),(1,48,NULL,'2026-12-09 19:37:13'),(1,49,NULL,'2026-12-09 19:37:13'),(1,79,NULL,'2026-12-09 23:51:35'),(1,150,NULL,'2026-12-23 20:50:01'),(1,151,NULL,'2026-12-23 20:50:01'),(1,152,NULL,'2026-12-15 12:17:57'),(1,153,NULL,'2026-12-15 12:17:57'),(1,154,NULL,'2026-12-15 13:10:32'),(1,155,NULL,'2026-12-15 13:10:32'),(1,156,NULL,'2026-12-15 13:10:32'),(1,157,NULL,'2026-12-15 13:10:32'),(1,158,NULL,'2026-12-15 13:41:24'),(1,159,NULL,'2026-12-15 13:41:24'),(1,163,NULL,'2026-12-23 20:50:01'),(1,164,NULL,'2026-12-23 20:50:01'),(1,168,NULL,'2026-12-23 20:50:01'),(1,169,NULL,'2026-12-23 20:50:01'),(1,173,NULL,'2026-12-23 20:50:01'),(2,8,NULL,'2026-12-09 19:37:13'),(2,11,NULL,'2026-12-09 19:37:13'),(2,14,NULL,'2026-12-09 19:37:13'),(2,17,NULL,'2026-12-09 19:37:13'),(2,18,NULL,'2026-12-09 19:37:13'),(2,19,NULL,'2026-12-09 19:37:13'),(2,48,NULL,'2026-12-09 19:37:13'),(2,150,NULL,'2026-12-13 10:07:20'),(2,151,NULL,'2026-12-13 10:07:21'),(2,152,NULL,'2026-12-15 12:17:57'),(2,153,NULL,'2026-12-15 12:17:57'),(2,154,NULL,'2026-12-15 13:10:32'),(2,155,NULL,'2026-12-15 13:10:32'),(2,156,NULL,'2026-12-15 13:10:32'),(2,157,NULL,'2026-12-15 13:10:32'),(3,10,NULL,'2026-12-09 19:37:13'),(3,11,NULL,'2026-12-09 19:37:13'),(3,14,NULL,'2026-12-09 19:37:13'),(3,17,NULL,'2026-12-09 19:37:13'),(3,18,NULL,'2026-12-09 19:37:13'),(3,19,NULL,'2026-12-09 19:37:13'),(3,41,NULL,'2026-12-09 19:37:13'),(3,45,NULL,'2026-12-09 19:37:13'),(3,150,NULL,'2026-12-13 10:07:20'),(3,151,NULL,'2026-12-13 10:07:21'),(3,154,NULL,'2026-12-15 13:10:32'),(4,10,NULL,'2026-12-21 23:37:13'),(4,11,NULL,'2026-12-17 00:38:52'),(4,18,NULL,'2026-12-17 00:38:52'),(4,20,NULL,'2026-12-17 00:38:52'),(4,21,NULL,'2026-12-17 00:38:52'),(4,22,NULL,'2026-12-17 00:38:52'),(4,23,NULL,'2026-12-21 23:37:13'),(4,24,NULL,'2026-12-17 00:38:52'),(4,25,NULL,'2026-12-17 00:38:52'),(4,26,NULL,'2026-12-17 00:38:52'),(4,27,NULL,'2026-12-17 00:38:52'),(4,28,NULL,'2026-12-17 00:38:52'),(4,29,NULL,'2026-12-17 00:38:52'),(4,30,NULL,'2026-12-17 00:38:52'),(4,31,NULL,'2026-12-17 00:38:52'),(4,32,NULL,'2026-12-17 00:38:52'),(4,48,NULL,'2026-12-17 00:38:52'),(4,154,NULL,'2026-12-17 00:38:52'),(4,163,NULL,'2026-12-21 23:37:13'),(4,164,NULL,'2026-12-21 23:37:13'),(5,10,NULL,'2026-12-21 23:37:13'),(5,11,NULL,'2026-12-21 23:37:13'),(5,20,NULL,'2026-12-09 19:37:13'),(5,21,NULL,'2026-12-09 19:37:13'),(5,22,NULL,'2026-12-09 19:37:13'),(5,23,NULL,'2026-12-09 19:37:13'),(5,24,NULL,'2026-12-09 19:37:13'),(5,25,NULL,'2026-12-09 19:37:13'),(5,26,NULL,'2026-12-09 19:37:13'),(5,27,NULL,'2026-12-09 19:37:13'),(5,28,NULL,'2026-12-09 19:37:13'),(5,29,NULL,'2026-12-09 19:37:13'),(5,30,NULL,'2026-12-09 19:37:13'),(5,31,NULL,'2026-12-09 19:37:13'),(5,154,NULL,'2026-12-15 13:20:11'),(5,155,NULL,'2026-12-15 13:41:24'),(5,158,NULL,'2026-12-15 13:41:24'),(5,159,NULL,'2026-12-15 13:41:24'),(5,163,NULL,'2026-12-21 23:37:13'),(5,164,NULL,'2026-12-21 23:37:13'),(6,18,NULL,'2026-12-22 16:08:50'),(6,20,NULL,'2026-12-17 00:49:04'),(6,34,NULL,'2026-12-17 00:49:04'),(6,35,NULL,'2026-12-17 00:49:04'),(6,37,NULL,'2026-12-17 00:49:04'),(6,38,NULL,'2026-12-17 00:49:04'),(6,39,NULL,'2026-12-17 00:49:04'),(6,40,NULL,'2026-12-17 00:49:04'),(6,41,NULL,'2026-12-17 00:49:04'),(6,42,NULL,'2026-12-17 00:49:04'),(6,44,NULL,'2026-12-17 00:49:04'),(6,48,NULL,'2026-12-17 00:49:04'),(7,14,NULL,'2026-12-09 19:37:13'),(7,18,NULL,'2026-12-22 16:08:50'),(7,35,NULL,'2026-12-09 19:37:13'),(7,41,NULL,'2026-12-09 19:37:13'),(7,42,NULL,'2026-12-09 19:37:13'),(7,43,NULL,'2026-12-09 19:37:13'),(7,45,NULL,'2026-12-09 19:37:13'),(7,48,NULL,'2026-12-09 19:37:13'),(7,49,NULL,'2026-12-09 19:37:13'),(8,18,NULL,'2026-12-22 16:08:50'),(8,24,NULL,'2026-12-09 19:37:13'),(8,36,NULL,'2026-12-09 19:37:13'),(8,44,NULL,'2026-12-09 19:37:13'),(8,47,NULL,'2026-12-09 19:37:13'),(8,48,NULL,'2026-12-09 19:37:13'),(9,4,NULL,'2026-12-09 19:37:13'),(9,48,NULL,'2026-12-09 19:37:13'),(10,9,NULL,'2026-12-09 19:37:13'),(10,11,NULL,'2026-12-09 19:37:13'),(10,12,NULL,'2026-12-09 19:37:13'),(10,13,NULL,'2026-12-09 19:37:13'),(10,14,NULL,'2026-12-09 19:37:13'),(10,15,NULL,'2026-12-09 19:37:13'),(10,16,NULL,'2026-12-09 19:37:13'),(10,17,NULL,'2026-12-10 01:04:35'),(10,22,NULL,'2026-12-15 12:24:58'),(10,31,NULL,'2026-12-09 19:37:13'),(10,33,NULL,'2026-12-09 19:37:13'),(10,40,NULL,'2026-12-09 23:51:35'),(10,42,NULL,'2026-12-09 19:37:13'),(10,79,NULL,'2026-12-09 23:51:35'),(10,152,NULL,'2026-12-23 20:50:01'),(10,153,NULL,'2026-12-23 20:50:01'),(10,154,NULL,'2026-12-15 13:10:32'),(10,155,NULL,'2026-12-15 13:10:32'),(10,156,NULL,'2026-12-15 13:10:32'),(10,157,NULL,'2026-12-15 13:10:32'),(10,158,NULL,'2026-12-15 13:41:24'),(10,159,NULL,'2026-12-15 13:41:24'),(10,168,NULL,'2026-12-22 14:49:05'),(10,169,NULL,'2026-12-22 14:49:05'),(10,173,NULL,'2026-12-23 20:50:01'),(11,7,NULL,'2026-12-09 19:37:13'),(11,11,NULL,'2026-12-09 19:37:13'),(11,14,NULL,'2026-12-09 19:37:13'),(11,16,NULL,'2026-12-09 19:37:13'),(11,17,NULL,'2026-12-09 19:37:13'),(11,18,NULL,'2026-12-09 19:37:13'),(11,19,NULL,'2026-12-09 19:37:13'),(11,20,NULL,'2026-12-09 19:37:13'),(11,22,NULL,'2026-12-09 19:37:13'),(11,24,NULL,'2026-12-09 19:37:13'),(11,26,NULL,'2026-12-09 19:37:13'),(11,28,NULL,'2026-12-09 19:37:13'),(11,31,NULL,'2026-12-09 19:37:13'),(11,32,NULL,'2026-12-09 19:37:13'),(11,40,NULL,'2026-12-09 19:37:13'),(11,41,NULL,'2026-12-09 19:37:13'),(11,42,NULL,'2026-12-09 19:37:13'),(11,43,NULL,'2026-12-09 19:37:13'),(11,44,NULL,'2026-12-09 19:37:13'),(11,45,NULL,'2026-12-09 19:37:13'),(11,48,NULL,'2026-12-09 19:37:13'),(11,154,NULL,'2026-12-23 20:50:01'),(12,1,NULL,'2026-12-09 23:35:31'),(12,2,NULL,'2026-12-09 23:35:31'),(12,3,NULL,'2026-12-09 23:35:31'),(12,4,NULL,'2026-12-09 23:35:31'),(12,5,NULL,'2026-12-09 23:35:31'),(12,6,NULL,'2026-12-09 23:35:31'),(12,7,NULL,'2026-12-09 23:35:31'),(12,8,NULL,'2026-12-09 23:35:31'),(12,9,NULL,'2026-12-09 23:35:31'),(12,10,NULL,'2026-12-09 23:35:31'),(12,11,NULL,'2026-12-09 23:35:31'),(12,12,NULL,'2026-12-09 23:35:31'),(12,13,NULL,'2026-12-09 23:35:31'),(12,14,NULL,'2026-12-09 23:35:31'),(12,15,NULL,'2026-12-09 23:35:31'),(12,16,NULL,'2026-12-09 23:35:31'),(12,17,NULL,'2026-12-09 23:35:31'),(12,18,NULL,'2026-12-09 23:35:31'),(12,19,NULL,'2026-12-09 23:35:31'),(12,20,NULL,'2026-12-09 23:35:31'),(12,21,NULL,'2026-12-09 23:35:31'),(12,22,NULL,'2026-12-09 23:35:31'),(12,23,NULL,'2026-12-09 23:35:31'),(12,24,NULL,'2026-12-09 23:35:31'),(12,25,NULL,'2026-12-09 23:35:31'),(12,26,NULL,'2026-12-09 23:35:31'),(12,27,NULL,'2026-12-09 23:35:31'),(12,28,NULL,'2026-12-09 23:35:31'),(12,29,NULL,'2026-12-09 23:35:31'),(12,30,NULL,'2026-12-09 23:35:31'),(12,31,NULL,'2026-12-09 23:35:31'),(12,32,NULL,'2026-12-09 23:35:31'),(12,33,NULL,'2026-12-09 23:35:31'),(12,34,NULL,'2026-12-09 23:35:31'),(12,35,NULL,'2026-12-09 23:35:31'),(12,36,NULL,'2026-12-09 23:35:31'),(12,37,NULL,'2026-12-09 23:35:31'),(12,38,NULL,'2026-12-09 23:35:31'),(12,39,NULL,'2026-12-09 23:35:31'),(12,40,NULL,'2026-12-09 23:35:31'),(12,41,NULL,'2026-12-09 23:35:31'),(12,42,NULL,'2026-12-09 23:35:31'),(12,43,NULL,'2026-12-09 23:35:31'),(12,44,NULL,'2026-12-09 23:35:31'),(12,45,NULL,'2026-12-09 23:35:31'),(12,46,NULL,'2026-12-09 23:35:31'),(12,47,NULL,'2026-12-09 23:35:31'),(12,48,NULL,'2026-12-09 23:35:31'),(12,49,NULL,'2026-12-09 23:35:31');
/*!40000 ALTER TABLE `role_permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `is_preset` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `roles_ibfk_1` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=36 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES (1,'أدمن',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(2,'مدير مبيعات',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(3,'مشرف',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(4,'مدير مخزن',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(5,'أمين مخزن',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(6,'محاسب الخزينة',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(7,'محاسب العملاء',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(8,'محاسب الموردين',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(9,'مدير مالي',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(10,'مندوب',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(11,'مراجع',1,1,NULL,'2026-12-09 19:37:13','2026-12-09 19:37:13'),(12,'admin',0,1,1,'2026-12-09 23:35:31','2026-12-09 23:35:31');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `route_assignments`
--

DROP TABLE IF EXISTS `route_assignments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `route_assignments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `route_id` int(10) unsigned NOT NULL,
  `rep_id` int(10) unsigned NOT NULL,
  `from_date` date NOT NULL,
  `to_date` date DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_route_assignments_route` (`route_id`,`from_date`),
  KEY `idx_route_assignments_rep` (`rep_id`,`from_date`),
  KEY `fk_route_assignments_user` (`created_by`),
  CONSTRAINT `fk_route_assignments_rep` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `fk_route_assignments_route` FOREIGN KEY (`route_id`) REFERENCES `routes` (`id`),
  CONSTRAINT `fk_route_assignments_user` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `route_assignments`
--

LOCK TABLES `route_assignments` WRITE;
/*!40000 ALTER TABLE `route_assignments` DISABLE KEYS */;
INSERT INTO `route_assignments` VALUES (1,1,1,'2026-12-15',NULL,NULL,'2026-12-15 10:56:37'),(2,2,2,'2026-12-15',NULL,NULL,'2026-12-15 10:56:37');
/*!40000 ALTER TABLE `route_assignments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `routes`
--

DROP TABLE IF EXISTS `routes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `routes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(30) NOT NULL,
  `name` varchar(150) NOT NULL,
  `rep_id` int(10) unsigned DEFAULT NULL COMMENT 'مندوب واحد لكل خط سير (1:1)',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  UNIQUE KEY `rep_id` (`rep_id`),
  CONSTRAINT `fk_routes_rep` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `routes`
--

LOCK TABLES `routes` WRITE;
/*!40000 ALTER TABLE `routes` DISABLE KEYS */;
INSERT INTO `routes` VALUES (1,'REP-1','مدينه نصر',1,1,'2026-12-15 10:56:37','2026-12-17 14:31:21'),(2,'REP-2','العباسيه',2,1,'2026-12-15 10:56:37','2026-12-17 14:31:00');
/*!40000 ALTER TABLE `routes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sessions`
--

DROP TABLE IF EXISTS `sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sessions` (
  `sid` varchar(128) NOT NULL,
  `sess` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`sess`)),
  `expires` datetime NOT NULL,
  PRIMARY KEY (`sid`),
  KEY `idx_sessions_expires` (`expires`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sessions`
--

LOCK TABLES `sessions` WRITE;
/*!40000 ALTER TABLE `sessions` DISABLE KEYS */;
INSERT INTO `sessions` VALUES ('-lC2_1_PMtgTPID-QI8e2-ub6nHi_yyF','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T03:04:43.608Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"flash\":{},\"csrfToken\":\"ba3537da2af42201dfacfd17379f2036813948e8d97b3aa4acfe1e54fcfa5f69\"}','2026-12-24 05:04:45'),('1yi0j8O_K5HTN6s1GmGPGJ48jlfEQww1','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T13:37:31.177Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"user\":{\"id\":6,\"name\":\"سيد أحمد - مندوب\",\"username\":\"sayed.rep\",\"role\":\"rep\",\"repId\":1,\"warehouseId\":2,\"treasuryId\":2,\"permissions\":[\"car_balance.view\",\"cash_transfer.request\",\"customer_debt.view\",\"day_close.create\",\"forecast.propose\",\"forecast.view\",\"invoice_return.create\",\"invoice_return.view\",\"invoice.create\",\"invoice.view\",\"issue_voucher.accept\",\"issue_voucher.cancel\",\"issue_voucher.confirm\",\"issue_voucher.reject\",\"issue_voucher.view\",\"rep_stocktake.submit\",\"rep_transfer.cancel\",\"rep_transfer.complete\",\"rep_transfer.confirm\",\"rep_transfer.create\",\"rep_transfer.reject\",\"rep_transfer.view\",\"sales_stats.view\",\"treasury.view\",\"visit.create\"]},\"csrfToken\":\"7b3082e11564efa8da422741797a99fe1ec0fd302f19a68590e44c1ab6c9bc7f\",\"flash\":{}}','2026-12-24 15:37:31'),('5oRralB-7Uu8QZ5U_eAXQTdPtztHaaT1','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T02:51:30.035Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"csrfToken\":\"630c8bbaddb4483b8f45637e50e2d59758bd42c9eb7dafb24b97c477f7bc82e2\"}','2026-12-24 04:51:30'),('dl62-bcli0yZjsuaqyGz_wcRUHCtxEMp','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T04:22:44.085Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"flash\":{}}','2026-12-24 06:22:44'),('Egy4HlL9H1GOt7KaDMRhWFPHl5FdLhVN','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T15:15:50.485Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"user\":{\"id\":9,\"name\":\"karem ali\",\"username\":\"karem.ali\",\"role\":\"admin\",\"repId\":null,\"warehouseId\":null,\"treasuryId\":null,\"permissions\":[\"aging.view\",\"audit.view\",\"car_balance.view\",\"cash_transfer.confirm\",\"cash_transfer.request\",\"collection.review\",\"customer_debt.view\",\"customer_statement.view\",\"customer.manage\",\"day_close.create\",\"expense.create\",\"forecast.approve\",\"forecast.propose\",\"forecast.view\",\"invoice_return.create\",\"invoice_return.review\",\"invoice_return.view\",\"invoice.create\",\"invoice.view\",\"issue_voucher.accept\",\"issue_voucher.approve\",\"issue_voucher.cancel\",\"issue_voucher.confirm\",\"issue_voucher.create\",\"issue_voucher.edit\",\"issue_voucher.reject\",\"issue_voucher.view\",\"lost_sales.view\",\"offline.toggle\",\"price.manage\",\"promotion.manage\",\"receipt_voucher.create\",\"receipt_voucher.view\",\"rep_daily_followup.view\",\"rep_statement.view\",\"rep_stocktake.review\",\"rep_stocktake.submit\",\"rep_transfer.cancel\",\"rep_transfer.complete\",\"rep_transfer.confirm\",\"rep_transfer.create\",\"rep_transfer.reject\",\"rep_transfer.view\",\"report.view\",\"return_voucher.create\",\"return_voucher.view\",\"roles.manage\",\"sales_stats.view\",\"settings.manage\",\"supplier_payment.approve\",\"supplier_payment.execute\",\"supplier_payment.request\",\"supplier_statement.view\",\"supplier.manage\",\"target.set\",\"transfer.create\",\"transfer.view\",\"treasury.view\",\"urgent_visit.assign\",\"users.manage\",\"visit.create\",\"visit.schedule\",\"warehouse_ledger.view\",\"warehouse.manage\",\"warehouse.view\"]},\"csrfToken\":\"f84e7f038fb0fa0fc2c95efcf0cfe74a57f37abd0530b12d1d69376a698e0314\",\"flash\":{}}','2026-12-24 17:16:59'),('EyMWfvXj2HffS7Rs-uNKfPfWfj3L1ylO','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T02:52:07.261Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"csrfToken\":\"9ec9bb92e9ab16b601846a3467c231ed4350e8fc361658c5f7f4572c5e45034d\"}','2026-12-24 04:52:07'),('FhPG97QVzl1F6QLOiFozEEsJkFZBg4lV','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T02:51:56.666Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"csrfToken\":\"f6b6c53366ed612cc21c5267be5d9bb889ebac551a5eea968af1008ed26e16f2\"}','2026-12-24 04:51:56'),('I4D6cDMeFkhS7MxvH3ExBPUE7d0STMEo','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T02:51:56.498Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"csrfToken\":\"1e98a8f09aab6490ea299f35194292d13e8fe9f83c79772534e3229a14bd08fa\",\"flash\":{}}','2026-12-24 04:51:56'),('Ic1urtkk-ioTSTrZ_Qvc1mnWr_nibz53','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T02:50:56.063Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"flash\":{}}','2026-12-24 04:50:56'),('KOfxuZcQQunvO0_3-ThhNc2F2SDDXkm0','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T02:52:35.962Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"user\":{\"id\":6,\"name\":\"سيد أحمد - مندوب\",\"username\":\"sayed.rep\",\"role\":\"rep\",\"repId\":1,\"warehouseId\":2,\"treasuryId\":2,\"permissions\":[\"car_balance.view\",\"cash_transfer.request\",\"customer_debt.view\",\"day_close.create\",\"forecast.propose\",\"forecast.view\",\"invoice_return.create\",\"invoice_return.view\",\"invoice.create\",\"invoice.view\",\"issue_voucher.accept\",\"issue_voucher.cancel\",\"issue_voucher.confirm\",\"issue_voucher.reject\",\"issue_voucher.view\",\"rep_stocktake.submit\",\"rep_transfer.cancel\",\"rep_transfer.complete\",\"rep_transfer.confirm\",\"rep_transfer.create\",\"rep_transfer.reject\",\"rep_transfer.view\",\"sales_stats.view\",\"treasury.view\",\"visit.create\"]},\"csrfToken\":\"14db6cea46fca6e6463070373b8558e29b3b0f3b700842270d9df24e8bcafaed\",\"flash\":{}}','2026-12-24 04:52:36'),('mOWx5_A8fqjjBTOL4Uk6W_3qFi0tSMZO','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T13:09:57.527Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"user\":{\"id\":1,\"name\":\"أدمن النظام\",\"username\":\"admin\",\"role\":\"admin\",\"repId\":null,\"warehouseId\":null,\"treasuryId\":null,\"permissions\":[\"aging.view\",\"audit.view\",\"car_balance.view\",\"cash_transfer.confirm\",\"cash_transfer.request\",\"collection.review\",\"customer_debt.view\",\"customer_statement.view\",\"customer.manage\",\"day_close.create\",\"expense.create\",\"forecast.approve\",\"forecast.propose\",\"forecast.view\",\"invoice_return.create\",\"invoice_return.review\",\"invoice_return.view\",\"invoice.create\",\"invoice.view\",\"issue_voucher.accept\",\"issue_voucher.approve\",\"issue_voucher.cancel\",\"issue_voucher.confirm\",\"issue_voucher.create\",\"issue_voucher.edit\",\"issue_voucher.reject\",\"issue_voucher.view\",\"lost_sales.view\",\"offline.toggle\",\"price.manage\",\"promotion.manage\",\"receipt_voucher.create\",\"receipt_voucher.view\",\"rep_daily_followup.view\",\"rep_statement.view\",\"rep_stocktake.review\",\"rep_stocktake.submit\",\"rep_transfer.cancel\",\"rep_transfer.complete\",\"rep_transfer.confirm\",\"rep_transfer.create\",\"rep_transfer.reject\",\"rep_transfer.view\",\"report.view\",\"return_voucher.create\",\"return_voucher.view\",\"roles.manage\",\"sales_stats.view\",\"settings.manage\",\"supplier_payment.approve\",\"supplier_payment.execute\",\"supplier_payment.request\",\"supplier_statement.view\",\"supplier.manage\",\"target.set\",\"transfer.create\",\"transfer.view\",\"treasury.view\",\"urgent_visit.assign\",\"users.manage\",\"visit.create\",\"visit.schedule\",\"warehouse_ledger.view\",\"warehouse.manage\",\"warehouse.view\"]},\"csrfToken\":\"0e91511f379a61ab956a47b5c2b656aa53c495e8954dfade8e2fb07f9fa03cbe\",\"flash\":{}}','2026-12-24 15:10:03'),('oNevkyNXp4z1gJSRh2tZI2dyQr-XmEqW','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T04:22:43.972Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"flash\":{}}','2026-12-24 06:22:43'),('qjJqJme2ZHJjwq8PpXEaW_pCTPNgeZGO','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T02:52:01.902Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"csrfToken\":\"9fd181486bd1d4f93f8ba7a096610b148e20213dae2b6f9bffc6e64669e0a1b4\",\"flash\":{}}','2026-12-24 04:52:01'),('QYc3TK8u1fn6T-Mvh7Rg06ISSCXgfwGv','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T02:51:40.063Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"csrfToken\":\"dcb449b22650306b90f5841d670dd9af40953db02e1ae4fff576eda636c39ccd\",\"flash\":{}}','2026-12-24 04:51:40'),('RJDOxnTDYp72xcfGUJJ_FICqBZ9HdUPP','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T12:34:31.789Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"flash\":{}}','2026-12-24 14:34:31'),('Tqf11fW0YXIDAVDF3F5G6N6FMJNfbYN0','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T02:51:45.808Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"csrfToken\":\"7bd9149f79dd7223ab835507abe7affe7611752e7b039efcfe52a6fed7a0904d\"}','2026-12-24 04:51:45'),('UA-nwEJOt31Y7l6hH_dqL829oOigyHHE','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T13:37:37.160Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"user\":{\"id\":6,\"name\":\"سيد أحمد - مندوب\",\"username\":\"sayed.rep\",\"role\":\"rep\",\"repId\":1,\"warehouseId\":2,\"treasuryId\":2,\"permissions\":[\"car_balance.view\",\"cash_transfer.request\",\"customer_debt.view\",\"day_close.create\",\"forecast.propose\",\"forecast.view\",\"invoice_return.create\",\"invoice_return.view\",\"invoice.create\",\"invoice.view\",\"issue_voucher.accept\",\"issue_voucher.cancel\",\"issue_voucher.confirm\",\"issue_voucher.reject\",\"issue_voucher.view\",\"rep_stocktake.submit\",\"rep_transfer.cancel\",\"rep_transfer.complete\",\"rep_transfer.confirm\",\"rep_transfer.create\",\"rep_transfer.reject\",\"rep_transfer.view\",\"sales_stats.view\",\"treasury.view\",\"visit.create\"]},\"csrfToken\":\"e3fa74c3c64e7b8a53c94a8a15596c5b7bbffd270b3fd287ff613279cc64c0fb\",\"flash\":{}}','2026-12-24 15:37:37'),('wkSqdTOlDS_u4srn25sr_wvrd1oP7qXk','{\"cookie\":{\"originalMaxAge\":28800000,\"expires\":\"2026-12-24T03:05:05.312Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"user\":{\"id\":7,\"name\":\"محمود علي - مندوب\",\"username\":\"mahmoud.rep\",\"role\":\"rep\",\"repId\":2,\"warehouseId\":3,\"treasuryId\":3,\"permissions\":[\"car_balance.view\",\"cash_transfer.request\",\"customer_debt.view\",\"day_close.create\",\"forecast.propose\",\"forecast.view\",\"invoice_return.create\",\"invoice_return.view\",\"invoice.create\",\"invoice.view\",\"issue_voucher.accept\",\"issue_voucher.cancel\",\"issue_voucher.confirm\",\"issue_voucher.reject\",\"issue_voucher.view\",\"rep_stocktake.submit\",\"rep_transfer.cancel\",\"rep_transfer.complete\",\"rep_transfer.confirm\",\"rep_transfer.create\",\"rep_transfer.reject\",\"rep_transfer.view\",\"sales_stats.view\",\"treasury.view\",\"visit.create\"]},\"csrfToken\":\"fab4ea1e7d20f5f7b6bdc2edef947bac91003f02e95cb993a53dad1ed6c83363\",\"flash\":{}}','2026-12-24 09:27:07');
/*!40000 ALTER TABLE `sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `settings`
--

DROP TABLE IF EXISTS `settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `settings` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `setting_key` varchar(64) NOT NULL,
  `setting_value` varchar(255) NOT NULL,
  `effective_from` date NOT NULL,
  `updated_by` int(10) unsigned DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_setting_key_date` (`setting_key`,`effective_from`),
  KEY `updated_by` (`updated_by`),
  CONSTRAINT `settings_ibfk_1` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `settings`
--

LOCK TABLES `settings` WRITE;
/*!40000 ALTER TABLE `settings` DISABLE KEYS */;
INSERT INTO `settings` VALUES (1,'inventory_cost_method','moving_average','2026-01-01',NULL,'2026-12-09 23:48:58'),(2,'visit_modes','both','2026-12-13',NULL,'2026-12-13 10:07:20'),(3,'offline_mode_enabled','0','2026-12-13',NULL,'2026-12-13 10:17:29'),(4,'visit_geofence_enabled','0','2026-01-01',NULL,'2026-12-13 23:04:58'),(5,'visit_geofence_radius_m','30','2026-01-01',NULL,'2026-12-13 23:04:58');
/*!40000 ALTER TABLE `settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `settlement_items`
--

DROP TABLE IF EXISTS `settlement_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `settlement_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `settlement_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `expected_qty` decimal(12,2) NOT NULL COMMENT 'عهدة - مبيعات - مرتجع',
  `actual_qty` decimal(12,2) NOT NULL COMMENT 'المرتجع فعلياً للمخزن',
  `variance_qty` decimal(12,2) GENERATED ALWAYS AS (`actual_qty` - `expected_qty`) STORED,
  PRIMARY KEY (`id`),
  KEY `settlement_id` (`settlement_id`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `settlement_items_ibfk_1` FOREIGN KEY (`settlement_id`) REFERENCES `settlements` (`id`) ON DELETE CASCADE,
  CONSTRAINT `settlement_items_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=26 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `settlement_items`
--

LOCK TABLES `settlement_items` WRITE;
/*!40000 ALTER TABLE `settlement_items` DISABLE KEYS */;
INSERT INTO `settlement_items` (`id`, `settlement_id`, `item_id`, `expected_qty`, `actual_qty`) VALUES (1,1,1,5.00,7.00),(2,2,2,48.00,48.00),(3,2,1,490.00,490.00),(4,2,3,554.00,554.00),(5,2,5,609.00,609.00),(6,2,4,5.00,5.00),(7,2,6,120.00,120.00),(8,3,2,38.00,38.00),(9,3,1,445.00,445.00),(10,3,3,539.00,539.00),(11,3,5,591.00,591.00),(12,3,4,0.00,0.00),(13,3,6,120.00,120.00);
/*!40000 ALTER TABLE `settlement_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `settlements`
--

DROP TABLE IF EXISTS `settlements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `settlements` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `rep_id` int(10) unsigned NOT NULL,
  `issue_voucher_id` int(10) unsigned DEFAULT NULL,
  `warehouse_id` int(10) unsigned DEFAULT NULL COMMENT 'مخزن المندوب اللي اتعمل جرده',
  `treasury_id` int(10) unsigned DEFAULT NULL COMMENT 'خزنة المندوب اللي اتعملت مطابقتها',
  `settlement_date` date NOT NULL,
  `system_cash` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'رصيد الخزنة حسب النظام',
  `counted_cash` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'النقدية الفعلية',
  `cash_variance` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `cash_remittance_id` int(10) unsigned DEFAULT NULL,
  `status` enum('open','closed') NOT NULL DEFAULT 'open',
  `closed_by` int(10) unsigned DEFAULT NULL COMMENT 'أمين المخزن',
  `closed_at` datetime DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `client_uuid` char(36) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_settlements_client_uuid` (`client_uuid`),
  KEY `rep_id` (`rep_id`),
  KEY `issue_voucher_id` (`issue_voucher_id`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `treasury_id` (`treasury_id`),
  KEY `cash_remittance_id` (`cash_remittance_id`),
  KEY `closed_by` (`closed_by`),
  CONSTRAINT `fk_set_treasury` FOREIGN KEY (`treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `fk_set_warehouse` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `settlements_ibfk_1` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `settlements_ibfk_2` FOREIGN KEY (`issue_voucher_id`) REFERENCES `issue_vouchers` (`id`),
  CONSTRAINT `settlements_ibfk_3` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `settlements_ibfk_4` FOREIGN KEY (`treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `settlements_ibfk_5` FOREIGN KEY (`cash_remittance_id`) REFERENCES `cash_remittances` (`id`),
  CONSTRAINT `settlements_ibfk_6` FOREIGN KEY (`closed_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `settlements`
--

LOCK TABLES `settlements` WRITE;
/*!40000 ALTER TABLE `settlements` DISABLE KEYS */;
INSERT INTO `settlements` VALUES (1,1,NULL,2,2,'2026-11-13',130.0000,100.0000,-30.0000,NULL,'closed',6,'2026-11-13 21:06:56','فحص','2026-11-13 21:06:56',NULL),(2,1,NULL,2,2,'2026-12-13',2827.8200,1500.0000,-1327.8200,NULL,'closed',6,'2026-12-13 16:26:03','اى حاجه','2026-12-13 16:26:03','43a4f0fa-a745-4749-be9e-5c256406b45e'),(3,1,NULL,2,2,'2026-12-16',4147.5000,4147.5000,0.0000,NULL,'closed',6,'2026-12-16 12:56:20',NULL,'2026-12-16 12:56:20','ef309c4b-16ba-40cc-82e9-927b99bb7797');
/*!40000 ALTER TABLE `settlements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `supplier_payment_requests`
--

DROP TABLE IF EXISTS `supplier_payment_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplier_payment_requests` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `request_no` varchar(30) NOT NULL,
  `supplier_id` int(10) unsigned NOT NULL,
  `treasury_id` int(10) unsigned NOT NULL,
  `amount` decimal(18,4) NOT NULL,
  `request_date` date NOT NULL,
  `reason` varchar(255) DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `status` enum('draft','pending_approval','approved','rejected','executed','cancelled') NOT NULL DEFAULT 'pending_approval',
  `requested_by` int(10) unsigned NOT NULL,
  `approved_by` int(10) unsigned DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `rejected_by` int(10) unsigned DEFAULT NULL,
  `rejected_at` datetime DEFAULT NULL,
  `rejection_reason` varchar(255) DEFAULT NULL,
  `executed_by` int(10) unsigned DEFAULT NULL,
  `executed_at` datetime DEFAULT NULL,
  `treasury_transaction_id` bigint(20) unsigned DEFAULT NULL,
  `journal_entry_id` bigint(20) unsigned DEFAULT NULL,
  `client_uuid` char(36) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `request_no` (`request_no`),
  UNIQUE KEY `uq_spr_client_uuid` (`client_uuid`),
  KEY `idx_spr_status_date` (`status`,`request_date`),
  KEY `idx_spr_supplier` (`supplier_id`),
  KEY `fk_spr_treasury` (`treasury_id`),
  KEY `fk_spr_requested_by` (`requested_by`),
  KEY `fk_spr_approved_by` (`approved_by`),
  KEY `fk_spr_journal` (`journal_entry_id`),
  CONSTRAINT `fk_spr_approved_by` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_spr_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`),
  CONSTRAINT `fk_spr_requested_by` FOREIGN KEY (`requested_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_spr_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`),
  CONSTRAINT `fk_spr_treasury` FOREIGN KEY (`treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `chk_spr_amount` CHECK (`amount` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_payment_requests`
--

LOCK TABLES `supplier_payment_requests` WRITE;
/*!40000 ALTER TABLE `supplier_payment_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `supplier_payment_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `suppliers`
--

DROP TABLE IF EXISTS `suppliers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `suppliers` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(200) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `balance` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `suppliers`
--

LOCK TABLES `suppliers` WRITE;
/*!40000 ALTER TABLE `suppliers` DISABLE KEYS */;
INSERT INTO `suppliers` VALUES (1,'شركة الأهرام للزيوت','0223456789','العاشر من رمضان',1053840.0000,1,'2026-11-13 21:06:44'),(2,'مطاحن مصر العليا للأرز','0223456790','المنيا',0.0000,1,'2026-11-13 21:06:44'),(3,'شركة النيل للمواد الغذائية','0223456791','العبور',0.0000,1,'2026-11-13 21:06:44'),(4,'شركة الأهرام للزيوت','0223456789','العاشر من رمضان',0.0000,1,'2026-12-23 20:50:01'),(5,'مطاحن مصر العليا للأرز','0223456790','المنيا',0.0000,1,'2026-12-23 20:50:01'),(6,'شركة النيل للمواد الغذائية','0223456791','العبور',0.0000,1,'2026-12-23 20:50:01');
/*!40000 ALTER TABLE `suppliers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `tax_rates`
--

DROP TABLE IF EXISTS `tax_rates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `tax_rates` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `tax_code` varchar(30) NOT NULL,
  `rate` decimal(9,4) NOT NULL,
  `effective_from` date NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `updated_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tax_code_date` (`tax_code`,`effective_from`),
  KEY `updated_by` (`updated_by`),
  CONSTRAINT `tax_rates_ibfk_1` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tax_rates`
--

LOCK TABLES `tax_rates` WRITE;
/*!40000 ALTER TABLE `tax_rates` DISABLE KEYS */;
INSERT INTO `tax_rates` VALUES (1,'STANDARD',10.0000,'2000-01-01',1,NULL,'2026-12-13 09:30:59'),(5,'STANDARD',14.0000,'2016-09-01',1,NULL,'2026-12-15 14:00:29'),(7,'STANDARD',0.0000,'2026-12-16',1,1,'2026-12-16 12:58:41');
/*!40000 ALTER TABLE `tax_rates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `transfer_notifications`
--

DROP TABLE IF EXISTS `transfer_notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `transfer_notifications` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `transfer_order_id` int(10) unsigned NOT NULL COMMENT '?????????????? ?????????????? ??????????????',
  `recipient_type` enum('rep','warehouse_master') NOT NULL COMMENT 'from: rep or warehouse_master',
  `recipient_id` int(10) unsigned NOT NULL COMMENT 'ID of the recipient rep or warehouse_master',
  `title` varchar(100) NOT NULL COMMENT 'Arabic title',
  `message_body` text NOT NULL COMMENT 'Arabic message; MUST NOT contain the secret code',
  `is_read` tinyint(1) NOT NULL DEFAULT 0 COMMENT '0=unread, 1=read',
  `read_at` datetime DEFAULT NULL COMMENT 'When mark-as-read occurred',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_transfer` (`transfer_order_id`),
  KEY `idx_recipient` (`recipient_type`,`recipient_id`),
  KEY `idx_read` (`is_read`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Notifications for transfer events. MUST NOT contain the secret code. Triggers on create/complete/cancel/edit.';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `transfer_notifications`
--

LOCK TABLES `transfer_notifications` WRITE;
/*!40000 ALTER TABLE `transfer_notifications` DISABLE KEYS */;
/*!40000 ALTER TABLE `transfer_notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `transfer_orders`
--

DROP TABLE IF EXISTS `transfer_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `transfer_orders` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` char(6) NOT NULL COMMENT '?????? temporarY 6 ?????????? ??????Verify',
  `code_hash` varchar(64) NOT NULL COMMENT 'SHA256 hash of the code; plain shown once to receiver only',
  `code_attempts` int(10) unsigned NOT NULL DEFAULT 0 COMMENT 'Counter of failed entries; after 5, input blocked 10 min',
  `code_blocked_until` datetime DEFAULT NULL COMMENT '?????? ?????? ???????? ?????????????? ?????????? (10 min after 5 failures)',
  `status` enum('pending','completed','cancelled') NOT NULL DEFAULT 'pending' COMMENT 'No in_transit/rejected/pending_rep: only pending???completed/cancelled',
  `direction` enum('warehouse???rep','rep???rep') NOT NULL COMMENT 'Direction of transfer',
  `sender_id` int(10) unsigned NOT NULL COMMENT 'User ID (warehouse_master) or Rep ID who created',
  `receiver_id` int(10) unsigned NOT NULL COMMENT 'Rep ID or Warehouse ID who receives',
  `items_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL COMMENT 'Array of {item_id, qty, unit_cost_snapshotted}' CHECK (json_valid(`items_json`)),
  `reserved_qty` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'Total qty reserved on sender during pending',
  `document_ref` varchar(100) DEFAULT NULL COMMENT 'Reference to related document (invoice #, voucher #)',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `completed_at` datetime DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `created_by` int(10) unsigned NOT NULL COMMENT 'Who created the transfer',
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_code_hash` (`code_hash`),
  KEY `idx_status` (`status`),
  KEY `sender_receiver` (`sender_id`,`receiver_id`),
  KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='?????????? ?????? ?????????????? ?????? ???????????? ?????????????????? ???? ?????? ????????????????. ????????????: pending/completed/cancelled ??????. No in_transit/rejected/pending_rep.';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `transfer_orders`
--

LOCK TABLES `transfer_orders` WRITE;
/*!40000 ALTER TABLE `transfer_orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `transfer_orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `transfer_settlements`
--

DROP TABLE IF EXISTS `transfer_settlements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `transfer_settlements` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `transfer_order_id` int(10) unsigned NOT NULL COMMENT '?????????????? ??????????????',
  `rep_id` int(10) unsigned NOT NULL COMMENT ' rep involved',
  `type` enum('goods','cash') NOT NULL DEFAULT 'goods' COMMENT 'Type of settlement',
  `description` varchar(255) NOT NULL COMMENT 'Reason for settlement',
  `value` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'Value at settlement price (selling price snapshotted)',
  `cash_difference` decimal(18,4) DEFAULT 0.0000 COMMENT 'Difference between selling price and cost, recorded separately from revenue',
  `status` enum('pending','recorded') NOT NULL DEFAULT 'pending' COMMENT 'Settlement status',
  `recorded_by` int(10) unsigned DEFAULT NULL COMMENT 'Who recorded the settlement',
  `recorded_at` datetime DEFAULT NULL COMMENT 'When the settlement was finalized',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_transfer_rep` (`transfer_order_id`,`rep_id`),
  KEY `idx_transfer` (`transfer_order_id`),
  KEY `idx_rep` (`rep_id`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Settlement tracking for transfer orders. Separate from the existing settlements feature.';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `transfer_settlements`
--

LOCK TABLES `transfer_settlements` WRITE;
/*!40000 ALTER TABLE `transfer_settlements` DISABLE KEYS */;
/*!40000 ALTER TABLE `transfer_settlements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `transfer_voucher_items`
--

DROP TABLE IF EXISTS `transfer_voucher_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `transfer_voucher_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `transfer_voucher_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `qty` decimal(12,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `transfer_voucher_id` (`transfer_voucher_id`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `transfer_voucher_items_ibfk_1` FOREIGN KEY (`transfer_voucher_id`) REFERENCES `transfer_vouchers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `transfer_voucher_items_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `transfer_voucher_items`
--

LOCK TABLES `transfer_voucher_items` WRITE;
/*!40000 ALTER TABLE `transfer_voucher_items` DISABLE KEYS */;
INSERT INTO `transfer_voucher_items` VALUES (1,1,2,5.00),(3,3,2,5.00),(5,5,2,3.00),(6,5,2,3.00),(7,6,2,4.00);
/*!40000 ALTER TABLE `transfer_voucher_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `transfer_vouchers`
--

DROP TABLE IF EXISTS `transfer_vouchers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `transfer_vouchers` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `voucher_no` varchar(30) NOT NULL,
  `from_warehouse_id` int(10) unsigned NOT NULL,
  `to_warehouse_id` int(10) unsigned NOT NULL,
  `status` enum('pending','completed') NOT NULL DEFAULT 'pending',
  `voucher_date` date NOT NULL,
  `client_uuid` char(36) DEFAULT NULL COMMENT 'مفتاح منع تكرار طلب التحويل',
  `created_by` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `voucher_no` (`voucher_no`),
  UNIQUE KEY `uq_transfer_vouchers_client_uuid` (`client_uuid`),
  KEY `from_warehouse_id` (`from_warehouse_id`),
  KEY `to_warehouse_id` (`to_warehouse_id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `transfer_vouchers_ibfk_1` FOREIGN KEY (`from_warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `transfer_vouchers_ibfk_2` FOREIGN KEY (`to_warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `transfer_vouchers_ibfk_3` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `transfer_vouchers`
--

LOCK TABLES `transfer_vouchers` WRITE;
/*!40000 ALTER TABLE `transfer_vouchers` DISABLE KEYS */;
INSERT INTO `transfer_vouchers` VALUES (1,'TRF-2026-000001',1,3,'completed','2026-11-13',NULL,3,'2026-11-13 21:06:56'),(3,'TRF-2026-000002',1,3,'completed','2026-12-09',NULL,3,'2026-12-09 19:37:45'),(5,'TRF-2026-000003',1,2,'completed','2026-12-18',NULL,1,'2026-12-18 22:15:57'),(6,'TRF-2026-000004',1,2,'completed','2026-12-19',NULL,1,'2026-12-19 10:01:47');
/*!40000 ALTER TABLE `transfer_vouchers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `treasuries`
--

DROP TABLE IF EXISTS `treasuries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `treasuries` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `code` varchar(20) NOT NULL,
  `type` enum('main','rep') NOT NULL DEFAULT 'main',
  `rep_id` int(10) unsigned DEFAULT NULL COMMENT 'لو خزنة مندوب',
  `balance` decimal(18,4) NOT NULL DEFAULT 0.0000 COMMENT 'الرصيد اللحظي',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  UNIQUE KEY `rep_id` (`rep_id`),
  CONSTRAINT `treasuries_ibfk_1` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `treasuries`
--

LOCK TABLES `treasuries` WRITE;
/*!40000 ALTER TABLE `treasuries` DISABLE KEYS */;
INSERT INTO `treasuries` VALUES (1,'الخزنة الرئيسية - المحاسب','TR-MAIN','main',NULL,1700.0000,1,'2026-11-13 21:06:44'),(2,'خزنة سيد أحمد','TR-1','rep',1,27865.5825,1,'2026-11-13 21:06:44'),(3,'خزنة محمود علي','REP-2','rep',2,11429.3500,1,'2026-11-13 21:06:44');
/*!40000 ALTER TABLE `treasuries` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `treasury_daily_closings`
--

DROP TABLE IF EXISTS `treasury_daily_closings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `treasury_daily_closings` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `treasury_id` int(10) unsigned NOT NULL,
  `closing_date` date NOT NULL,
  `opening_balance` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `total_collected` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `total_paid_out` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `closing_balance` decimal(18,4) NOT NULL DEFAULT 0.0000,
  `status` enum('closed','reopened') NOT NULL DEFAULT 'closed',
  `closed_by` int(10) unsigned NOT NULL,
  `closed_at` datetime NOT NULL DEFAULT current_timestamp(),
  `notes` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_treasury_date` (`treasury_id`,`closing_date`),
  KEY `closed_by` (`closed_by`),
  CONSTRAINT `treasury_daily_closings_ibfk_1` FOREIGN KEY (`treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `treasury_daily_closings_ibfk_2` FOREIGN KEY (`closed_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `treasury_daily_closings`
--

LOCK TABLES `treasury_daily_closings` WRITE;
/*!40000 ALTER TABLE `treasury_daily_closings` DISABLE KEYS */;
INSERT INTO `treasury_daily_closings` VALUES (1,2,'2026-11-13',0.0000,1589.3500,130.0000,1459.3500,'closed',1,'2026-11-13 22:50:42',NULL),(3,1,'2026-12-09',100.0000,0.0000,0.0000,100.0000,'closed',1,'2026-12-09 14:06:24',NULL);
/*!40000 ALTER TABLE `treasury_daily_closings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `treasury_transactions`
--

DROP TABLE IF EXISTS `treasury_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `treasury_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `from_treasury_id` int(10) unsigned DEFAULT NULL COMMENT 'NULL = نقدية داخلة من بره (بيع كاش)',
  `to_treasury_id` int(10) unsigned DEFAULT NULL COMMENT 'NULL = نقدية خارجة لبره (مصروف/عجز)',
  `amount` decimal(18,4) NOT NULL,
  `transaction_type` enum('opening','sale_cash','sale_return_cash','collection','remittance','expense','settlement_variance','adjustment') NOT NULL,
  `reference_table` varchar(50) DEFAULT NULL,
  `reference_id` int(10) unsigned DEFAULT NULL,
  `transaction_date` date NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `from_treasury_id` (`from_treasury_id`),
  KEY `to_treasury_id` (`to_treasury_id`),
  KEY `created_by` (`created_by`),
  KEY `idx_tt_date` (`transaction_date`),
  KEY `idx_tt_ref` (`reference_table`,`reference_id`),
  CONSTRAINT `treasury_transactions_ibfk_1` FOREIGN KEY (`from_treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `treasury_transactions_ibfk_2` FOREIGN KEY (`to_treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `treasury_transactions_ibfk_3` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=55 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `treasury_transactions`
--

LOCK TABLES `treasury_transactions` WRITE;
/*!40000 ALTER TABLE `treasury_transactions` DISABLE KEYS */;
INSERT INTO `treasury_transactions` VALUES (1,NULL,2,130.0000,'sale_cash','invoices',1,'2026-11-13','فاتورة كاش INV-2026-000001',6,'2026-11-13 21:06:56'),(2,2,NULL,30.0000,'settlement_variance','settlements',1,'2026-11-13','فرق جرد خزنة المندوب',6,'2026-11-13 21:06:56'),(3,2,1,100.0000,'remittance','cash_remittances',1,'2026-11-13','توريد نقدية CR-2026-000001',6,'2026-11-13 21:06:56'),(4,NULL,2,66.8800,'sale_cash','invoices',3,'2026-11-13','فاتورة كاش INV-2026-000003',6,'2026-11-13 21:06:57'),(5,NULL,2,273.0000,'sale_cash','invoices',4,'2026-11-13','فاتورة كاش INV-2026-000004',6,'2026-11-13 21:06:57'),(6,NULL,2,382.7200,'sale_cash','invoices',5,'2026-11-13','فاتورة كاش INV-2026-000005',6,'2026-11-13 21:06:57'),(7,NULL,2,572.0000,'sale_cash','invoices',6,'2026-11-13','فاتورة كاش INV-2026-000006',6,'2026-11-13 21:06:57'),(8,NULL,2,61.7500,'sale_cash','invoices',7,'2026-11-13','فاتورة كاش INV-2026-000007',6,'2026-11-13 21:06:57'),(9,NULL,2,65.0000,'sale_cash','invoices',8,'2026-11-13','فاتورة كاش INV-2026-000008',6,'2026-11-13 21:06:57'),(10,NULL,2,38.0000,'sale_cash','invoices',9,'2026-11-13','فاتورة كاش INV-2026-000009',6,'2026-11-13 21:06:57'),(11,NULL,2,76.0000,'sale_cash','invoices',10,'2026-11-13','فاتورة كاش INV-2026-000010',6,'2026-11-13 23:54:08'),(12,NULL,2,273.0000,'sale_cash','invoices',11,'2026-11-13','فاتورة كاش INV-2026-000011',6,'2026-11-13 23:54:08'),(13,NULL,2,382.7200,'sale_cash','invoices',12,'2026-11-13','فاتورة كاش INV-2026-000012',6,'2026-11-13 23:54:08'),(14,NULL,2,572.0000,'sale_cash','invoices',13,'2026-11-13','فاتورة كاش INV-2026-000013',6,'2026-11-13 23:54:08'),(15,NULL,2,61.7500,'sale_cash','invoices',14,'2026-11-13','فاتورة كاش INV-2026-000014',6,'2026-11-13 23:54:08'),(16,NULL,2,65.0000,'sale_cash','invoices',15,'2026-11-13','فاتورة كاش INV-2026-000015',6,'2026-11-13 23:54:08'),(17,NULL,2,38.0000,'sale_cash','invoices',16,'2026-11-13','فاتورة كاش INV-2026-000016',6,'2026-11-13 23:54:08'),(18,2,1,100.0000,'remittance','cash_remittances',2,'2026-12-09','توريد نقدية CR-2026-000002',6,'2026-12-09 19:37:45'),(19,2,NULL,1327.8200,'settlement_variance','settlements',2,'2026-12-13','فرق جرد خزنة المندوب',6,'2026-12-13 16:26:03'),(20,2,1,1500.0000,'remittance','cash_remittances',3,'2026-12-14','تأكيد توريد نقدية CR-2026-000003',1,'2026-12-14 10:28:05'),(21,NULL,2,1535.0000,'sale_cash','invoices',17,'2026-12-15','فاتورة كاش INV-2026-000017',6,'2026-12-15 18:58:02'),(22,NULL,2,2612.5000,'sale_cash','invoices',18,'2026-12-15','فاتورة كاش INV-2026-000018',6,'2026-12-15 18:58:02'),(25,NULL,2,750.5190,'sale_cash','invoices',22,'2026-12-16','فاتورة كاش INV-2026-000022',6,'2026-12-16 21:20:12'),(26,2,NULL,172.7365,'sale_return_cash','invoice_returns',1,'2026-12-16','مرتجع كاش RET-2026-000001',6,'2026-12-16 21:20:12'),(27,NULL,2,16980.0000,'sale_cash','invoices',24,'2026-12-19','فاتورة كاش INV-2026-000024',6,'2026-12-19 16:38:49'),(28,NULL,2,195.0000,'collection','customer_receipts',1,'2026-12-19','تحصيل REC-2026-000002',6,'2026-12-19 16:38:49'),(29,2,NULL,2320.0000,'sale_return_cash','invoice_returns',2,'2026-12-19','مرتجع كاش RET-2026-000002',6,'2026-12-19 16:38:49'),(30,NULL,2,3888.3500,'sale_cash','invoices',26,'2026-12-20','فاتورة كاش INV-2026-000025',6,'2026-12-20 15:14:09'),(31,2,NULL,303.0500,'sale_return_cash','invoice_returns',4,'2026-12-20','مرتجع كاش RET-2026-000003',6,'2026-12-20 15:14:09'),(32,NULL,3,914.7600,'sale_cash','invoices',28,'2026-12-20','فاتورة كاش INV-2026-000027',7,'2026-12-20 20:38:56'),(33,NULL,2,5480.0000,'sale_cash','invoices',32,'2026-12-22','فاتورة كاش INV-2026-000031',6,'2026-12-22 00:16:28'),(34,2,NULL,1560.0000,'sale_return_cash','invoice_returns',5,'2026-12-22','مرتجع كاش RET-2026-000004',6,'2026-12-22 00:16:28'),(35,NULL,3,1235.1100,'sale_cash','invoices',33,'2026-12-22','فاتورة كاش INV-2026-000032',7,'2026-12-22 23:20:47'),(36,NULL,3,3345.3000,'sale_cash','invoices',34,'2026-12-22','فاتورة كاش INV-2026-000033',7,'2026-12-22 23:57:16'),(37,3,NULL,122.8500,'sale_return_cash','invoice_returns',6,'2026-12-22','مرتجع كاش RET-2026-000005',7,'2026-12-22 23:57:16'),(38,3,NULL,60.4800,'sale_return_cash','invoice_returns',7,'2026-12-22','مرتجع كاش RET-2026-000006',7,'2026-12-22 23:57:16'),(39,NULL,3,192.7800,'sale_cash','invoices',35,'2026-12-23','فاتورة كاش INV-2026-000034',7,'2026-12-23 00:00:06'),(40,3,NULL,274.0500,'sale_return_cash','invoice_returns',8,'2026-12-23','مرتجع كاش RET-2026-000007',7,'2026-12-23 00:00:06'),(41,NULL,3,2050.6500,'sale_cash','invoices',37,'2026-12-23','فاتورة كاش INV-2026-000035',7,'2026-12-23 00:16:15'),(42,NULL,3,412.3000,'sale_cash','invoices',39,'2026-12-23','فاتورة كاش INV-2026-000036',7,'2026-12-23 00:22:22'),(43,3,NULL,275.5000,'sale_return_cash','invoice_returns',9,'2026-12-23','مرتجع كاش RET-2026-000008',7,'2026-12-23 00:22:22'),(44,NULL,3,2061.5000,'sale_cash','invoices',40,'2026-12-23','فاتورة كاش INV-2026-000037',7,'2026-12-23 01:06:02'),(45,3,NULL,123.5000,'sale_return_cash','invoice_returns',10,'2026-12-23','مرتجع كاش RET-2026-000009',7,'2026-12-23 01:06:02'),(46,NULL,3,410.0000,'collection','customer_receipts',3,'2026-12-23','تحصيل REC-2026-000003',7,'2026-12-23 09:08:56'),(47,NULL,2,1560.0000,'sale_cash','invoices',44,'2026-12-23','فاتورة كاش INV-2026-000041',6,'2026-12-23 13:32:04'),(48,NULL,2,780.0000,'sale_cash','invoices',45,'2026-12-23','فاتورة كاش INV-2026-000042',6,'2026-12-23 13:32:04'),(49,2,NULL,780.0000,'sale_return_cash','invoice_returns',14,'2026-12-23','مرتجع كاش RET-2026-000013',6,'2026-12-23 13:32:04'),(50,2,NULL,780.0000,'sale_return_cash','invoice_returns',15,'2026-12-23','مرتجع كاش RET-2026-000014',6,'2026-12-23 13:32:04'),(54,NULL,3,1663.3300,'collection','customer_receipts',4,'2026-12-24','تحصيل REC-2026-000004',7,'2026-12-24 07:04:34');
/*!40000 ALTER TABLE `treasury_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `treasury_transfers`
--

DROP TABLE IF EXISTS `treasury_transfers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `treasury_transfers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `transfer_no` varchar(30) NOT NULL,
  `from_treasury_id` int(10) unsigned NOT NULL,
  `to_treasury_id` int(10) unsigned NOT NULL,
  `amount` decimal(18,4) NOT NULL,
  `transfer_date` date NOT NULL,
  `status` enum('pending','confirmed','rejected','cancelled') NOT NULL DEFAULT 'pending',
  `notes` varchar(255) DEFAULT NULL,
  `requested_by` int(10) unsigned NOT NULL,
  `confirmed_by` int(10) unsigned DEFAULT NULL,
  `confirmed_at` datetime DEFAULT NULL,
  `rejected_by` int(10) unsigned DEFAULT NULL,
  `rejected_at` datetime DEFAULT NULL,
  `rejection_reason` varchar(255) DEFAULT NULL,
  `out_transaction_id` bigint(20) unsigned DEFAULT NULL,
  `in_transaction_id` bigint(20) unsigned DEFAULT NULL,
  `journal_entry_id` bigint(20) unsigned DEFAULT NULL,
  `client_uuid` char(36) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `transfer_no` (`transfer_no`),
  UNIQUE KEY `uq_tt_client_uuid` (`client_uuid`),
  KEY `idx_tt_status_date` (`status`,`transfer_date`),
  KEY `idx_tt_from` (`from_treasury_id`),
  KEY `idx_tt_to` (`to_treasury_id`),
  KEY `fk_tt_requested_by` (`requested_by`),
  CONSTRAINT `fk_tt_from` FOREIGN KEY (`from_treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `fk_tt_requested_by` FOREIGN KEY (`requested_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_tt_to` FOREIGN KEY (`to_treasury_id`) REFERENCES `treasuries` (`id`),
  CONSTRAINT `chk_tt_amount` CHECK (`amount` > 0),
  CONSTRAINT `chk_tt_distinct` CHECK (`from_treasury_id` <> `to_treasury_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `treasury_transfers`
--

LOCK TABLES `treasury_transfers` WRITE;
/*!40000 ALTER TABLE `treasury_transfers` DISABLE KEYS */;
/*!40000 ALTER TABLE `treasury_transfers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_roles`
--

DROP TABLE IF EXISTS `user_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_roles` (
  `user_id` int(10) unsigned NOT NULL,
  `role_id` int(10) unsigned NOT NULL,
  `scope` enum('all','team','own') NOT NULL,
  `assigned_by` int(10) unsigned DEFAULT NULL,
  `assigned_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`user_id`,`role_id`),
  KEY `idx_user_roles_role` (`role_id`,`user_id`),
  KEY `assigned_by` (`assigned_by`),
  CONSTRAINT `user_roles_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `user_roles_ibfk_2` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`),
  CONSTRAINT `user_roles_ibfk_3` FOREIGN KEY (`assigned_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_roles`
--

LOCK TABLES `user_roles` WRITE;
/*!40000 ALTER TABLE `user_roles` DISABLE KEYS */;
INSERT INTO `user_roles` VALUES (1,1,'all',NULL,'2026-12-09 19:37:13'),(2,4,'all',1,'2026-12-17 00:26:30'),(3,5,'all',NULL,'2026-12-09 19:37:13'),(4,2,'all',1,'2026-12-17 00:23:27'),(5,6,'all',1,'2026-12-21 16:45:34'),(6,10,'own',1,'2026-12-17 13:30:23'),(7,10,'own',1,'2026-12-17 13:30:13'),(8,9,'all',NULL,'2026-12-09 19:37:13'),(9,1,'all',NULL,'2026-12-23 20:50:01'),(9,3,'team',1,'2026-12-17 14:24:21');
/*!40000 ALTER TABLE `user_roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_warehouses`
--

DROP TABLE IF EXISTS `user_warehouses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_warehouses` (
  `user_id` int(10) unsigned NOT NULL,
  `warehouse_id` int(10) unsigned NOT NULL,
  `assigned_by` int(10) unsigned DEFAULT NULL,
  `assigned_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`user_id`,`warehouse_id`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `assigned_by` (`assigned_by`),
  CONSTRAINT `user_warehouses_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `user_warehouses_ibfk_2` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `user_warehouses_ibfk_3` FOREIGN KEY (`assigned_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_warehouses`
--

LOCK TABLES `user_warehouses` WRITE;
/*!40000 ALTER TABLE `user_warehouses` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_warehouses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `username` varchar(100) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('admin','warehouse_manager','warehouse_keeper','sales_manager','accountant','finance_manager','rep') NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `phone` (`phone`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
  INSERT INTO `users` VALUES (1,'أدمن النظام','01000000001','admin','$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm','admin',1,'2026-11-13 21:06:44','2026-12-14 09:50:12'),(2,'عمرو مدير المخزن','01000000002','amr.wm','$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm','warehouse_manager',1,'2026-11-13 21:06:44','2026-12-17 00:26:30'),(3,'حسام أمين المخزن','01000000003','hossam.wk','$2a$10$mivHuqdbp1uM/zBaXwaXaOr5n0djv4otq2EvqhcrYlOBLByJwrdIO','warehouse_keeper',1,'2026-11-13 21:06:44','2026-12-17 00:28:47'),(4,'ا حسن عقل','0100','hassan.akl','$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm','sales_manager',1,'2026-11-13 21:06:44','2026-12-17 00:23:27'),(5,'محمد نبيل','01000000005','mohamed.acc','$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm','accountant',1,'2026-11-13 21:06:44','2026-12-21 16:45:34'),(6,'سيد أحمد - مندوب','01000000006','sayed.rep','$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm','rep',1,'2026-11-13 21:06:44','2026-11-13 21:06:44'),(7,'محمود علي - مندوب','01000000007','mahmoud.rep','$2a$10$49ytPmJBW07FANQROzYNDuRFYL5Hi4TNU7OOFTTUiGF9f0MzPosVm','rep',1,'2026-11-13 21:06:44','2026-11-13 21:06:44'),(8,'مدير مالي','01000000008','finance.manager','$2a$10$LgGT.BR44Pi6r57HWDYbHuQ3L4rN8Rqc6j7GOH3QKJC7V.CjLIVkO','finance_manager',1,'2026-12-09 14:01:52','2026-12-09 14:01:52'),(9,'karem ali','0103265498755','karem.ali','$2a$10$76SQ9rCvfC.1G/Nq/pcF2OSXjIwmsucUl.E9cz4kRx.10SuX9Ljaq','admin',1,'2026-12-17 13:07:03','2026-12-20 14:33:31');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `visits`
--

DROP TABLE IF EXISTS `visits`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `visits` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `visit_no` varchar(30) NOT NULL,
  `rep_id` int(10) unsigned NOT NULL,
  `customer_id` int(10) unsigned NOT NULL,
  `visit_date` date DEFAULT NULL,
  `visit_type` enum('scheduled','unscheduled') NOT NULL DEFAULT 'unscheduled',
  `scheduled_for` datetime DEFAULT NULL,
  `status` enum('scheduled','open','completed','cancelled') NOT NULL DEFAULT 'open',
  `is_urgent` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'زيارة عاجلة مكلف بها المندوب',
  `checkin_latitude` decimal(10,7) DEFAULT NULL COMMENT 'خط عرض المندوب لحظة فتح الزيارة',
  `checkin_longitude` decimal(10,7) DEFAULT NULL COMMENT 'خط طول المندوب لحظة فتح الزيارة',
  `checkin_accuracy_m` decimal(10,2) DEFAULT NULL COMMENT 'دقة قراءة الموقع بالمتر',
  `checkin_distance_m` decimal(10,2) DEFAULT NULL COMMENT 'المسافة عن موقع العميل بالمتر',
  `client_uuid` char(36) DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `closed_at` datetime DEFAULT NULL,
  `completed_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `visit_no` (`visit_no`),
  UNIQUE KEY `uq_visits_client_uuid` (`client_uuid`),
  KEY `created_by` (`created_by`),
  KEY `idx_visit_rep_date` (`rep_id`,`visit_date`),
  KEY `idx_visit_customer` (`customer_id`),
  KEY `idx_visit_rep_schedule` (`rep_id`,`status`,`scheduled_for`),
  KEY `fk_visits_completed_by` (`completed_by`),
  KEY `idx_visit_urgent_rep_status` (`is_urgent`,`rep_id`,`status`,`visit_date`),
  CONSTRAINT `fk_visits_completed_by` FOREIGN KEY (`completed_by`) REFERENCES `users` (`id`),
  CONSTRAINT `visits_ibfk_1` FOREIGN KEY (`rep_id`) REFERENCES `reps` (`id`),
  CONSTRAINT `visits_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `visits_ibfk_3` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=27 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `visits`
--

LOCK TABLES `visits` WRITE;
/*!40000 ALTER TABLE `visits` DISABLE KEYS */;
INSERT INTO `visits` VALUES (1,'VIS-2026-000001',1,2,'2026-12-13','unscheduled',NULL,'cancelled',0,NULL,NULL,NULL,NULL,'8e9ff3a5-9861-4aae-820a-ff6324cba36d',NULL,6,'2026-12-15 19:33:37',NULL,'2026-12-13 14:17:37'),(2,'VIS-2026-000002',1,1,'2026-12-13','unscheduled',NULL,'cancelled',0,NULL,NULL,NULL,NULL,'47584db4-10b0-4ede-8be6-06414a792dee',NULL,6,'2026-12-16 02:09:24',NULL,'2026-12-13 21:52:35'),(3,'VIS-2026-000003',1,3,'2026-12-13','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'85ec2ba6-a35f-4513-bd9f-75f6edd3747b',NULL,6,'2026-12-15 18:58:02',6,'2026-12-13 23:30:41'),(4,'VIS-2026-000004',1,1,'2026-12-15','unscheduled',NULL,'cancelled',0,NULL,NULL,NULL,NULL,'2c79291e-519c-44bd-8fd9-4ed15e4d78ce',NULL,6,'2026-12-16 02:08:58',NULL,'2026-12-15 19:25:45'),(5,'VIS-2026-000005',1,3,'2026-12-16','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'d4ea3d41-ea65-4afb-aa2b-b2591e541317',NULL,6,'2026-12-16 21:20:12',6,'2026-12-16 02:09:41'),(6,'VIS-2026-000006',1,2,'2026-12-17','unscheduled',NULL,'completed',1,NULL,NULL,NULL,NULL,NULL,'ضروره توريد بضاعه',9,'2026-12-19 16:38:49',6,'2026-12-17 15:46:17'),(7,'VIS-2026-000007',1,3,'2026-12-19','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'09498836-2204-4485-93ba-0547cf74cbec',NULL,6,'2026-12-20 15:14:09',6,'2026-12-19 22:37:36'),(8,'VIS-2026-000008',1,1,'2026-12-20','unscheduled',NULL,'cancelled',0,NULL,NULL,NULL,NULL,NULL,NULL,6,'2026-12-20 20:11:57',NULL,'2026-12-20 16:35:39'),(9,'VIS-2026-000009',2,4,'2026-12-20','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'bf0e453a-d883-440e-9b50-8e41d22ee272',NULL,7,'2026-12-20 20:38:56',7,'2026-12-20 20:15:32'),(10,'VIS-2026-000010',1,3,'2026-12-20','unscheduled',NULL,'cancelled',0,NULL,NULL,NULL,NULL,'22faaf92-3821-4961-a343-c6a93f6db068',NULL,6,'2026-12-20 22:08:10',NULL,'2026-12-20 21:48:30'),(11,'VIS-2026-000011',1,1,'2026-12-20','unscheduled',NULL,'cancelled',0,NULL,NULL,NULL,NULL,'32e70c59-88e1-45d0-8841-f5a1544fd542',NULL,6,'2026-12-20 22:55:20',NULL,'2026-12-20 22:08:16'),(12,'VIS-2026-000012',1,3,'2026-12-20','unscheduled',NULL,'cancelled',0,NULL,NULL,NULL,NULL,'211976a6-b271-46b2-82e1-d4034589bc11',NULL,6,'2026-12-20 23:04:10',NULL,'2026-12-20 22:55:27'),(13,'VIS-2026-000013',1,2,'2026-12-20','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'0596fa1d-fa72-4f91-90c0-402cafdc1477',NULL,6,'2026-12-22 00:16:28',6,'2026-12-20 23:04:17'),(14,'VIS-2026-000014',2,4,'2026-12-20','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'d26baa65-64fe-4c71-86ea-41b3e59e061c',NULL,7,'2026-12-22 23:20:47',7,'2026-12-20 23:33:46'),(15,'VIS-2026-000015',2,4,'2026-12-22','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'0a0622e5-2300-41dc-96ec-c72e0c1b2db7',NULL,7,'2026-12-22 23:57:16',7,'2026-12-22 23:21:17'),(16,'VIS-2026-000016',2,4,'2026-12-22','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'c450c448-ef0e-4cba-873c-31cc4a59f9e8',NULL,7,'2026-12-23 00:00:06',7,'2026-12-22 23:59:13'),(17,'VIS-2026-000017',2,4,'2026-12-23','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'81b01c72-ca06-481b-a625-e7e3e717a3ca',NULL,7,'2026-12-23 00:16:15',7,'2026-12-23 00:16:02'),(18,'VIS-2026-000018',2,5,'2026-12-23','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'2fcd5e75-0aae-47b8-a609-0c0ad9efd046',NULL,7,'2026-12-23 00:22:22',7,'2026-12-23 00:21:38'),(19,'VIS-2026-000019',2,5,'2026-12-23','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'090882d4-2757-45e6-82b4-61618cf25c58',NULL,7,'2026-12-23 01:06:02',7,'2026-12-23 01:05:03'),(20,'VIS-2026-000020',2,4,'2026-12-23','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'08549eaf-0048-4d9e-872d-2882d69aeb01',NULL,7,'2026-12-23 09:08:56',7,'2026-12-23 01:11:05'),(21,'VIS-2026-000021',2,5,'2026-12-23','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'e2cf95a9-b300-40fb-b245-c93a5e3ebc3b',NULL,7,'2026-12-23 09:11:35',7,'2026-12-23 09:11:25'),(22,'VIS-2026-000022',2,5,'2026-12-23','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'472b0f49-4a00-4b48-a83f-67d88a155364',NULL,7,'2026-12-23 21:10:49',7,'2026-12-23 12:49:34'),(23,'VIS-2026-000023',1,1,'2026-12-23','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,NULL,'زيارة اختبار',6,'2026-12-23 13:32:04',6,'2026-12-23 13:32:04'),(24,'VIS-2026-000024',1,1,'2026-12-23','unscheduled',NULL,'cancelled',0,NULL,NULL,NULL,NULL,NULL,'زيارة للإلغاء',6,'2026-12-23 13:32:04',NULL,'2026-12-23 13:32:04'),(25,'VIS-2026-000025',1,1,'2026-12-23','unscheduled',NULL,'open',0,NULL,NULL,NULL,NULL,NULL,'زيارة rollback',6,NULL,NULL,'2026-12-23 13:32:04'),(26,'VIS-2026-000026',2,4,'2026-12-23','unscheduled',NULL,'completed',0,NULL,NULL,NULL,NULL,'79d42499-423c-4282-9243-a05b5c9178aa',NULL,7,'2026-12-24 07:04:34',7,'2026-12-23 21:20:03');
/*!40000 ALTER TABLE `visits` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warehouse_balance_snapshots`
--

DROP TABLE IF EXISTS `warehouse_balance_snapshots`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `warehouse_balance_snapshots` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `warehouse_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `snapshot_date` date NOT NULL,
  `opening_qty` decimal(12,2) NOT NULL DEFAULT 0.00,
  `in_qty` decimal(12,2) NOT NULL DEFAULT 0.00,
  `out_qty` decimal(12,2) NOT NULL DEFAULT 0.00,
  `closing_qty` decimal(12,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_wh_item_date` (`warehouse_id`,`item_id`,`snapshot_date`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `warehouse_balance_snapshots_ibfk_1` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `warehouse_balance_snapshots_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=101 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warehouse_balance_snapshots`
--

LOCK TABLES `warehouse_balance_snapshots` WRITE;
/*!40000 ALTER TABLE `warehouse_balance_snapshots` DISABLE KEYS */;
INSERT INTO `warehouse_balance_snapshots` VALUES (1,1,1,'2026-12-14',155.00,0.00,0.00,155.00),(2,1,2,'2026-12-14',100.00,0.00,0.00,100.00),(3,1,3,'2026-12-14',250.00,0.00,0.00,250.00),(4,1,4,'2026-12-14',235.00,0.00,0.00,235.00),(5,1,5,'2026-12-14',15.00,0.00,0.00,15.00),(6,1,6,'2026-12-14',270.00,0.00,0.00,270.00),(7,2,1,'2026-12-14',490.00,0.00,0.00,490.00),(8,2,2,'2026-12-14',48.00,0.00,0.00,48.00),(9,2,3,'2026-12-14',554.00,0.00,0.00,554.00),(10,2,4,'2026-12-14',5.00,0.00,0.00,5.00),(11,2,5,'2026-12-14',609.00,0.00,0.00,609.00),(12,2,6,'2026-12-14',120.00,0.00,0.00,120.00),(13,3,2,'2026-12-14',20.00,0.00,0.00,20.00),(14,3,3,'2026-12-14',10.00,0.00,0.00,10.00),(15,3,4,'2026-12-14',10.00,0.00,0.00,10.00),(16,3,6,'2026-12-14',10.00,0.00,0.00,10.00),(17,1,1,'2026-12-15',155.00,0.00,0.00,155.00),(18,1,2,'2026-12-15',100.00,0.00,0.00,100.00),(19,1,3,'2026-12-15',250.00,0.00,0.00,250.00),(20,1,4,'2026-12-15',235.00,0.00,0.00,235.00),(21,1,5,'2026-12-15',15.00,0.00,0.00,15.00),(22,1,6,'2026-12-15',270.00,0.00,0.00,270.00),(23,2,1,'2026-12-15',490.00,0.00,0.00,490.00),(24,2,2,'2026-12-15',48.00,0.00,0.00,48.00),(25,2,3,'2026-12-15',554.00,0.00,0.00,554.00),(26,2,4,'2026-12-15',5.00,0.00,0.00,5.00),(27,2,5,'2026-12-15',609.00,0.00,0.00,609.00),(28,2,6,'2026-12-15',120.00,0.00,0.00,120.00),(29,3,2,'2026-12-15',20.00,0.00,0.00,20.00),(30,3,3,'2026-12-15',10.00,0.00,0.00,10.00),(31,3,4,'2026-12-15',10.00,0.00,0.00,10.00),(32,3,6,'2026-12-15',10.00,0.00,0.00,10.00),(33,1,1,'2026-12-20',108.00,0.00,0.00,108.00),(34,1,2,'2026-12-20',78.00,0.00,0.00,78.00),(35,1,3,'2026-12-20',220.00,0.00,0.00,220.00),(36,1,4,'2026-12-20',235.00,0.00,0.00,235.00),(37,1,5,'2026-12-20',15.00,0.00,0.00,15.00),(38,1,6,'2026-12-20',270.00,0.00,0.00,270.00),(39,2,1,'2026-12-20',262.00,0.00,0.00,262.00),(40,2,2,'2026-12-20',30.00,0.00,0.00,30.00),(41,2,3,'2026-12-20',519.00,0.00,0.00,519.00),(42,2,4,'2026-12-20',0.00,0.00,0.00,0.00),(43,2,5,'2026-12-20',591.00,0.00,0.00,591.00),(44,2,6,'2026-12-20',120.00,0.00,0.00,120.00),(45,3,1,'2026-12-20',65.00,0.00,0.00,65.00),(46,3,2,'2026-12-20',15.00,0.00,0.00,15.00),(47,3,3,'2026-12-20',10.00,0.00,0.00,10.00),(48,3,4,'2026-12-20',10.00,0.00,0.00,10.00),(49,3,6,'2026-12-20',10.00,0.00,0.00,10.00),(50,1,1,'2026-12-21',128.00,0.00,0.00,128.00),(51,1,2,'2026-12-21',90.00,0.00,0.00,90.00),(52,1,3,'2026-12-21',250.00,0.00,0.00,250.00),(53,1,4,'2026-12-21',235.00,0.00,0.00,235.00),(54,1,5,'2026-12-21',15.00,0.00,0.00,15.00),(55,1,6,'2026-12-21',270.00,0.00,0.00,270.00),(56,2,1,'2026-12-21',268.00,0.00,0.00,268.00),(57,2,2,'2026-12-21',0.00,0.00,0.00,0.00),(58,2,3,'2026-12-21',525.00,0.00,0.00,525.00),(59,2,4,'2026-12-21',0.00,0.00,0.00,0.00),(60,2,5,'2026-12-21',591.00,0.00,0.00,591.00),(61,2,6,'2026-12-21',0.00,0.00,0.00,0.00),(62,3,1,'2026-12-21',61.00,0.00,0.00,61.00),(63,3,2,'2026-12-21',30.00,0.00,0.00,30.00),(64,3,3,'2026-12-21',6.00,0.00,0.00,6.00),(65,3,4,'2026-12-21',10.00,0.00,0.00,10.00),(66,3,6,'2026-12-21',130.00,0.00,0.00,130.00),(67,1,1,'2026-12-23',53.00,0.00,0.00,53.00),(68,1,2,'2026-12-23',25.00,0.00,0.00,25.00),(69,1,3,'2026-12-23',190.00,0.00,0.00,190.00),(70,1,4,'2026-12-23',235.00,0.00,0.00,235.00),(71,1,5,'2026-12-23',0.00,0.00,0.00,0.00),(72,1,6,'2026-12-23',270.00,0.00,0.00,270.00),(73,2,1,'2026-12-23',298.00,0.00,0.00,298.00),(74,2,2,'2026-12-23',10.00,0.00,0.00,10.00),(75,2,3,'2026-12-23',529.99,0.00,0.00,529.99),(76,2,4,'2026-12-23',0.00,0.00,0.00,0.00),(77,2,5,'2026-12-23',519.00,0.00,0.00,519.00),(78,2,6,'2026-12-23',0.00,0.00,0.00,0.00),(79,3,1,'2026-12-23',92.00,0.00,0.00,92.00),(80,3,2,'2026-12-23',50.00,0.00,0.00,50.00),(81,3,3,'2026-12-23',2.00,0.00,0.00,2.00),(82,3,4,'2026-12-23',10.00,0.00,0.00,10.00),(83,3,6,'2026-12-23',130.00,0.00,0.00,130.00),(84,1,1,'2026-12-24',38.00,0.00,0.00,38.00),(85,1,2,'2026-12-24',10.00,0.00,0.00,10.00),(86,1,3,'2026-12-24',175.00,0.00,0.00,175.00),(87,1,4,'2026-12-24',235.00,0.00,0.00,235.00),(88,1,5,'2026-12-24',0.00,0.00,0.00,0.00),(89,1,6,'2026-12-24',270.00,0.00,0.00,270.00),(90,2,1,'2026-12-24',486.00,0.00,0.00,486.00),(91,2,2,'2026-12-24',10.00,0.00,0.00,10.00),(92,2,3,'2026-12-24',529.99,0.00,0.00,529.99),(93,2,4,'2026-12-24',0.00,0.00,0.00,0.00),(94,2,5,'2026-12-24',519.00,0.00,0.00,519.00),(95,2,6,'2026-12-24',0.00,0.00,0.00,0.00),(96,3,1,'2026-12-24',79.00,0.00,0.00,79.00),(97,3,2,'2026-12-24',39.00,0.00,0.00,39.00),(98,3,3,'2026-12-24',15.00,0.00,0.00,15.00),(99,3,4,'2026-12-24',0.00,0.00,0.00,0.00),(100,3,6,'2026-12-24',100.00,0.00,0.00,100.00);
/*!40000 ALTER TABLE `warehouse_balance_snapshots` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warehouse_batch_stock`
--

DROP TABLE IF EXISTS `warehouse_batch_stock`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `warehouse_batch_stock` (
  `warehouse_id` int(10) unsigned NOT NULL,
  `batch_id` int(10) unsigned NOT NULL,
  `qty` decimal(12,2) NOT NULL DEFAULT 0.00,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`warehouse_id`,`batch_id`),
  KEY `batch_id` (`batch_id`),
  CONSTRAINT `warehouse_batch_stock_ibfk_1` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `warehouse_batch_stock_ibfk_2` FOREIGN KEY (`batch_id`) REFERENCES `item_batches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warehouse_batch_stock`
--

LOCK TABLES `warehouse_batch_stock` WRITE;
/*!40000 ALTER TABLE `warehouse_batch_stock` DISABLE KEYS */;
INSERT INTO `warehouse_batch_stock` VALUES (1,1,33.00,'2026-12-22 00:14:01'),(1,3,33.00,'2026-12-22 00:14:01'),(1,6,175.01,'2026-12-22 00:14:01'),(1,9,235.00,'2026-12-13 10:22:18'),(1,12,0.00,'2026-12-22 00:14:01'),(1,14,270.00,'2026-12-13 10:22:18'),(1,17,5.00,'2026-12-15 13:09:01'),(1,20,4.00,'2026-12-15 13:16:15'),(1,22,4.00,'2026-12-15 13:17:03'),(1,27,4.00,'2026-12-15 13:19:10'),(2,2,200.00,'2026-12-23 13:32:04'),(2,4,0.00,'2026-12-19 16:38:49'),(2,7,475.00,'2026-12-22 00:16:28'),(2,10,0.00,'2026-12-15 18:58:02'),(2,13,519.00,'2026-12-22 00:16:28'),(2,15,120.00,'2026-12-13 10:22:18'),(2,29,0.00,'2026-12-19 16:38:49'),(2,32,0.00,'2026-12-20 15:14:09'),(2,34,0.00,'2026-12-20 15:14:09'),(2,35,5.00,'2026-12-20 15:14:09'),(2,36,2.00,'2026-12-20 15:14:09'),(2,37,24.00,'2026-12-22 00:16:28'),(2,44,200.00,'2026-12-23 13:32:03'),(2,45,12.00,'2026-12-23 13:32:04'),(2,46,12.00,'2026-12-23 13:32:04'),(3,5,0.00,'2026-12-23 00:16:15'),(3,8,0.00,'2026-12-22 23:20:47'),(3,11,0.00,'2026-12-23 00:00:06'),(3,16,0.00,'2026-12-23 00:16:15'),(3,18,0.00,'2026-12-22 23:20:47'),(3,19,0.00,'2026-12-22 23:57:16'),(3,21,0.00,'2026-12-23 00:16:15'),(3,23,0.00,'2026-12-23 00:16:15'),(3,24,0.00,'2026-12-23 01:06:02'),(3,25,0.00,'2026-12-23 21:10:49'),(3,26,0.00,'2026-12-24 07:04:34'),(3,28,0.00,'2026-12-24 07:04:34'),(3,38,0.00,'2026-12-24 07:04:34'),(3,39,0.00,'2026-12-23 00:00:06'),(3,40,0.00,'2026-12-23 00:16:15'),(3,41,0.00,'2026-12-23 01:06:02'),(3,42,1.00,'2026-12-24 07:04:34'),(3,43,2.00,'2026-12-23 09:08:56'),(3,47,0.00,'2026-12-24 07:04:34'),(3,48,2.00,'2026-12-23 21:10:49'),(3,49,0.00,'2026-12-24 07:04:34'),(3,50,2.00,'2026-12-23 21:10:49'),(3,54,2.00,'2026-12-24 07:04:34');
/*!40000 ALTER TABLE `warehouse_batch_stock` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warehouse_current_stock`
--

DROP TABLE IF EXISTS `warehouse_current_stock`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `warehouse_current_stock` (
  `warehouse_id` int(10) unsigned NOT NULL,
  `item_id` int(10) unsigned NOT NULL,
  `qty` decimal(12,2) NOT NULL DEFAULT 0.00,
  `reserved_qty` decimal(12,2) NOT NULL DEFAULT 0.00 COMMENT 'كمية محجوزة لتحويل بين مندوبين (1.12.7)',
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`warehouse_id`,`item_id`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `warehouse_current_stock_ibfk_1` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `warehouse_current_stock_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warehouse_current_stock`
--

LOCK TABLES `warehouse_current_stock` WRITE;
/*!40000 ALTER TABLE `warehouse_current_stock` DISABLE KEYS */;
INSERT INTO `warehouse_current_stock` VALUES (1,1,38.00,0.00,'2026-12-23 14:06:41'),(1,2,10.00,0.00,'2026-12-23 14:06:41'),(1,3,175.00,0.00,'2026-12-23 14:06:41'),(1,4,235.00,0.00,'2026-11-18 22:25:08'),(1,5,0.00,0.00,'2026-12-22 00:14:01'),(1,6,270.00,0.00,'2026-11-18 22:25:08'),(2,1,486.00,0.00,'2026-12-23 13:32:04'),(2,2,10.00,0.00,'2026-12-21 23:30:22'),(2,3,529.99,0.00,'2026-12-22 00:16:28'),(2,4,0.00,0.00,'2026-12-15 18:58:02'),(2,5,519.00,0.00,'2026-12-22 00:16:28'),(2,6,0.00,0.00,'2026-12-20 19:11:53'),(3,1,70.00,0.00,'2026-12-24 07:04:34'),(3,2,32.00,0.00,'2026-12-24 07:04:34'),(3,3,10.00,0.00,'2026-12-24 07:04:34'),(3,4,0.00,0.00,'2026-12-23 00:00:06'),(3,6,100.00,0.00,'2026-12-23 21:10:49');
/*!40000 ALTER TABLE `warehouse_current_stock` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warehouse_transactions`
--

DROP TABLE IF EXISTS `warehouse_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `warehouse_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `warehouse_id` int(10) unsigned NOT NULL COMMENT 'المخزن اللي اتأثر',
  `item_id` int(10) unsigned NOT NULL,
  `batch_id` int(10) unsigned DEFAULT NULL,
  `direction` enum('in','out') NOT NULL,
  `qty` decimal(12,2) NOT NULL,
  `transaction_type` enum('receipt','issue','issue_in','issue_return','sale','sale_return','return_expired','return_quality','return_defect','transfer_out','transfer_in','rep_transfer_out','rep_transfer_in','settlement_return','settlement_adjustment') NOT NULL,
  `reference_table` varchar(50) NOT NULL COMMENT 'اسم جدول المصدر مثلاً issue_vouchers',
  `reference_id` int(10) unsigned NOT NULL COMMENT 'ID الإذن المصدر',
  `transaction_date` date NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `item_id` (`item_id`),
  KEY `idx_wh_item_date` (`warehouse_id`,`item_id`,`transaction_date`),
  KEY `idx_reference` (`reference_table`,`reference_id`),
  KEY `idx_batch_id` (`batch_id`),
  CONSTRAINT `warehouse_transactions_ibfk_1` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `warehouse_transactions_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=306 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warehouse_transactions`
--

LOCK TABLES `warehouse_transactions` WRITE;
/*!40000 ALTER TABLE `warehouse_transactions` DISABLE KEYS */;
INSERT INTO `warehouse_transactions` VALUES (1,1,1,NULL,'in',200.00,'receipt','receipt_vouchers',1,'2026-11-13','2026-11-13 21:06:44'),(2,1,2,NULL,'in',150.00,'receipt','receipt_vouchers',1,'2026-11-13','2026-11-13 21:06:44'),(3,1,3,NULL,'in',300.00,'receipt','receipt_vouchers',1,'2026-11-13','2026-11-13 21:06:44'),(4,1,4,NULL,'in',250.00,'receipt','receipt_vouchers',1,'2026-11-13','2026-11-13 21:06:44'),(5,1,5,NULL,'in',180.00,'receipt','receipt_vouchers',1,'2026-11-13','2026-11-13 21:06:44'),(6,1,6,NULL,'in',400.00,'receipt','receipt_vouchers',1,'2026-11-13','2026-11-13 21:06:44'),(7,1,1,NULL,'out',10.00,'issue','issue_vouchers',1,'2026-11-13','2026-11-13 21:06:56'),(8,2,1,NULL,'in',10.00,'issue_in','issue_vouchers',1,'2026-11-13','2026-11-13 21:06:56'),(9,2,1,NULL,'out',2.00,'sale','invoices',1,'2026-11-13','2026-11-13 21:06:56'),(10,2,1,NULL,'out',3.00,'sale','invoices',2,'2026-11-13','2026-11-13 21:06:56'),(11,2,1,NULL,'in',2.00,'settlement_adjustment','settlements',1,'2026-11-13','2026-11-13 21:06:56'),(12,1,2,NULL,'out',5.00,'transfer_out','transfer_vouchers',1,'2026-11-13','2026-11-13 21:06:56'),(13,3,2,NULL,'in',5.00,'transfer_in','transfer_vouchers',1,'2026-11-13','2026-11-13 21:06:56'),(14,2,3,NULL,'in',60.00,'issue_in','smoke_test_16',1,'2026-11-13','2026-11-13 21:06:57'),(15,2,5,NULL,'in',40.00,'issue_in','smoke_test_16',1,'2026-11-13','2026-11-13 21:06:57'),(16,2,1,NULL,'in',20.00,'issue_in','smoke_test_16',1,'2026-11-13','2026-11-13 21:06:57'),(17,2,2,NULL,'in',10.00,'issue_in','smoke_test_16',1,'2026-11-13','2026-11-13 21:06:57'),(18,2,3,NULL,'out',2.00,'sale','invoices',3,'2026-11-13','2026-11-13 21:06:57'),(19,2,5,NULL,'out',6.00,'sale','invoices',4,'2026-11-13','2026-11-13 21:06:57'),(20,2,1,NULL,'out',4.00,'sale','invoices',5,'2026-11-13','2026-11-13 21:06:57'),(21,2,2,NULL,'out',1.00,'sale','invoices',5,'2026-11-13','2026-11-13 21:06:57'),(22,2,5,NULL,'out',12.00,'sale','invoices',6,'2026-11-13','2026-11-13 21:06:57'),(23,2,1,NULL,'out',1.00,'sale','invoices',7,'2026-11-13','2026-11-13 21:06:57'),(24,2,1,NULL,'out',1.00,'sale','invoices',8,'2026-11-13','2026-11-13 21:06:57'),(25,2,3,NULL,'out',1.00,'sale','invoices',9,'2026-11-13','2026-11-13 21:06:57'),(26,2,3,NULL,'in',60.00,'issue_in','smoke_test_16',1,'2026-11-13','2026-11-13 23:54:08'),(27,2,5,NULL,'in',40.00,'issue_in','smoke_test_16',1,'2026-11-13','2026-11-13 23:54:08'),(28,2,1,NULL,'in',20.00,'issue_in','smoke_test_16',1,'2026-11-13','2026-11-13 23:54:08'),(29,2,2,NULL,'in',10.00,'issue_in','smoke_test_16',1,'2026-11-13','2026-11-13 23:54:08'),(30,2,3,NULL,'out',2.00,'sale','invoices',10,'2026-11-13','2026-11-13 23:54:08'),(31,2,5,NULL,'out',6.00,'sale','invoices',11,'2026-11-13','2026-11-13 23:54:08'),(32,2,1,NULL,'out',4.00,'sale','invoices',12,'2026-11-13','2026-11-13 23:54:08'),(33,2,2,NULL,'out',1.00,'sale','invoices',12,'2026-11-13','2026-11-13 23:54:08'),(34,2,5,NULL,'out',12.00,'sale','invoices',13,'2026-11-13','2026-11-13 23:54:08'),(35,2,1,NULL,'out',1.00,'sale','invoices',14,'2026-11-13','2026-11-13 23:54:08'),(36,2,1,NULL,'out',1.00,'sale','invoices',15,'2026-11-13','2026-11-13 23:54:08'),(37,2,3,NULL,'out',1.00,'sale','invoices',16,'2026-11-13','2026-11-13 23:54:08'),(38,1,2,NULL,'out',20.00,'issue','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(39,2,2,NULL,'in',20.00,'issue_in','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(40,1,1,NULL,'out',15.00,'issue','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(41,2,1,NULL,'in',15.00,'issue_in','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(42,1,3,NULL,'out',30.00,'issue','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(43,2,3,NULL,'in',30.00,'issue_in','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(44,1,5,NULL,'out',155.00,'issue','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(45,2,5,NULL,'in',155.00,'issue_in','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(46,1,4,NULL,'out',5.00,'issue','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(47,2,4,NULL,'in',5.00,'issue_in','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(48,1,6,NULL,'out',120.00,'issue','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(49,2,6,NULL,'in',120.00,'issue_in','issue_vouchers',2,'2026-11-18','2026-11-18 21:06:26'),(50,1,2,NULL,'out',10.00,'issue','issue_vouchers',3,'2026-11-18','2026-11-18 22:25:08'),(51,3,2,NULL,'in',10.00,'issue_in','issue_vouchers',3,'2026-11-18','2026-11-18 22:25:08'),(52,1,3,NULL,'out',10.00,'issue','issue_vouchers',3,'2026-11-18','2026-11-18 22:25:08'),(53,3,3,NULL,'in',10.00,'issue_in','issue_vouchers',3,'2026-11-18','2026-11-18 22:25:08'),(54,1,4,NULL,'out',10.00,'issue','issue_vouchers',3,'2026-11-18','2026-11-18 22:25:08'),(55,3,4,NULL,'in',10.00,'issue_in','issue_vouchers',3,'2026-11-18','2026-11-18 22:25:08'),(56,1,6,NULL,'out',10.00,'issue','issue_vouchers',3,'2026-11-18','2026-11-18 22:25:08'),(57,3,6,NULL,'in',10.00,'issue_in','issue_vouchers',3,'2026-11-18','2026-11-18 22:25:08'),(58,1,2,NULL,'out',10.00,'issue','issue_vouchers',5,'2026-11-18','2026-11-18 23:59:16'),(59,2,2,NULL,'in',10.00,'issue_in','issue_vouchers',5,'2026-11-18','2026-11-18 23:59:16'),(60,1,1,NULL,'out',10.00,'issue','issue_vouchers',5,'2026-11-18','2026-11-18 23:59:16'),(61,2,1,NULL,'in',10.00,'issue_in','issue_vouchers',5,'2026-11-18','2026-11-18 23:59:16'),(62,1,3,NULL,'out',10.00,'issue','issue_vouchers',5,'2026-11-18','2026-11-18 23:59:16'),(63,2,3,NULL,'in',10.00,'issue_in','issue_vouchers',5,'2026-11-18','2026-11-18 23:59:16'),(64,1,5,NULL,'out',10.00,'issue','issue_vouchers',5,'2026-11-18','2026-11-18 23:59:16'),(65,2,5,NULL,'in',10.00,'issue_in','issue_vouchers',5,'2026-11-18','2026-11-18 23:59:16'),(66,1,1,NULL,'out',10.00,'issue','issue_vouchers',6,'2026-12-09','2026-12-09 19:37:45'),(67,2,1,NULL,'in',10.00,'issue_in','issue_vouchers',6,'2026-12-09','2026-12-09 19:37:45'),(68,1,2,NULL,'out',5.00,'transfer_out','transfer_vouchers',3,'2026-12-09','2026-12-09 19:37:45'),(69,3,2,NULL,'in',5.00,'transfer_in','transfer_vouchers',3,'2026-12-09','2026-12-09 19:37:45'),(70,2,1,NULL,'in',20.00,'issue_in','smoke_test_settlement',1,'2026-12-13','2026-12-13 09:31:03'),(71,2,1,NULL,'in',200.00,'issue_in','smoke_test_invoices',1,'2026-12-13','2026-12-13 09:31:22'),(72,2,3,NULL,'in',200.00,'issue_in','smoke_test_invoices',3,'2026-12-13','2026-12-13 09:31:22'),(73,2,5,NULL,'in',200.00,'issue_in','smoke_test_invoices',5,'2026-12-13','2026-12-13 09:31:22'),(74,2,1,NULL,'in',200.00,'issue_in','smoke_test_invoices',1,'2026-12-13','2026-12-13 09:31:39'),(75,2,3,NULL,'in',200.00,'issue_in','smoke_test_invoices',3,'2026-12-13','2026-12-13 09:31:39'),(76,2,5,NULL,'in',200.00,'issue_in','smoke_test_invoices',5,'2026-12-13','2026-12-13 09:31:39'),(77,1,1,1,'out',10.00,'issue','issue_vouchers',7,'2026-12-15','2026-12-15 12:28:46'),(80,1,2,3,'out',5.00,'issue','issue_vouchers',8,'2026-12-15','2026-12-15 13:09:01'),(81,1,2,17,'in',5.00,'issue_return','issue_vouchers',8,'2026-12-15','2026-12-15 13:09:01'),(82,3,1,18,'in',10.00,'issue_in','issue_vouchers',7,'2026-12-15','2026-12-15 13:09:01'),(83,2,1,2,'out',10.00,'','rep_transfers',1,'2026-12-15','2026-12-15 13:14:15'),(84,3,1,19,'in',10.00,'','rep_transfers',1,'2026-12-15','2026-12-15 13:14:15'),(86,1,1,1,'out',4.00,'issue','issue_vouchers',9,'2026-12-15','2026-12-15 13:16:15'),(87,1,1,20,'in',4.00,'issue_return','issue_vouchers',9,'2026-12-15','2026-12-15 13:16:15'),(88,1,1,1,'out',4.00,'issue','issue_vouchers',10,'2026-12-15','2026-12-15 13:16:15'),(89,3,1,21,'in',4.00,'issue_in','issue_vouchers',10,'2026-12-15','2026-12-15 13:16:15'),(90,1,1,1,'out',4.00,'issue','issue_vouchers',11,'2026-12-15','2026-12-15 13:17:03'),(91,1,1,22,'in',4.00,'issue_return','issue_vouchers',11,'2026-12-15','2026-12-15 13:17:03'),(92,1,1,1,'out',4.00,'issue','issue_vouchers',12,'2026-12-15','2026-12-15 13:17:03'),(93,3,1,23,'in',4.00,'issue_in','issue_vouchers',12,'2026-12-15','2026-12-15 13:17:03'),(94,2,1,2,'out',10.00,'rep_transfer_out','rep_transfers',4,'2026-12-15','2026-12-15 13:17:23'),(95,3,1,24,'in',10.00,'rep_transfer_in','rep_transfers',4,'2026-12-15','2026-12-15 13:17:23'),(96,2,1,2,'out',10.00,'rep_transfer_out','rep_transfers',7,'2026-12-15','2026-12-15 13:17:35'),(97,3,1,25,'in',10.00,'rep_transfer_in','rep_transfers',7,'2026-12-15','2026-12-15 13:17:35'),(98,2,1,2,'out',10.00,'rep_transfer_out','rep_transfers',10,'2026-12-15','2026-12-15 13:19:09'),(99,3,1,26,'in',10.00,'rep_transfer_in','rep_transfers',10,'2026-12-15','2026-12-15 13:19:09'),(100,1,1,1,'out',4.00,'issue','issue_vouchers',13,'2026-12-15','2026-12-15 13:19:10'),(101,1,1,27,'in',4.00,'issue_return','issue_vouchers',13,'2026-12-15','2026-12-15 13:19:10'),(102,1,1,1,'out',4.00,'issue','issue_vouchers',14,'2026-12-15','2026-12-15 13:19:10'),(103,3,1,28,'in',4.00,'issue_in','issue_vouchers',14,'2026-12-15','2026-12-15 13:19:10'),(104,1,1,1,'out',5.00,'issue','issue_vouchers',15,'2026-12-15','2026-12-15 13:29:15'),(107,1,1,1,'out',3.00,'issue','issue_vouchers',16,'2026-12-15','2026-12-15 13:34:19'),(108,3,1,NULL,'in',3.00,'issue_in','issue_vouchers',16,'2026-12-15','2026-12-15 13:34:23'),(109,3,2,NULL,'out',5.00,'','rep_transfers',14,'2026-12-15','2026-12-15 13:56:59'),(110,2,2,NULL,'in',5.00,'','rep_transfers',14,'2026-12-15','2026-12-15 13:58:33'),(111,2,3,7,'out',15.00,'sale','invoices',17,'2026-12-15','2026-12-15 18:58:02'),(112,2,5,13,'out',18.00,'sale','invoices',17,'2026-12-15','2026-12-15 18:58:02'),(113,2,4,10,'out',5.00,'sale','invoices',17,'2026-12-15','2026-12-15 18:58:02'),(114,2,2,4,'out',15.00,'sale','invoices',18,'2026-12-15','2026-12-15 18:58:02'),(115,2,1,2,'out',5.00,'sale','invoices',18,'2026-12-15','2026-12-15 18:58:02'),(122,2,2,4,'out',3.00,'sale','invoices',22,'2026-12-16','2026-12-16 21:20:12'),(123,2,1,2,'out',3.00,'sale','invoices',22,'2026-12-16','2026-12-16 21:20:12'),(124,2,2,29,'in',1.00,'sale_return','invoice_returns',1,'2026-12-16','2026-12-16 21:20:12'),(129,1,2,3,'out',3.00,'transfer_out','transfer_vouchers',5,'2026-12-18','2026-12-18 22:15:57'),(130,2,2,32,'in',3.00,'transfer_in','transfer_vouchers',5,'2026-12-18','2026-12-18 22:15:57'),(131,1,2,3,'out',3.00,'transfer_out','transfer_vouchers',5,'2026-12-18','2026-12-18 22:15:57'),(132,2,2,32,'in',3.00,'transfer_in','transfer_vouchers',5,'2026-12-18','2026-12-18 22:15:57'),(133,1,2,3,'out',4.00,'transfer_out','transfer_vouchers',6,'2026-12-19','2026-12-19 10:01:47'),(134,2,2,34,'in',4.00,'transfer_in','transfer_vouchers',6,'2026-12-19','2026-12-19 10:01:47'),(135,1,2,3,'out',12.00,'issue','issue_vouchers',18,'2026-12-19','2026-12-19 10:03:48'),(136,1,1,1,'out',20.00,'issue','issue_vouchers',18,'2026-12-19','2026-12-19 10:03:48'),(137,1,3,6,'out',30.00,'issue','issue_vouchers',18,'2026-12-19','2026-12-19 10:03:48'),(138,2,2,4,'out',30.00,'sale','invoices',24,'2026-12-19','2026-12-19 16:38:49'),(139,2,2,29,'out',1.00,'sale','invoices',24,'2026-12-19','2026-12-19 16:38:49'),(140,2,2,32,'out',1.00,'sale','invoices',24,'2026-12-19','2026-12-19 16:38:49'),(141,2,1,2,'out',180.00,'sale','invoices',24,'2026-12-19','2026-12-19 16:38:49'),(142,2,3,7,'out',20.00,'sale','invoices',24,'2026-12-19','2026-12-19 16:38:49'),(143,2,2,35,'in',16.00,'sale_return','invoice_returns',2,'2026-12-19','2026-12-19 16:38:49'),(144,2,2,32,'out',5.00,'sale','invoices',26,'2026-12-20','2026-12-20 15:14:09'),(145,2,2,34,'out',4.00,'sale','invoices',26,'2026-12-20','2026-12-20 15:14:09'),(146,2,2,35,'out',11.00,'sale','invoices',26,'2026-12-20','2026-12-20 15:14:09'),(147,2,1,2,'out',2.00,'sale','invoices',26,'2026-12-20','2026-12-20 15:14:09'),(148,2,3,7,'out',19.00,'sale','invoices',26,'2026-12-20','2026-12-20 15:14:09'),(149,2,2,36,'in',2.00,'sale_return','invoice_returns',4,'2026-12-20','2026-12-20 15:14:09'),(150,2,2,NULL,'in',12.00,'issue_in','issue_vouchers',18,'2026-12-20','2026-12-20 15:36:02'),(151,2,1,NULL,'in',20.00,'issue_in','issue_vouchers',18,'2026-12-20','2026-12-20 15:36:02'),(152,2,3,NULL,'in',30.00,'issue_in','issue_vouchers',18,'2026-12-20','2026-12-20 15:36:02'),(153,2,1,NULL,'out',1.00,'','rep_transfers',15,'2026-12-20','2026-12-20 18:59:49'),(154,2,1,NULL,'out',1.00,'','rep_transfers',16,'2026-12-20','2026-12-20 19:00:16'),(155,2,1,NULL,'in',1.00,'','rep_transfers',16,'2026-12-20','2026-12-20 19:00:16'),(156,2,2,NULL,'out',5.00,'','rep_transfers',17,'2026-12-20','2026-12-20 19:02:02'),(157,2,1,NULL,'out',5.00,'','rep_transfers',17,'2026-12-20','2026-12-20 19:02:02'),(158,3,2,NULL,'in',5.00,'','rep_transfers',17,'2026-12-20','2026-12-20 19:11:03'),(159,3,1,NULL,'in',5.00,'','rep_transfers',17,'2026-12-20','2026-12-20 19:11:03'),(160,2,2,NULL,'out',19.00,'','rep_transfers',18,'2026-12-20','2026-12-20 19:11:53'),(161,2,6,NULL,'out',120.00,'','rep_transfers',18,'2026-12-20','2026-12-20 19:11:53'),(162,3,2,NULL,'in',19.00,'','rep_transfers',18,'2026-12-20','2026-12-20 19:14:26'),(163,3,6,NULL,'in',120.00,'','rep_transfers',18,'2026-12-20','2026-12-20 19:14:26'),(164,2,1,NULL,'in',1.00,'','rep_transfers',15,'2026-12-20','2026-12-20 19:28:26'),(165,2,1,NULL,'out',1.00,'','rep_transfers',19,'2026-12-20','2026-12-20 19:48:46'),(166,2,1,NULL,'out',1.00,'','rep_transfers',20,'2026-12-20','2026-12-20 19:48:54'),(167,3,2,5,'out',4.00,'sale','invoices',28,'2026-12-20','2026-12-20 20:38:56'),(168,3,1,18,'out',4.00,'sale','invoices',28,'2026-12-20','2026-12-20 20:38:56'),(169,3,3,8,'out',4.00,'sale','invoices',28,'2026-12-20','2026-12-20 20:38:56'),(170,2,1,NULL,'out',5.00,'','rep_transfers',21,'2026-12-20','2026-12-20 21:22:39'),(171,2,3,NULL,'out',5.00,'','rep_transfers',21,'2026-12-20','2026-12-20 21:22:39'),(172,3,2,NULL,'out',5.00,'','rep_transfers',22,'2026-12-20','2026-12-20 23:34:47'),(173,3,1,NULL,'out',5.00,'','rep_transfers',22,'2026-12-20','2026-12-20 23:34:47'),(180,1,2,3,'out',10.00,'issue','issue_vouchers',19,'2026-12-21','2026-12-21 23:26:25'),(181,1,1,1,'out',30.00,'issue','issue_vouchers',19,'2026-12-21','2026-12-21 23:26:25'),(182,1,3,6,'out',29.99,'issue','issue_vouchers',19,'2026-12-21','2026-12-21 23:26:25'),(183,2,2,NULL,'in',10.00,'issue_in','issue_vouchers',19,'2026-12-21','2026-12-21 23:30:22'),(184,2,1,NULL,'in',30.00,'issue_in','issue_vouchers',19,'2026-12-21','2026-12-21 23:30:22'),(185,2,3,NULL,'in',29.99,'issue_in','issue_vouchers',19,'2026-12-21','2026-12-21 23:30:22'),(186,1,2,3,'out',20.00,'issue','issue_vouchers',20,'2026-12-22','2026-12-22 00:05:56'),(187,1,1,1,'out',20.00,'issue','issue_vouchers',20,'2026-12-22','2026-12-22 00:05:56'),(188,1,2,3,'out',10.00,'issue','issue_vouchers',21,'2026-12-22','2026-12-22 00:14:01'),(189,1,1,1,'out',10.00,'issue','issue_vouchers',21,'2026-12-22','2026-12-22 00:14:01'),(190,1,3,6,'out',15.00,'issue','issue_vouchers',21,'2026-12-22','2026-12-22 00:14:01'),(191,1,5,12,'out',15.00,'issue','issue_vouchers',21,'2026-12-22','2026-12-22 00:14:01'),(192,2,1,2,'out',24.00,'sale','invoices',32,'2026-12-22','2026-12-22 00:16:28'),(193,2,3,7,'out',25.00,'sale','invoices',32,'2026-12-22','2026-12-22 00:16:28'),(194,2,5,13,'out',72.00,'sale','invoices',32,'2026-12-22','2026-12-22 00:16:28'),(195,2,1,37,'in',24.00,'sale_return','invoice_returns',5,'2026-12-22','2026-12-22 00:16:28'),(196,1,2,NULL,'out',5.00,'issue','issue_vouchers',22,'2026-12-22','2026-12-22 15:44:58'),(197,3,2,NULL,'in',5.00,'issue_in','issue_vouchers',22,'2026-12-22','2026-12-22 15:44:58'),(198,1,1,NULL,'out',10.00,'issue','issue_vouchers',22,'2026-12-22','2026-12-22 15:44:58'),(199,3,1,NULL,'in',10.00,'issue_in','issue_vouchers',22,'2026-12-22','2026-12-22 15:44:58'),(200,1,3,NULL,'out',10.00,'issue','issue_vouchers',22,'2026-12-22','2026-12-22 15:44:58'),(201,3,3,NULL,'in',10.00,'issue_in','issue_vouchers',22,'2026-12-22','2026-12-22 15:44:58'),(202,1,2,NULL,'out',20.00,'issue','issue_vouchers',24,'2026-12-22','2026-12-22 17:58:37'),(203,3,2,NULL,'in',20.00,'issue_in','issue_vouchers',24,'2026-12-22','2026-12-22 17:58:37'),(204,1,1,NULL,'out',25.00,'issue','issue_vouchers',24,'2026-12-22','2026-12-22 17:58:37'),(205,3,1,NULL,'in',25.00,'issue_in','issue_vouchers',24,'2026-12-22','2026-12-22 17:58:37'),(206,1,3,NULL,'out',25.00,'issue','issue_vouchers',24,'2026-12-22','2026-12-22 17:58:37'),(207,3,3,NULL,'in',25.00,'issue_in','issue_vouchers',24,'2026-12-22','2026-12-22 17:58:37'),(208,1,2,NULL,'out',10.00,'issue','issue_vouchers',25,'2026-12-22','2026-12-22 21:11:49'),(209,3,2,NULL,'in',10.00,'issue_in','issue_vouchers',25,'2026-12-22','2026-12-22 21:11:49'),(210,1,1,NULL,'out',10.00,'issue','issue_vouchers',25,'2026-12-22','2026-12-22 21:11:49'),(211,3,1,NULL,'in',10.00,'issue_in','issue_vouchers',25,'2026-12-22','2026-12-22 21:11:49'),(212,1,3,NULL,'out',10.00,'issue','issue_vouchers',25,'2026-12-22','2026-12-22 21:11:49'),(213,3,3,NULL,'in',10.00,'issue_in','issue_vouchers',25,'2026-12-22','2026-12-22 21:11:49'),(214,3,2,5,'out',5.00,'sale','invoices',33,'2026-12-22','2026-12-22 23:20:47'),(215,3,1,18,'out',6.00,'sale','invoices',33,'2026-12-22','2026-12-22 23:20:47'),(216,3,3,8,'out',6.00,'sale','invoices',33,'2026-12-22','2026-12-22 23:20:47'),(233,3,2,5,'out',10.00,'sale','invoices',34,'2026-12-22','2026-12-22 23:57:16'),(234,3,1,19,'out',10.00,'sale','invoices',34,'2026-12-22','2026-12-22 23:57:16'),(235,3,1,38,'in',2.00,'sale_return','invoice_returns',6,'2026-12-22','2026-12-22 23:57:16'),(236,3,3,39,'in',2.00,'sale_return','invoice_returns',7,'2026-12-22','2026-12-22 23:57:16'),(237,3,3,39,'out',2.00,'sale','invoices',35,'2026-12-23','2026-12-23 00:00:06'),(238,3,4,11,'out',10.00,'sale','invoices',35,'2026-12-23','2026-12-23 00:00:06'),(239,3,2,40,'in',2.00,'sale_return','invoice_returns',8,'2026-12-23','2026-12-23 00:00:06'),(240,3,2,5,'out',1.00,'sale','invoices',37,'2026-12-23','2026-12-23 00:16:15'),(241,3,2,40,'out',2.00,'sale','invoices',37,'2026-12-23','2026-12-23 00:16:15'),(242,3,1,21,'out',4.00,'sale','invoices',37,'2026-12-23','2026-12-23 00:16:15'),(243,3,1,23,'out',4.00,'sale','invoices',37,'2026-12-23','2026-12-23 00:16:15'),(244,3,1,24,'out',2.00,'sale','invoices',37,'2026-12-23','2026-12-23 00:16:15'),(245,3,6,16,'out',10.00,'sale','invoices',37,'2026-12-23','2026-12-23 00:16:15'),(246,3,1,24,'out',2.00,'sale','invoices',39,'2026-12-23','2026-12-23 00:22:22'),(247,3,2,41,'in',2.00,'sale_return','invoice_returns',9,'2026-12-23','2026-12-23 00:22:22'),(248,3,2,41,'out',2.00,'sale','invoices',40,'2026-12-23','2026-12-23 01:06:02'),(249,3,1,24,'out',6.00,'sale','invoices',40,'2026-12-23','2026-12-23 01:06:02'),(250,3,1,25,'out',4.00,'sale','invoices',40,'2026-12-23','2026-12-23 01:06:02'),(251,3,1,42,'in',2.00,'sale_return','invoice_returns',10,'2026-12-23','2026-12-23 01:06:02'),(252,3,1,25,'out',2.00,'sale','invoices',41,'2026-12-23','2026-12-23 09:08:56'),(253,3,1,43,'in',2.00,'sale_return','invoice_returns',11,'2026-12-23','2026-12-23 09:08:56'),(254,3,1,25,'out',3.00,'sale','invoices',42,'2026-12-23','2026-12-23 09:11:35'),(255,2,1,44,'in',200.00,'issue_in','smoke_test_visits',1,'2026-12-23','2026-12-23 13:32:03'),(256,2,1,2,'out',24.00,'sale','invoices',44,'2026-12-23','2026-12-23 13:32:04'),(257,2,1,2,'out',12.00,'sale','invoices',45,'2026-12-23','2026-12-23 13:32:04'),(258,2,1,45,'in',12.00,'sale_return','invoice_returns',14,'2026-12-23','2026-12-23 13:32:04'),(259,2,1,46,'in',12.00,'sale_return','invoice_returns',15,'2026-12-23','2026-12-23 13:32:04'),(260,1,2,NULL,'out',15.00,'issue','issue_vouchers',26,'2026-12-23','2026-12-23 14:06:41'),(261,3,2,NULL,'in',15.00,'issue_in','issue_vouchers',26,'2026-12-23','2026-12-23 14:06:41'),(262,1,1,NULL,'out',15.00,'issue','issue_vouchers',26,'2026-12-23','2026-12-23 14:06:41'),(263,3,1,NULL,'in',15.00,'issue_in','issue_vouchers',26,'2026-12-23','2026-12-23 14:06:41'),(264,1,3,NULL,'out',15.00,'issue','issue_vouchers',26,'2026-12-23','2026-12-23 14:06:41'),(265,3,3,NULL,'in',15.00,'issue_in','issue_vouchers',26,'2026-12-23','2026-12-23 14:06:41'),(266,1,1,NULL,'in',200.00,'receipt','receipt_vouchers',1,'2026-12-23','2026-12-23 20:50:01'),(267,1,2,NULL,'in',150.00,'receipt','receipt_vouchers',1,'2026-12-23','2026-12-23 20:50:01'),(268,1,3,NULL,'in',300.00,'receipt','receipt_vouchers',1,'2026-12-23','2026-12-23 20:50:01'),(269,1,4,NULL,'in',250.00,'receipt','receipt_vouchers',1,'2026-12-23','2026-12-23 20:50:01'),(270,1,5,NULL,'in',180.00,'receipt','receipt_vouchers',1,'2026-12-23','2026-12-23 20:50:01'),(271,1,6,NULL,'in',400.00,'receipt','receipt_vouchers',1,'2026-12-23','2026-12-23 20:50:01'),(272,3,1,25,'out',1.00,'sale','invoices',43,'2026-12-23','2026-12-23 21:10:49'),(273,3,1,26,'out',8.00,'sale','invoices',43,'2026-12-23','2026-12-23 21:10:49'),(274,3,2,47,'in',2.00,'sale_return','invoice_returns',12,'2026-12-23','2026-12-23 21:10:49'),(275,3,1,48,'in',2.00,'sale_return','invoice_returns',13,'2026-12-23','2026-12-23 21:10:49'),(276,3,2,49,'in',2.00,'sale_return','invoice_returns',16,'2026-12-23','2026-12-23 21:10:49'),(277,3,1,50,'in',2.00,'sale_return','invoice_returns',16,'2026-12-23','2026-12-23 21:10:49'),(299,3,2,47,'out',2.00,'sale','invoices',47,'2026-12-24','2026-12-24 07:04:34'),(300,3,2,49,'out',2.00,'sale','invoices',47,'2026-12-24','2026-12-24 07:04:34'),(301,3,1,26,'out',2.00,'sale','invoices',47,'2026-12-24','2026-12-24 07:04:34'),(302,3,1,28,'out',4.00,'sale','invoices',47,'2026-12-24','2026-12-24 07:04:34'),(303,3,1,38,'out',2.00,'sale','invoices',47,'2026-12-24','2026-12-24 07:04:34'),(304,3,1,42,'out',1.00,'sale','invoices',47,'2026-12-24','2026-12-24 07:04:34'),(305,3,2,54,'in',2.00,'sale_return','invoice_returns',17,'2026-12-24','2026-12-24 07:04:34');
/*!40000 ALTER TABLE `warehouse_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warehouses`
--

DROP TABLE IF EXISTS `warehouses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `warehouses` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `code` varchar(20) NOT NULL,
  `type` enum('main','rep','branch') NOT NULL DEFAULT 'main',
  `address` varchar(255) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warehouses`
--

LOCK TABLES `warehouses` WRITE;
/*!40000 ALTER TABLE `warehouses` DISABLE KEYS */;
INSERT INTO `warehouses` VALUES (1,'المخزن الرئيسي - القاهرة','WH-001','main','المنطقة الصناعية - مدينة نصر',1,'2026-11-13 21:06:44'),(2,'مخزن سيد أحمد','REP-1','rep',NULL,1,'2026-11-13 21:06:44'),(3,'مخزن محمود علي','REP-2','rep',NULL,1,'2026-11-13 21:06:44');
/*!40000 ALTER TABLE `warehouses` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-24 18:37:11
