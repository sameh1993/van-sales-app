<template>
  <div class="home-page">
    <!-- ترحيب المندوب -->
    <section class="hero-card q-mb-md">
      <div class="hero-top">
        <div class="hero-main">
          <div class="hero-avatar">{{ initials }}</div>
          <div class="hero-text">
            <div class="hero-greeting">{{ greeting }}</div>
            <div class="hero-name">{{ auth.user?.name }}</div>
            <div class="hero-date">
              <q-icon name="calendar_today" size="12px" aria-hidden="true" />
              <span>{{ todayLabel }}</span>
            </div>
          </div>
        </div>
        <q-btn
          class="hero-refresh"
          round
          unelevated
          color="white"
          text-color="primary"
          icon="refresh"
          :loading="loading"
          aria-label="تحديث البيانات"
          @click="load"
        />
      </div>
      <q-btn
        class="hero-cta"
        unelevated
        no-caps
        icon="add_location_alt"
        label="ابدأ زيارة جديدة"
        :to="{ name: 'visits', query: { new: '1' } }"
      />
    </section>

    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">{{ error }}</q-banner>

    <div v-if="loading && !summary" class="q-pa-xl text-center">
      <q-spinner color="primary" size="42px" />
    </div>

    <template v-else-if="summary">
      <!-- مؤشرات اليوم -->
      <div class="row q-col-gutter-md q-mb-md">
        <div class="col-6">
          <q-card flat class="kpi-card full-height">
            <q-card-section class="q-pb-md">
              <div class="kpi-top">
                <div class="kpi-icon kpi-icon--teal">
                  <q-icon name="account_balance_wallet" size="20px" aria-hidden="true" />
                </div>
                <q-btn flat round dense icon="chevron_left" color="primary" :to="{ name: 'treasury' }" aria-label="تفاصيل الخزنة" />
              </div>
              <div class="kpi-label">رصيد الخزنة</div>
              <div class="kpi-value num">
                {{ money(summary.treasuryCashBalance ?? summary.treasuryBalance) }}
                <span class="kpi-unit">ج.م</span>
              </div>
            </q-card-section>
          </q-card>
        </div>
        <div class="col-6">
          <q-card flat class="kpi-card full-height">
            <q-card-section class="q-pb-md">
              <div class="kpi-top">
                <div class="kpi-icon kpi-icon--amber">
                  <q-icon name="receipt_long" size="20px" aria-hidden="true" />
                </div>
                <q-btn flat round dense icon="chevron_left" color="primary" :to="{ name: 'invoices' }" aria-label="فواتير اليوم" />
              </div>
              <div class="kpi-label">صافي مبيعات اليوم</div>
              <div class="kpi-value num">
                {{ money(summary.todayNetSales) }}
                <span class="kpi-unit">ج.م</span>
              </div>
            </q-card-section>
          </q-card>
        </div>
      </div>

      <!-- التارجيت الشهري -->
      <q-card v-if="summary.target && summary.target.rows.length" flat class="panel-card target-card q-mb-md">
        <q-card-section class="q-pb-none">
          <div class="target-head">
            <div>
              <div class="panel-title">التارجيت الشهري</div>
              <div class="panel-sub">المحقق الصافي بعد المرتجعات</div>
            </div>
            <div class="target-percent num">{{ pct(summary.target.totals.value.percentage) }}%</div>
          </div>
          <q-linear-progress
            class="target-progress"
            :value="Math.min(Number(summary.target.totals.value.percentage || 0) / 100, 1)"
            color="secondary"
            track-color="grey-3"
            rounded
            size="10px"
          />
          <div class="target-meta">
            <span>المحقق: <b class="num">{{ money(summary.target.totals.value.achieved) }}</b> ج.م</span>
            <span>المستهدف: <b class="num">{{ money(summary.target.totals.value.target) }}</b> ج.م</span>
          </div>
        </q-card-section>
      </q-card>

      <!-- إجراءات سريعة -->
      <div class="section-head">
        <div class="section-title">إجراءات سريعة</div>
      </div>
      <div class="row q-col-gutter-md q-mb-md">
        <div class="col-6 col-md-3">
          <router-link class="action-tile" :to="{ name: 'invoices' }">
            <div class="action-icon action-icon--amber"><q-icon name="receipt_long" size="22px" aria-hidden="true" /></div>
            <div class="action-title">الفواتير</div>
            <div class="action-caption">{{ summary.todayInvoiceCount }} فاتورة اليوم</div>
          </router-link>
        </div>
        <div class="col-6 col-md-3">
          <router-link class="action-tile" :to="{ name: 'visits' }">
            <div class="action-icon action-icon--teal"><q-icon name="event_note" size="22px" aria-hidden="true" /></div>
            <div class="action-title">الزيارات</div>
            <div class="action-caption">مواعيد وتعاملات العملاء</div>
          </router-link>
        </div>
        <div v-if="auth.canAccessSettlements" class="col-6 col-md-3">
          <router-link class="action-tile" :to="{ name: 'settlements' }">
            <div class="action-icon action-icon--green"><q-icon name="fact_check" size="22px" aria-hidden="true" /></div>
            <div class="action-title">{{ auth.isRep ? 'إقفال اليوم' : 'تسوية المندوب' }}</div>
            <div class="action-caption">{{ auth.isRep ? 'ملخص اليوم وتثبيته' : 'جرد العربية ومطابقة الخزنة' }}</div>
          </router-link>
        </div>
        <div v-if="auth.canAccessRemittances" class="col-6 col-md-3">
          <router-link class="action-tile" :to="{ name: 'cash-remittances' }">
            <div class="action-icon action-icon--amber"><q-icon name="savings" size="22px" aria-hidden="true" /></div>
            <div class="action-title">طلب توريد</div>
            <div class="action-caption">عهدة نقدية للخزنة</div>
          </router-link>
        </div>
      </div>

      <!-- مخزون العربية -->
      <q-card flat class="panel-card stock-card q-mb-md">
        <div class="panel-head">
          <div class="panel-head-main">
            <div class="panel-icon"><q-icon name="inventory_2" size="20px" aria-hidden="true" /></div>
            <div>
              <div class="panel-title">مخزون العربية</div>
              <div class="panel-sub">{{ summary.stockItemCount }} صنف متاح</div>
            </div>
          </div>
          <q-badge v-if="summary.stockItemCount > summary.stockItems.length" color="primary" class="stock-badge">
            يعرض {{ summary.stockItems.length }} من {{ summary.stockItemCount }}
          </q-badge>
        </div>
        <q-separator />
        <div v-if="summary.stockItems.length" class="stock-list">
          <div v-for="item in summary.stockItems" :key="item.id" class="stock-row">
            <div class="stock-main">
              <div class="stock-name">{{ item.name }}</div>
              <div class="stock-price">سعر الوحدة <span class="num">{{ money(item.unitPrice) }}</span> ج.م</div>
            </div>
            <div class="stock-qty">
              <span class="num">{{ qty(item.qty) }}</span>
              <small>{{ item.unit }}</small>
            </div>
          </div>
        </div>
        <div v-else class="empty-state">
          <q-icon name="inventory_2" size="26px" />
          <div>لا يوجد رصيد مخزون حالي.</div>
        </div>
        <div class="q-py-md text-center">
          <q-btn @click="openTransferStock" color="primary" label="تحويل لمندوب" />
        </div>
      </q-card>

      <!-- مديونية العملاء -->
      <router-link v-if="auth.canViewCustomerDebts" class="debts-link" :to="{ name: 'customer-debts' }">
        <div class="debts-icon"><q-icon name="request_quote" size="20px" aria-hidden="true" /></div>
        <div class="debts-text">
          <div class="action-title">متابعة مديونية العملاء</div>
          <div class="action-caption">اعرف المبالغ المستحقة لكل عميل</div>
        </div>
        <q-icon name="chevron_left" size="20px" aria-hidden="true" />
      </router-link>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import http, { apiError } from '@/api/http';

