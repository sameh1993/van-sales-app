<template>
  <div class="p-md">
    <h3 class="mb-4">تحويل بين المناديب</h3>

    <div v-if="transfer" class="card mb-4">
      <div class="card-header">
        <h5 class="mb-0">تحويل رقم: {{ transfer.transfer_no }}</h5>
      </div>
      <div class="card-body">
        <div v-if="transfer.status === 'pending'" class="alert alert-info">
          <strong>الحالة:</strong> حالة انتظار (تم الحجز)
          <br>
          <strong>الكود:</strong> {{ transfer.secret_code }}
          <br>
          <strong>المرسل:</strong> {{ transfer.from_rep_name }}
          <br>
          <strong>المستلم:</strong> {{ transfer.to_rep_name }}
        </div>

        <div v-else-if="transfer.status === 'completed'" class="alert alert-success">
          <strong>تم الإتمام:</strong> تم نقل الأصناف بنجاح
        </div>

        <div v-else-if="transfer.status === 'cancelled'" class="alert alert-danger">
          <strong>ملغي:</strong> تم إلغاء التحويل
        </div>
      </div>
    </div>

    <!-- Creation form for sender rep -->
    <div v-if="!transfer && userIsSender" class="card mb-4">
      <div class="card-header">
        <h5 class="mb-0">أنشئ تحويلًا جديدًا</h5>
      </div>
      <div class="card-body">
        <form @submit.prevent="createTransfer">
          <div class="row g-3">
            <div class="col-md-6">
              <label>مندوب المرسل:</label>
              <input type="text" v-model="fromRepName" class="form-control" readonly>
            </div>
            <div class="col-md-6">
              <label>مندوب المستلم:</label>
              <input type="text" v-model="toRepName" class="form-control" readonly>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-md-4">
              <label>الصنف:</label>
              <select v-model="selectedItem" class="form-control">
                <option value="">Select item</option>
                <option v-for="item in availableItems" :key="item.id" :value="item">
                  {{ item.name }} ( SKU: {{ item.sku }} )
                </option>
              </select>
            </div>
            <div class="col-md-4">
              <label>الكمية:</label>
              <input type="number" v-model="selectedQty" class="form-control" min="1" required>
            </div>
            <div class="col-md-4">
              <label></label>
              <button type="submit" class="btn btn-primary w-100">إنشاء التحويل</button>
            </div>
          </div>
        </form>
      </div>
    </div>

    <!-- Code entry for receiver rep -->
    <div v-else class="card mb-4">
      <div class="card-header">
        <h5 class="mb-0">الدخول على التحويل</h5>
      </div>
      <div class="card-body">
        <p v-if="transferCodeMessage" class="mb-3">{{ transferCodeMessage }}</p>

        <form v-if="canEnterCode" @submit.prevent="enterCode">
          <div class="row g-3">
            <div class="col-md-6">
              <label>ادخل الكود السري:</label>
              <input type="text" v-model="codeInput" class="form-control" maxlength="6" required>
            </div>
            <div class="col-md-6">
              <button type="submit" class="btn btn-success w-100">الدخول</button>
            </div>
          </div>
        </form>

        <p v-else class="text-center mt-3">
          لا يمكنك الدخول على هذا التحويل
        </p>
      </div>
    </div>
  </div>
</template>

<script>
import { format } from '@/lib/format'

export default {
  name: 'RepToRepTransfer',
  computed: {
    transfer() {
      // Get the pending transfer for this rep - would use store in production
      return window.transferData || null
    },
    canEnterCode() {
      return this.transfer && this.transfer.status === 'pending' && this.transfer.from_rep_id !== this.userRepId
    },
    userIsSender() {
      return this.userRepId && this.transfer && this.transfer.from_rep_id === this.userRepId
    },
    availableItems() {
      // Would come from API or store - placeholder items
      return [
        { id: 1, name: 'Item A', sku: 'SKU001' },
        { id: 2, name: 'Item B', sku: 'SKU002' }
      ]
    }
  },
  data() {
    return {
      codeInput: '',
      selectedItem: '',
      selectedQty: 1,
      fromRepName: '',
      toRepName: '',
      userRepId: parseInt(localStorage.getItem('userRepId') || '0', 10),
      transferCodeMessage: ''
    }
  },
  mounted() {
    // In production, would load transfer data from store/API
    // For now, set up simulated data if needed
    console.log('RepToRepTransfer mounted, userRepId:', this.userRepId)
  },
  methods: {
    async createTransfer() {
      if (!this.selectedItem || !this.selectedQty) {
        alert('يرجى اختيار الصنف والكمية')
        return
      }
      // Call API to create transfer
      // this.$api.createRepTransfer({ fromRepId, toRepId, items: [...] })
      alert('تم إنشاء التحويل (سيتم التنفيذ في الخطوات التالية)')
    },
    async enterCode() {
      if (!this.codeInput || this.codeInput.length !== 6) {
        alert('يجب إدخال كود سري من ٦ أرقام')
        return
      }
      // Call API to verify code
      // this.$api.verifyTransferCode({ transferId, code: this.codeInput })
      alert('تم التحقق من الكود (سيتم التنفيذ في الخطوات التالية)')
    }
  }
}
</script>

<style scoped>
.card {
  margin-bottom: 20px;
}
.badge-status {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 0.85rem;
}
</style>