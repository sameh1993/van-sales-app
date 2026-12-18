# Implementation Plan: تغيير كلمة المرور

**Branch**: `008-change-password` | **Date**: 2026-12-17 | **Spec**: [spec.md](file:///d:/task/van-sales-app/specs/008-change-password/spec.md)

**Input**: Feature specification from `specs/008-change-password/spec.md`

## Summary

تنفيذ متطلبات ميزة "تغيير كلمة المرور" (قسم 1.13.3 من PROJECT_CONTEXT.md): تمكين المستخدم من تغيير كلمة مروره بنفسه من شاشة «تغيير كلمة المرور» في EJS وفي /app، وتمكين الأدمن (بصلاحية users.manage) من تعيين كلمة مرور جديدة لأي مستخدم من شاشة تعديل المستخدم، مع التشفير بـ bcryptjs، وتسجيل كل تغيير في audit_log، وإنهاء جلسات المستخدم بعد تغيير الأدمن لكلمته.

---

## Technical Context

**Language/Version**: Node.js 18+ (CommonJS) للخادم، EJS + Bootstrap 5 RTL للواجهة الإدارية SSR، Vue 3 + Quasar 2 لتطبيق المبيعات `/app`

**Primary Dependencies**: Express 4، `mysql2/promise`، `express-session`، `connect-flash`، `method-override`، `bcryptjs`، `express-validator`

**Storage**: MySQL/MariaDB عبر pool في `config/db.js`؛ لا تغييرات schema مطلوبة (جدول `users` و `audit_log` و `sessions` موجودة أصلاً)

**Testing**: `npm test` / `node scripts/check-architecture.js`، `node scripts/check-pages.js`، `node scripts/reset-test-db.js`، وفحوص HTTP على قاعدة اختبار مستقلة (`van_sales_test_change_password`) ومنفذ بديل (`3100`)

**Target Platform**: تطبيق ويب خادم Node.js + واجهة مكتبية SSR على المتصفح + تطبيق ميداني `/app` يستهلك JSON API بنفس الجلسة

**Project Type**: تطبيق ويب من طبقتين: SSR EJS لواجهات المكتب + Vue/Quasar لتطبيق المبيعات فقط

**Performance Goals**: استعلامات سريعة للمستخدم والجلسات؛ معاملات قصيرة لتغيير كلمة المرور وإنهاء الجلسات

**Constraints**: كل SQL في `models/` فقط؛ لا `repositories/`؛ واجهة عربية RTL إلزامية؛ bcryptjs للتشفير؛ عدم لمس قاعدة الإنتاج في الاختبار

**Scale/Scope**: تعديل على `models/userModel.js`، `controllers/usersController.js`، `routes/users.js`، `views/users/`، `routes/api/users.js` (إذا وجد)، `services/` (إذا وجد)

---

## Constitution Check

**GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.**

- **I. MVC Layering & Single Source of Truth**: PASS — كل SQL في `models/`؛ routes و controllers بلا SQL؛ multi-table writes في transaction صريح.
- **II. Two-Tier UI**: PASS — شاشة تغيير كلمة المرور في EJS (إدارة) وفي `/app` (sales) additive؛ لا تكرار واجهة.
- **III. Security by Default**: PASS — bcryptjs للتشفير؛ password_hash لا يُعرض نصًا؛ session تُعاد إنشاؤها؛ 권한 تُفحص بـ `can('users.manage')` و `can('users.update')`؛ النطاق يُفرض في 모델.
- **IV. Server-Side Validation**: PASS — التحقق من كلمة المرور الحالية والجديدة على الخادم؛ رسائل عربية.
- **V. File & Dependency Discipline**: PASS — لا حزم جديدة؛ bcryptjs موجود أصلاً في dependencies.
- **VI. Performance & Data-Access Baselines**: PASS — استعلامات مباشرة بالمعرف؛ لا N+1.
- **VII. Verification Before Completion**: PASS — التحقق على قاعدة اختبار منفصلة ومنفذ بديل.
- **VIII. RTL-First Mobile UI**: PASS — شاشات EJS عربية RTL ومتجاوبة للموبايل.

---

## Project Structure

### Documentation

```text
specs/008-change-password/
├── spec.md              # المواصفات الوظيفية (موجودة)
├── plan.md              # هذا الملف (/speckit.plan)
├── research.md          # Phase 0: القرارات الفنية (يُنCreate أدناه)
├── data-model.md        # Phase 1: لا تغييرات schema مطلوبة (قد يُCreate للتوضيح)
├── quickstart.md        # Phase 1: دليل التجهيز والتحقق
└── contracts/           # Phase 1: عقود API (إذا وجد)
```

### Source Code

```text
models/
├── userModel.js         # تعديل: دالة تغيير كلمة المرور للمستخدم نفسه، دالة تعيين كلمة مرور للأدمن، إنهاء الجلسات
controllers/
├── usersController.js   # تعديل: إضافة مسار تغيير كلمة المرور، تحديث مسار تعديل المستخدم
routes/
├── users.js             # تعديل: إضافة مسار POST /change-password، تحديث PUT /:id
├── api/users.js         # (إذا وجد) تعديل لدعم API تغيير كلمة المرور
views/
├── users/               # تعديل: شاشة تعديل المستخدم تضيف حقل كلمة المرور الجديد، شاشة تغيير كلمة المرور جديدة
services/
├── (لا جديد مطلوب؛ المنطق في models/)
```

---

## Phase 0: Outline & Research

### NEEDS CLARIFICATION unresolved

All user clarifications were resolved in spec.md (Session 2026-12-17):
- لا توجد NEEDS CLARIFICATION متبقية للميزة 008.

### Research Decisions (to be documented in research.md)

| Decision | Rationale | Alternatives considered |
|----------|-----------|------------------------|
| bcryptjs للتشفير | موجود أصلاً في project dependencies؛constitution يتطلب bcrypt | argon2 أو scrypt (غير مثبت، يتطلب تثبيت حزمة جديدة) |
| كلمة المرور الحالية مطلوبة للتغيير الذاتي | prevents unauthorized password change | عدم要求 كلمة مرور الحالي (أقل أماناً) |
| حقل كلمة المرور الجديد اختياري في شاشة تعديل المستخدم | conform مع 1.13.3 "لو فاضي تفضل الكلمة القديمة" | جعل الحقل إلزامياً (يخالف المتطلب) |
| إنهاء جلسات المستخدم بعد تغيير الأدمن لكلمته | conform مع 1.13.3 | عدم إنهاء الجلسات (يخالف المتطلب) |
| تسجيل كل تغيير في audit_log بدون القيمة | conform مع constitution Principle III و 1.13.3 | تسجيل القيمة (يخالف security) |

---

## Phase 1: Design & Contracts

### data-model.md

No schema changes required. Tables `users`, `audit_log`, `sessions` already exist.

- **`users`**: `password_hash` (bcrypt)، `id`، `username`.
- **`audit_log`**: `actor_user_id`، `action`، `entityType='user'`، `entityId`، `before`، `after` (بدون قيمة كلمة المرور).
- **`sessions`**: تُستخدم لإنهاء جلسات المستخدم عند تغيير الأدمن لكلمته.

### Contracts

JSON API under `/api/users/` if exists for `/app` tier. Otherwise SSR EJS only.

### Quickstart Validation Guide

To be created in Phase 1.

---

## Re-evaluated Constitution Check (post-design)

All 8 constitution principles PASS (same as Phase 0).

**All gates passed. Ready for Phase 0 implementation.**