const auth = useAuthStore();
const router = useRouter();
const summary = ref(null);
const loading = ref(false);
const error = ref('');

const initials = computed(() => {
  const name = String(auth.user?.name || '').trim();
  if (!name) return '؟';
  const parts = name.split(/\s+/);
  return `${parts[0]?.[0] || ''}${parts[1]?.[0] || ''}`;
});

const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 12) return 'صباح الخير';
  if (hour < 17) return 'نهارك سعيد';
  return 'مساء الخير';
});

const todayLabel = computed(() => new Intl.DateTimeFormat('ar-EG', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
}).format(new Date()));

function money(value) {
  return new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || 0));
}
function pct(value) {
  return Number(value || 0).toFixed(2);
}
function qty(value) {
  return new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(Number(value || 0));
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const { data } = await http.get('/home');
    summary.value = data.summary;
  } catch (e) {
    error.value = apiError(e, 'تعذر تحميل ملخص اليوم');
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function openTransferStock() {
  router.push({ name: 'rep-to-rep-transfer' });
}
</script>

<style scoped>
.home-page { max-width: 1100px; margin: 0 auto; padding-bottom: 24px; }

/* ---- ترحيب ---- */
.hero-card {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  border-radius: 22px;
  padding: 20px;
  color: #fff;
  background: linear-gradient(135deg, #0f5257 0%, #0a3a3d 100%);
  box-shadow: 0 10px 26px rgba(15, 82, 87, 0.24);
}
.hero-card::before {
  content: '';
  position: absolute;
  z-index: -1;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  top: -110px;
  inset-inline-end: -60px;
  background: radial-gradient(circle, rgba(232, 163, 61, 0.35), transparent 68%);
}
.hero-card::after {
  content: '';
  position: absolute;
  z-index: -1;
  width: 190px;
  height: 190px;
  border-radius: 50%;
  bottom: -120px;
  inset-inline-start: -70px;
  border: 1px solid rgba(255, 255, 255, 0.12);
}
.hero-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.hero-main { display: flex; align-items: center; gap: 14px; min-width: 0; }
.hero-avatar {
  width: 52px;
  height: 52px;
  flex: 0 0 52px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'Cairo', sans-serif;
  font-weight: 800;
  font-size: 19px;
  color: #f3c77b;
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.2);
}
.hero-text { min-width: 0; }
.hero-greeting { font-size: 12px; opacity: 0.75; }
.hero-name { font-family: 'Cairo', sans-serif; font-weight: 800; font-size: 21px; line-height: 1.35; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hero-date { display: flex; align-items: center; gap: 5px; font-size: 11.5px; opacity: 0.72; margin-top: 2px; }
.hero-refresh { flex: 0 0 auto; }
.hero-cta {
  margin-top: 16px;
  width: 100%;
  height: 44px;
  border-radius: 12px;
  background: #e8a33d;
  color: #0a3a3d;
  font-family: 'Cairo', sans-serif;
  font-weight: 700;
  font-size: 14px;
}
.hero-cta:hover { background: #f0b45a; }

/* ---- مؤشرات ---- */
.kpi-card { border-radius: 18px; border: 1px solid #e7e3dc; background: #fff; }
.kpi-top { display: flex; align-items: center; justify-content: space-between; }
.kpi-icon { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; }
.kpi-icon--teal { background: #e4efef; color: #0f5257; }
.kpi-icon--amber { background: #fdf3e3; color: #c7841f; }
.kpi-label { color: #6b7b7c; font-size: 12px; margin-top: 10px; }
.kpi-value { font-family: 'Cairo', sans-serif; font-weight: 800; font-size: clamp(18px, 5vw, 24px); line-height: 1.35; color: #1a2e2f; }
.kpi-unit { font-family: 'Tajawal', sans-serif; font-weight: 500; font-size: 11px; color: #6b7b7c; }

/* ---- بطاقات عامة ---- */
.panel-card { border-radius: 18px; border: 1px solid #e7e3dc; background: #fff; }
.panel-title { font-family: 'Cairo', sans-serif; font-weight: 800; font-size: 14.5px; color: #1a2e2f; }
.panel-sub { color: #6b7b7c; font-size: 11.5px; margin-top: 2px; }

/* ---- التارجيت ---- */
.target-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.target-percent { font-family: 'Cairo', sans-serif; font-weight: 800; font-size: 22px; color: #0f5257; line-height: 1; }
.target-progress { margin: 16px 0 10px; }
.target-meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 12px; color: #6b7b7c; font-size: 11.5px; padding-bottom: 14px; }
.target-meta b { color: #1a2e2f; font-weight: 700; }

/* ---- إجراءات ---- */
.section-head { display: flex; align-items: center; justify-content: space-between; margin: 2px 2px 10px; }
.section-title { font-family: 'Cairo', sans-serif; font-weight: 800; font-size: 15px; color: #1a2e2f; }
.action-tile {
  display: block;
  height: 100%;
  padding: 14px;
  border-radius: 16px;
  border: 1px solid #e7e3dc;
  background: #fff;
  color: inherit;
  text-decoration: none;
  transition: box-shadow 0.15s ease, transform 0.15s ease;
}
.action-tile:hover { box-shadow: 0 6px 18px rgba(15, 82, 87, 0.08); transform: translateY(-1px); }
.action-icon { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; margin-bottom: 10px; }
.action-icon--amber { background: #fdf3e3; color: #c7841f; }
.action-icon--teal { background: #e4efef; color: #0f5257; }
.action-icon--green { background: #e6f5ef; color: #2d9d6f; }
.action-title { font-weight: 700; font-size: 13.5px; line-height: 1.45; }
.action-caption { color: #6b7b7c; font-size: 11px; line-height: 1.5; margin-top: 2px; }

/* ---- المخزون ---- */
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 16px; }
.panel-head-main { display: flex; align-items: center; gap: 10px; min-width: 0; }
.panel-icon { width: 38px; height: 38px; flex: 0 0 38px; border-radius: 12px; display: flex; align-items: center; justify-content: center; background: #e4efef; color: #0f5257; }
.stock-badge { font-size: 10.5px; padding: 5px 9px; border-radius: 8px; }
.stock-list { padding: 4px 16px 8px; }
.stock-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 0; border-bottom: 1px dashed #ece8e1; }
.stock-row:last-child { border-bottom: 0; }
.stock-main { min-width: 0; }
.stock-name { font-weight: 600; font-size: 13.5px; line-height: 1.4; }
.stock-price { color: #6b7b7c; font-size: 11.5px; margin-top: 2px; }
.stock-qty {
  display: flex;
  align-items: baseline;
  gap: 4px;
  flex: 0 0 auto;
  padding: 5px 10px;
  border-radius: 10px;
  border: 1px solid #ece8e1;
  background: #f7f5f1;
  color: #0f5257;
  font-family: 'Cairo', sans-serif;
  font-weight: 800;
  font-size: 14px;
  white-space: nowrap;
}
.stock-qty small { font-family: 'Tajawal', sans-serif; font-weight: 500; font-size: 10.5px; color: #6b7b7c; }
.empty-state { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 28px 16px; color: #6b7b7c; font-size: 13px; }

/* ---- المديونية ---- */
.debts-link {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid #e7e3dc;
  background: #fff;
  color: inherit;
  text-decoration: none;
  transition: box-shadow 0.15s ease;
}
.debts-link:hover { box-shadow: 0 6px 18px rgba(15, 82, 87, 0.08); }
.debts-icon { width: 40px; height: 40px; flex: 0 0 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; background: #e4efef; color: #0f5257; }
.debts-text { flex: 1; min-width: 0; }

@media (max-width: 599px) {
  .hero-card { padding: 16px; border-radius: 18px; }
  .hero-avatar { width: 46px; height: 46px; flex-basis: 46px; border-radius: 14px; font-size: 17px; }
  .hero-name { font-size: 18px; }
  .kpi-value { font-size: 19px; }
  .panel-head { padding: 12px 14px; }
  .stock-list { padding: 2px 14px 6px; }
  .action-tile { padding: 12px; }
  .action-icon { width: 36px; height: 36px; margin-bottom: 8px; }
}
</style>
