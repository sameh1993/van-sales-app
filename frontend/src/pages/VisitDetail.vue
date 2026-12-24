<template>
  <div>
    <q-btn
      flat
      dense
      icon="arrow_forward"
      label="كل الزيارات"
      no-caps
      :to="{ name: 'visits' }"
    />
    <div v-if="loading" class="q-pa-xl text-center">
      <q-spinner color="primary" size="40px" />
    </div>
    <q-banner
      v-else-if="error"
      rounded
      class="bg-red-1 text-negative q-my-md"
      >{{ error }}</q-banner
    >
    <template v-else-if="data">
      <div class="row items-center justify-between q-mt-sm q-mb-md q-gutter-sm">
        <div>
          <div class="text-h5 text-weight-bold">
            {{ data.visit.customer_name }}
            <q-badge
              v-if="data.visit.is_urgent"
              color="orange-9"
              label="عاجلة"
            />
          </div>
          <div class="text-caption text-grey-7">
            {{ data.visit.visit_no }} · {{ data.visit.rep_name }} ·
            {{ dateLabel }}
            <template
              v-if="
                data.visit.checkin_distance_m !== null &&
                data.visit.checkin_distance_m !== undefined
              "
            >
              · المسافة عند البدء
              <span class="num"
                >{{ Math.round(Number(data.visit.checkin_distance_m)) }} م</span
              >
            </template>
          </div>
        </div>
        <q-badge :color="statusColor" :label="statusLabel" />
      </div>
      <q-banner
        v-if="canStart && data.location?.required"
        rounded
        class="bg-blue-1 text-dark q-mb-md"
      >
        <template #avatar
          ><q-icon name="my_location" color="primary"
        /></template>
        يتطلب بدء هذه الزيارة التواجد في نطاق {{ data.location.radiusM }} متر من
        موقع العميل.
      </q-banner>
      <q-banner
        v-if="actionError"
        rounded
        class="bg-red-1 text-negative q-mb-md"
        >{{ actionError }}</q-banner
      >
      <q-banner v-if="data.visit.notes" rounded class="bg-blue-1 q-mb-md">{{
        data.visit.notes
      }}</q-banner>
      <div class="row q-gutter-sm q-mb-md">
        <q-btn
          v-if="canStart"
          color="primary"
          icon="play_arrow"
          label="بدء الزيارة"
          no-caps
          :loading="busy"
          @click="startVisit"
        />
        <q-btn
          v-if="canWork"
          color="primary"
          icon="point_of_sale"
          label="فاتورة بيع"
          no-caps
          :to="{
            name: 'invoice-new',
            query: {
              visit_id: data.visit.id,
              customer_id: data.visit.customer_id,
            },
          }"
        />
        <q-btn
          v-if="canWork"
          outline
          color="positive"
          icon="payments"
          label="تسجيل تحصيل"
          no-caps
          @click="openNewCollection"
        />
        <q-btn
          v-if="canWork"
          outline
          color="orange-9"
          icon="assignment_return"
          label="تسجيل مرتجع"
          no-caps
          @click="openNewReturn"
        />
        <q-btn
          v-if="canSchedule && data.visit.status === 'scheduled'"
          outline
          color="secondary"
          icon="edit_calendar"
          label="تعديل الموعد"
          no-caps
          @click="openReschedule"
        />
        <q-btn
          v-if="canCancel"
          flat
          color="negative"
          icon="event_busy"
          label="إلغاء الزيارة"
          no-caps
          @click="cancelVisit"
        />
        <q-btn
          v-if="canWork"
          color="positive"
          icon="task_alt"
          label="إقفال وترحيل الزيارة"
          no-caps
          :loading="busy"
          @click="closeVisit"
        />
      </div>

      <q-card flat bordered class="q-mb-md">
        <q-card-section class="text-subtitle1 text-weight-bold"
          >الفواتير</q-card-section
        >
        <q-separator />

        <div v-if="visibleInvoices.length">
          <div
            v-for="inv in visibleInvoices"
            :key="inv.id"
            class="invoice-block"
          >
            <div class="row items-start justify-between q-gutter-sm q-mb-sm">
              <div>
                <div class="text-weight-bold">{{ inv.invoice_no }} — {{ formatDate(inv.invoice_date) }}</div>
                <div class="text-caption text-grey-7">
                  {{ inv.payment_type === "cash" ? "نقدي" : "آجل" }}
                  <span v-if="inv.payment_status">
                    · {{ inv.payment_status }}</span
                  >
                </div>
              </div>
              <div class="column items-end q-gutter-xs">
                <q-badge :label="docStatus(inv.status)" />
                <div
                  v-if="canWork && ['draft', 'active'].includes(inv.status)"
                  class="row q-gutter-xs"
                >
                  <q-btn
                    dense
                    outline
                    size="sm"
                    color="primary"
                    icon="edit"
                    label="تعديل"
                    no-caps
                    :to="{
                      name: 'invoice-edit',
                      params: { id: inv.id },
                      query: { visit_id: data.visit.id },
                    }"
                  />
                  <q-btn
                    v-if="inv.status === 'draft'"
                    dense
                    outline
                    size="sm"
                    color="negative"
                    icon="delete"
                    no-caps
                    :loading="busy"
                    @click="confirmCancelInvoice(inv)"
                  />
                </div>
              </div>
            </div>

            <div class="invoice-lines-scroll">
              <table class="visit-invoice-table">
                <thead>
                  <tr>
                    <th class="text-right">الصنف</th>
                    <th class="text-center">الكمية</th>
                    <th class="text-center">السعر</th>
                    <th class="text-center">الخصم</th>
                    <th class="text-center">الإجمالي</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="line in inv.lines || []" :key="line.id">
                    <td class="text-right">
                      <span class="text-weight-medium">{{
                        line.item_name
                      }}</span>
                      <q-badge
                        v-if="Number(line.is_bonus) === 1"
                        color="orange-7"
                        text-color="white"
                        label="بونص"
                        class="q-mr-xs"
                      />
                    </td>
                    <td class="text-center">
                      {{ fmtQty(line.qty) }}
                      <span class="text-caption text-grey-7">{{
                        line.sale_unit || ""
                      }}</span>
                    </td>
                    <td class="text-center">{{ money(line.unit_price) }}</td>
                    <td class="text-center">
                      <span
                        v-if="Number(line.discount || 0) > 0"
                        class="text-negative"
                      >
                        {{ money(line.discount) }}
                      </span>
                      <span v-else class="text-grey-6">—</span>
                    </td>
                    <td class="text-center text-weight-bold">
                      {{ money(line.line_total) }}
                    </td>
                  </tr>
                  <tr v-if="!(inv.lines || []).length">
                    <td colspan="5" class="text-center text-grey-7 q-pa-sm">
                      لا توجد أصناف
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="invoice-total-footer">
              <span class="text-weight-bold">إجمالي الفاتورة</span>
              <span class="text-weight-bolder total-value"
                >{{ money(inv.grand_total) }}
                <span class="text-caption text-weight-medium">ج.م</span></span
              >
            </div>
            <template v-if="returnedForInvoice(inv) > 0">
              <div
                class="invoice-total-footer text-negative"
                style="margin-top: 4px; padding-top: 4px; border-top: none"
              >
                <span>يخصم المرتجع</span>
                <span class="num text-weight-bold"
                  >- {{ money(returnedForInvoice(inv)) }} ج.م</span
                >
              </div>
              <div
                class="invoice-total-footer text-primary"
                style="margin-top: 4px; padding-top: 6px"
              >
                <span class="text-weight-bold">صافي الفاتورة بعد المرتجع</span>
                <span class="num text-weight-bolder total-value"
                  >{{ money(netForInvoice(inv)) }}
                  <span class="text-caption text-weight-medium">ج.م</span></span
                >
              </div>
            </template>
          </div>
        </div>

        <q-card-section v-else class="text-grey-7"
          >لا توجد فواتير مسجلة في الزيارة.</q-card-section
        >
      </q-card>
      <!-- <q-card flat bordered class="q-mb-md bg-grey-1">
        <q-card-section class="row q-col-gutter-md text-center">
          <div class="col-6 col-sm-3">
            <div class="text-caption text-grey-7">إجمالي الفواتير</div>
            <div class="text-subtitle1 text-weight-bold num">
              {{ money(visitTotals.invoicesTotal) }} ج.م
            </div>
          </div>
          <div class="col-6 col-sm-3">
            <div class="text-caption text-grey-7">يخصم المرتجعات</div>
            <div class="text-subtitle1 text-weight-bold text-negative num">
              {{ money(visitTotals.returnsTotal) }} ج.م
            </div>
          </div>
          <div class="col-6 col-sm-3">
            <div class="text-caption text-grey-7">صافي الزيارة</div>
            <div class="text-subtitle1 text-weight-bolder text-primary num">
              {{ money(visitTotals.netTotal) }} ج.م
            </div>
          </div>
          <div class="col-6 col-sm-3">
            <div class="text-caption text-grey-7">إجمالي التحصيلات</div>
            <div class="text-subtitle1 text-weight-bold text-positive num">
              {{ money(visitTotals.receiptsTotal) }} ج.م
            </div>
          </div>
        </q-card-section>
      </q-card> -->

      <!-- المرتحعات  -->
      <q-card flat bordered class="q-mb-md">
        <q-card-section class="text-subtitle1 text-weight-bold"
          >المرتجعات</q-card-section
        >
        <q-separator />

        <div v-if="data.returns.length">
          <div v-for="ret in data.returns" :key="ret.id" class="invoice-block">
            <div class="row items-start justify-between q-gutter-sm q-mb-sm p-relative">
              <div>
                <div class="text-weight-bold">{{ ret.return_no }}</div>
                <div class="text-caption text-grey-7">
                  فاتورة: {{ ret.invoice_no }} — {{ formatDate(ret.invoice_date) }} · {{ docStatus(ret.status) }}
                </div>
              </div>
              <!-- <div class="edit-btn column items-end q-gutter-xs">
                <q-btn
                  v-if="canWork && ret.status !== 'cancelled'"
                  dense
                  outline
                  size="sm"
                  color="primary"
                  icon="edit"
                  label="تعديل"
                  no-caps
                  @click="openEditReturn(ret)"
                />
              </div> -->
            </div>

            <div class="invoice-lines-scroll">
              <table class="visit-invoice-table">
                <thead>
                  <tr>
                    <th class="text-right">الصنف</th>
                    <th class="text-center">الكمية</th>
                    <th class="text-center">السعر</th>
                    <th class="text-center">الإجمالي</th>
                    <th class="text-center"></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="line in ret.lines || []" :key="line.id">
                    <td class="text-right">
                      {{ line.item_name }}
                      <!-- <span class="text-weight-medium">{{ line.item_name }}</span> -->
                    </td>
                    <td class="text-center">{{ fmtQty(line.qty) }}</td>
                    <td class="text-center">{{ money(line.unit_price) }}</td>
                    <td class="text-center text-weight-bold">
                      {{ money(line.line_total) }}
                    </td>
                    <td class="text-center">
                      <q-btn
                        v-if="canWork && ret.status !== 'cancelled'"
                        dense
                        size="sm"
                        color="primary"
                        icon="edit"
                        label="تعديل"
                        no-caps
                        @click="modifyReturnLine(ret.id, line.id)"
                      />
                      <q-btn
                        v-if="canWork && ret.status !== 'cancelled'"
                        dense
                        size="sm"
                        color="negative"
                        icon="delete"
                        label="حذف"
                        no-caps
                        @click="deleteReturnLine(ret.id, line.id)"
                      />
                    </td>
                  </tr>
                  <tr v-if="!(ret.lines || []).length">
                    <td colspan="5" class="text-center text-grey-7 q-pa-sm">
                      لا توجد أصناف
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="invoice-total-footer">
              <span class="text-weight-bold">إجمالي المرتجع</span>
              <span class="num text-weight-bolder total-value"
                >{{ money(ret.grand_total) }}
                <span class="text-caption text-weight-medium">ج.م</span></span
              >
            </div>
          </div>
        </div>

        <q-card-section v-else class="text-grey-7"
          >لا توجد مرتجعات مسجلة.</q-card-section
        >
      </q-card>
      <q-card flat bordered
        ><q-card-section class="text-subtitle1 text-weight-bold"
          >التحصيلات</q-card-section
        ><q-separator />
        <q-list v-if="data.receipts.length" separator>
          <q-item v-for="r in data.receipts" :key="r.id">
            <q-item-section>
              <q-item-label>{{ r.receipt_no }}</q-item-label>
              <q-item-label caption
                >{{ docStatus(r.status) }} · موزع:
                {{ money(r.allocated_amount) }}</q-item-label
              >
            </q-item-section>
            <q-item-section side>
              <span class="num">{{ money(r.amount) }} ج.م</span>
              <q-btn
                v-if="canWork && r.status !== 'cancelled'"
                dense
                outline
                size="sm"
                color="primary"
                icon="edit"
                label="تعديل"
                no-caps
                class="q-mt-xs"
                @click="openEditCollection(r)"
              />
            </q-item-section>
          </q-item> </q-list
        ><q-card-section v-else class="text-grey-7"
          >لا توجد تحصيلات مسجلة.</q-card-section
        >
      </q-card>
    </template>

    <q-dialog v-model="collectionDialog" persistent
      ><q-card style="width: 860px; max-width: 96vw"
        ><q-card-section class="text-h6">{{
          editingCollectionId ? "تعديل تحصيل" : "تسجيل تحصيل"
        }}</q-card-section
        ><q-card-section class="q-gutter-md">
          <div class="row q-col-gutter-sm text-center">
            <div class="col-4">
              <div class="text-caption text-grey-7">
                إجمالي المديونية (بعد المرتجع)
              </div>
              <div class="text-subtitle1 text-weight-bold num">
                {{ money(customerTotalDebt) }} ج.م
              </div>
            </div>
            <div class="col-4">
              <div class="text-caption text-grey-7">المبلغ المحصّل (مجموع التخصيصات)</div>
              <div class="text-subtitle1 text-weight-bold num text-positive">
                {{ money(totalAllocated) }} ج.م
              </div>
            </div>
            <div class="col-4">
              <div class="text-caption text-grey-7">
                المتبقي بعد التحصيل
              </div>
              <div class="text-subtitle1 text-weight-bold num text-negative">
                {{ money(debtAfterCollection) }} ج.م
              </div>
            </div>
          </div>
          <div class="text-subtitle2 text-weight-bold">
            فواتير العميل المستحقة (الأكثر إلحاحاً أولاً)
          </div>
          <div
            v-if="(sortedOpenInvoices || []).length"
            class="invoice-lines-scroll"
          >
            <table class="visit-invoice-table">
              <thead>
                <tr>
                  <th class="text-center"></th>
                  <th class="text-right">رقم الفاتورة</th>
                  <th class="text-center">المبلغ المخصص</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="inv in sortedOpenInvoices" :key="inv.id">
                  <td class="text-center">
                    <q-checkbox
                      :model-value="receipt.invoiceIds.includes(inv.id)"
                      @update:model-value="(checked) => toggleCollectionInvoice(inv.id, checked)"
                    />
                  </td>
                  <td class="text-right">
                    <div class="num text-weight-bold">{{ inv.invoice_no }}</div>
                    <div class="text-caption text-grey-7 num">
                      المديونية: {{ money(inv.remaining_amount) }} ج.م
                    </div>
                  </td>
                  <td class="text-center" style="min-width: 140px">
                    <q-input
                      v-if="receipt.invoiceIds.includes(inv.id)"
                      v-model="receipt.allocations[inv.id]"
                      type="number"
                      min="0"
                      step="0.01"
                      :max="inv.remaining_amount"
                      outlined
                      dense
                      class="num"
                      label=""
                      @update:model-value="onAllocationChange(inv.id)"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="text-caption text-grey-7">
            لا توجد فواتير عليها متبقي للتحصيل.
          </div>
          <q-input
            v-model="receipt.notes"
            label="ملاحظات"
            outlined
            maxlength="255"
          />
          <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{
            dialogError
          }}</q-banner> </q-card-section
        ><q-card-actions align="left"
          ><q-btn flat label="رجوع" v-close-popup /><q-btn
            color="primary"
            label="حفظ التحصيل"
            :loading="busy"
            :disable="totalAllocated <= 0"
            @click="saveCollection" /></q-card-actions></q-card
    ></q-dialog>

    <q-dialog v-model="returnDialog" persistent
      ><q-card style="width: 760px; max-width: 96vw"
        ><q-card-section class="text-h6">{{
          editingReturnId ? "تعديل مرتجع" : "تسجيل مرتجع"
        }}</q-card-section>
        ><q-card-section class="q-gutter-md">
          <q-select
            v-model="returnForm.invoiceId"
            :options="returnInvoiceOptions"
            emit-value
            map-options
            label="الفاتورة الأصلية"
            outlined
            :disable="Boolean(editingReturnId)"
            @update:model-value="onReturnInvoiceChange"
          />
          <div
            v-if="returnForm.invoiceId && selectedReturnInvoiceLabel"
            class="text-caption text-weight-bold text-primary num"
          >
            {{ selectedReturnInvoiceLabel }}
          </div>
          <div v-if="returnForm.invoiceId">
            <div
              v-if="returnRows.length"
              class="invoice-lines-scroll q-mb-sm"
            >
              <table class="visit-invoice-table">
                <thead>
                  <tr>
                    <th class="text-right">الصنف</th>
                    <th class="text-center">الكمية المباعة</th>
                    <th class="text-center">مرتجع سابقًا</th>
                    <th class="text-center">المتاح للإرجاع</th>
                    <th class="text-center">كمية المرتجع</th>
                    <th class="text-center">سعر الوحدة</th>
                    <th class="text-center">إجمالي السطر</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="row in returnRows"
                    :key="row.invoice_item_id"
                    :class="{ 'text-grey-6': row.available <= 0 }"
                  >
                    <td class="text-right">
                      <span class="text-weight-medium">{{ row.name }}</span>
                      <q-badge
                        v-if="Number(row.is_bonus) === 1"
                        color="orange-7"
                        text-color="white"
                        label="بونص"
                        class="q-mr-xs"
                      />
                    </td>
                    <td class="text-center">
                      {{ fmtQty(row.soldQty) }}
                      <span class="text-caption text-grey-7">{{
                        row.sale_unit || ""
                      }}</span>
                    </td>
                    <td class="text-center">
                      {{ fmtQty(row.priorReturned) }}
                    </td>
                    <td class="text-center text-weight-bold">
                      {{ fmtQty(row.available) }}
                    </td>
                    <td class="text-center" style="min-width: 96px">
                      <q-input
                        v-model="returnForm.quantities[row.invoice_item_id]"
                        type="number"
                        min="0"
                        :max="row.available"
                        step="0.01"
                        outlined
                        dense
                        class="num"
                        :disable="row.available <= 0"
                        @update:model-value="normalizeReturnQty(row)"
                      />
                    </td>
                    <td class="text-center">{{ money(row.netPrice) }}</td>
                    <td class="text-center text-weight-bold">
                      {{ money(returnLinePreviewTotal(row)) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else class="text-caption text-grey-7">
              لا توجد أصناف متاحة لهذه الفاتورة.
            </div>
            <div class="invoice-total-footer">
              <span class="text-weight-bold"
                >إجمالي المرتجع التقريبي (قبل الضريبة)</span
              >
              <span class="num text-weight-bolder total-value"
                >{{ money(returnPreviewTotal) }}
                <span class="text-caption text-weight-medium">ج.م</span></span
              >
            </div>
          </div>
          <q-input
            v-model="returnForm.notes"
            label="ملاحظات"
            outlined
            maxlength="255"
          />
          <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{
            dialogError
          }}</q-banner> </q-card-section
        ><q-card-actions align="left"
          ><q-btn flat label="رجوع" v-close-popup /><q-btn
            color="orange-9"
            label="حفظ المرتجع"
            :loading="busy"
            @click="saveReturn" /></q-card-actions></q-card
    ></q-dialog>

    <q-dialog v-model="modifyReturnDialog" persistent
      ><q-card style="width: 540px; max-width: 95vw"
        ><q-card-section class="text-h6">تعديل سطر المرتجع</q-card-section
        ><q-card-section class="q-gutter-md">
          <q-input
            v-model="modifyReturnForm.newQty"
            type="number"
            min="0.01"
            step="0.01"
            label="الكمية الجديدة"
            outlined
            dense
          />
          <q-input
            v-model="modifyReturnForm.notes"
            label="ملاحظات"
            outlined
            maxlength="255"
          />
          <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{
            dialogError
          }}</q-banner> </q-card-section
        ><q-card-actions align="left">
          <q-btn flat label="إلغاء" v-close-popup />
          <q-btn
            color="primary"
            label="حفظ التعديل"
            :loading="busyReturnModify"
            @click="saveModifyReturnLine"
          /> </q-card-actions></q-card
    ></q-dialog>

    <q-dialog v-model="rescheduleDialog" persistent
      ><q-card style="width: 500px; max-width: 95vw"
        ><q-card-section class="text-h6">تعديل موعد الزيارة</q-card-section
        ><q-card-section
          ><q-input
            v-model="newScheduledFor"
            type="datetime-local"
            label="الموعد الجديد"
            outlined
          /><q-banner
            v-if="dialogError"
            dense
            class="bg-red-1 text-negative q-mt-md"
            >{{ dialogError }}</q-banner
          ></q-card-section
        ><q-card-actions align="left"
          ><q-btn flat label="رجوع" v-close-popup /><q-btn
            color="primary"
            label="حفظ"
            :loading="busy"
            @click="saveReschedule" /></q-card-actions></q-card
    ></q-dialog>

    <!-- 1.12.3/2.2: Dialog تعديل سطر الفاتورة -->
    <q-dialog v-model="modifyLineDialog" persistent
      ><q-card style="width: 540px; max-width: 95vw"
        ><q-card-section class="text-h6">تعديل سطر الفاتورة</q-card-section
        ><q-card-section class="q-gutter-md">
          <q-input
            v-model="modifyLineForm.itemName"
            label="الصنف"
            readonly
            outlined
            dense
          />
          <q-input
            v-model="modifyLineForm.qty"
            type="number"
            min="0.01"
            step="0.01"
            label="الكمية"
            outlined
            dense
          />
          <q-input
            v-model="modifyLineForm.discount"
            type="number"
            min="0"
            step="0.01"
            label="الخصم"
            outlined
            dense
          />
          <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{
            dialogError
          }}</q-banner> </q-card-section
        ><q-card-actions align="left"
          ><q-btn flat label="إلغاء" v-close-popup /><q-btn
            color="primary"
            label="حفظ التعديل"
            :loading="busy"
            @click="saveModifyLine" /></q-card-actions></q-card
    ></q-dialog>

    <!-- 1.12.3/2.2: Dialog إلغاء سطر الفاتورة -->
    <q-dialog v-model="cancelLineDialog" persistent
      ><q-card style="width: 540px; max-width: 95vw"
        ><q-card-section class="text-h6">إلغاء سطر الفاتورة</q-card-section
        ><q-card-section class="q-gutter-md">
          <q-input
            v-model="cancelLineForm.itemName"
            label="الصنف"
            readonly
            outlined
            dense
          />
          <q-input
            v-model="cancelLineForm.reason"
            type="textarea"
            label="سبب الإلغاء"
            outlined
            dense
            maxlength="255"
          />
          <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{
            dialogError
          }}</q-banner> </q-card-section
        ><q-card-actions align="left"
          ><q-btn flat label="إلغاء" v-close-popup /><q-btn
            color="negative"
            label="تأكيد الإلغاء"
            :loading="busy"
            @click="saveCancelLine" /></q-card-actions></q-card
    ></q-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useQuasar } from "quasar";
import { useAuthStore } from "@/stores/auth";
import http, { apiError, uuid } from "@/api/http";
import { getCurrentPosition } from "@/api/geolocation";

const props = defineProps({ id: { type: String, required: true } });
const route = useRoute();
const router = useRouter();
const $q = useQuasar();
const auth = useAuthStore();
const data = ref(null);
const loading = ref(true);
const busy = ref(false);
const error = ref("");
const actionError = ref("");
const dialogError = ref("");
const collectionDialog = ref(false);
const returnDialog = ref(false);
const rescheduleDialog = ref(false);
const editingCollectionId = ref(null);
const editingReturnId = ref(null);
const modifyReturnDialog = ref(false);
const modifyLineDialog = ref(false);
const cancelLineDialog = ref(false);
const receipt = ref({
  invoiceIds: [],
  allocations: {},
  amount: "",
  notes: "",
  clientUuid: uuid(),
});
const returnForm = ref({
  invoiceId: null,
  quantities: {},
  notes: "",
  clientUuid: uuid(),
});
const modifyReturnForm = ref({
  returnId: null,
  lineId: null,
  itemId: null,
  newQty: "",
});
const newScheduledFor = ref("");
const modifyLineForm = ref({
  invoiceId: null,
  lineId: null,
  itemName: "",
  qty: "",
  discount: "",
});
const cancelLineForm = ref({
  invoiceId: null,
  lineId: null,
  itemName: "",
  reason: "",
});
const id = computed(() => Number(props.id || route.params.id));
const visibleInvoices = computed(() =>
  (data.value?.invoices || []).filter((inv) => inv.status !== "cancelled"),
);
function returnedForInvoice(inv) {
  const postedReturned = Number(inv?.returned_amount || 0);
  const draftReturned = (data.value?.returns || [])
    .filter(
      (r) => Number(r.invoice_id) === Number(inv.id) && r.status === "draft",
    )
    .reduce((sum, r) => sum + Number(r.grand_total || 0), 0);
  return postedReturned + draftReturned;
}
function netForInvoice(inv) {
  return Math.max(0, Number(inv?.grand_total || 0) - returnedForInvoice(inv));
}
const visitTotals = computed(() => {
  const invoicesTotal = visibleInvoices.value.reduce(
    (s, inv) => s + Number(inv.grand_total || 0),
    0,
  );
  const returnsTotal = (data.value?.returns || [])
    .filter((r) => r.status !== "cancelled")
    .reduce((s, r) => s + Number(r.grand_total || 0), 0);
  const receiptsTotal = (data.value?.receipts || [])
    .filter((r) => r.status !== "cancelled")
    .reduce((s, r) => s + Number(r.amount || 0), 0);
  return {
    invoicesTotal,
    returnsTotal,
    netTotal: invoicesTotal - returnsTotal,
    receiptsTotal,
  };
});
const customerTotalDebt = computed(() =>
  (data.value?.openInvoices || []).reduce(
    (sum, inv) => sum + Number(inv.remaining_amount || 0),
    0,
  ),
);
const debtAfterCollection = computed(() =>
  Math.max(0, customerTotalDebt.value - Number(totalAllocated.value || 0)),
);

// المبلغ الإجمالي يُحسب تلقائياً من مجموع التخصيصات لكل الفواتير
const totalAllocated = computed(() => {
  const allocations = receipt.value?.allocations || {};
  return Object.values(allocations).reduce(
    (sum, val) => sum + Number(val || 0),
    0,
  );
});

const sortedOpenInvoices = computed(() => {
  const invoices = (data.value?.openInvoices || []).slice();
  return invoices.sort((a, b) => {
    const aRemaining = Number(a?.remaining_amount || 0);
    const bRemaining = Number(b?.remaining_amount || 0);
    return bRemaining - aRemaining; // الأكثر متبقياً أولاً
  });
});
const canSchedule = computed(() => auth.canManageTeamVisitsInApp);
const canWork = computed(
  () => auth.canCreateInvoice && data.value?.visit.status === "open",
);
const canModifyLine = computed(
  () => canWork.value && data.value?.visit.status === "open",
);
const canStart = computed(
  () => auth.canCreateInvoice && data.value?.visit.status === "scheduled",
);
const canCancel = computed(
  () =>
    (auth.canScheduleVisits || auth.canCreateInvoice) &&
    ["scheduled", "open"].includes(data.value?.visit.status) &&
    !data.value?.invoices.some((x) => x.status !== "cancelled") &&
    !data.value?.returns.some((x) => x.status !== "cancelled") &&
    !data.value?.receipts?.length,
);
const statusLabel = computed(
  () =>
    ({
      scheduled: "مجدولة",
      open: "جارية",
      completed: "مكتملة",
      cancelled: "ملغاة",
    })[data.value?.visit.status] || "",
);
const statusColor = computed(
  () =>
    ({
      scheduled: "orange-8",
      open: "teal",
      completed: "positive",
      cancelled: "grey-7",
    })[data.value?.visit.status] || "grey",
);
const dateLabel = computed(() => {
  const v = data.value?.visit;
  return String(v?.scheduled_for || v?.visit_date || "")
    .replace("T", " ")
    .slice(0, 16);
});

function formatDate(date) {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date + 'T00:00:00') : new Date(date);
  if (isNaN(d.getTime())) return '—';
  const toArabic = (n) => String(n).replace(/[0-9]/g, (digit) => String.fromCharCode(0x0660 + Number(digit)));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${toArabic(y)}/${toArabic(m)}/${toArabic(day)}`;
}
const openInvoiceOptions = computed(() => {
  const map = new Map();
  for (const x of data.value?.openInvoices || []) {
    map.set(Number(x.id), {
      label: `${x.invoice_no} · متبقي ${money(x.remaining_amount)} ج.م`,
      value: x.id,
    });
  }
  if (editingCollectionId.value) {
    const rec = (data.value?.receipts || []).find(
      (r) => Number(r.id) === Number(editingCollectionId.value),
    );
    for (const a of rec?.allocations || []) {
      if (!map.has(Number(a.invoice_id))) {
        map.set(Number(a.invoice_id), {
          label: a.invoice_no,
          value: a.invoice_id,
        });
      }
    }
  }
  return [...map.values()];
});
const returnInvoiceOptions = computed(() => {
  const map = new Map();
  for (const x of data.value?.returnableLines || []) {
    if (Number(x.remaining_qty) > 0)
      map.set(Number(x.invoice_id), {
        label: x.invoice_no,
        value: x.invoice_id,
      });
  }
  if (editingReturnId.value) {
    const ret = (data.value?.returns || []).find(
      (r) => Number(r.id) === Number(editingReturnId.value),
    );
    if (ret && !map.has(Number(ret.invoice_id))) {
      map.set(Number(ret.invoice_id), {
        label: ret.invoice_no,
        value: ret.invoice_id,
      });
    }
  }
  return [...map.values()];
});
const returnRows = computed(() => {
  const invoiceId = Number(returnForm.value.invoiceId || 0);
  if (!invoiceId) return [];
  const currentReturn = editingReturnId.value
    ? (data.value?.returns || []).find(
        (r) => Number(r.id) === Number(editingReturnId.value),
      )
    : null;
  const currentQtyByLine = new Map(
    (currentReturn?.lines || []).map((l) => [
      String(l.invoice_item_id),
      Number(l.qty || 0),
    ]),
  );
  return (data.value?.returnableLines || [])
    .filter((x) => Number(x.invoice_id) === invoiceId)
    .map((x) => {
      const soldQty = Number(x.qty || 0);
      const currentQty = currentQtyByLine.get(String(x.invoice_item_id)) || 0;
      const priorReturned = Math.max(
        0,
        Number(x.returned_qty || 0) - currentQty,
      );
      const available = Math.max(0, soldQty - priorReturned);
      const netPrice = soldQty > 0 ? Number(x.line_total || 0) / soldQty : 0;
      return {
        ...x,
        soldQty,
        currentQty,
        priorReturned,
        available,
        netPrice,
      };
    });
});
function lineQty(row) {
  const raw = returnForm.value.quantities[row.invoice_item_id];
  const qty = Number(raw || 0);
  return Number.isFinite(qty) && qty > 0 ? qty : 0;
}
function normalizeReturnQty(row) {
  const key = row.invoice_item_id;
  const raw = returnForm.value.quantities[key];
  if (raw === "" || raw === null || raw === undefined) return;
  let qty = Number(raw);
  if (!Number.isFinite(qty) || qty < 0) qty = 0;
  if (qty > row.available) qty = row.available;
  returnForm.value.quantities[key] = String(qty);
}
function returnLinePreviewTotal(row) {
  return lineQty(row) * Number(row.netPrice || 0);
}
const returnPreviewTotal = computed(() =>
  returnRows.value.reduce(
    (sum, row) => sum + returnLinePreviewTotal(row),
    0,
  ),
);
function money(v) {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(v || 0));
}
function fmtQty(v) {
  const n = Number(v || 0);
  return Number.isFinite(n)
    ? n.toLocaleString("en-US", { maximumFractionDigits: 2 })
    : "0";
}
function docStatus(s) {
  return (
    {
      draft: "مسودة بانتظار الإقفال",
      active: "مرحّل",
      posted: "مرحّل",
      cancelled: "ملغي",
    }[s] || s
  );
}
function invoiceLabel(invoiceId) {
  return (
    openInvoiceOptions.value.find((x) => Number(x.value) === Number(invoiceId))
      ?.label || ""
  );
}
async function load() {
  loading.value = true;
  error.value = "";
  try {
    const { data: result } = await http.get(`/visits/${id.value}`);
    data.value = result;
  } catch (e) {
    error.value = apiError(e, "تعذر تحميل تفاصيل الزيارة");
  } finally {
    loading.value = false;
  }
}
async function mutate(path, payload = {}) {
  busy.value = true;
  dialogError.value = "";
  try {
    await http.post(`/visits/${id.value}/${path}`, payload);
    await load();
    collectionDialog.value = false;
    returnDialog.value = false;
    $q.notify({ type: "positive", message: "تم حفظ العملية كمسودة للزيارة" });
    return true;
  } catch (e) {
    dialogError.value = apiError(e, "تعذر تنفيذ العملية");
    return false;
  } finally {
    busy.value = false;
  }
}
async function startVisit() {
  busy.value = true;
  actionError.value = "";
  try {
    const payload = data.value?.location?.required
      ? await getCurrentPosition()
      : {};
    await http.post(`/visits/${id.value}/start`, payload);
    await load();
  } catch (e) {
    actionError.value = e?.response
      ? apiError(e, "تعذر بدء الزيارة")
      : e?.message || "تعذر بدء الزيارة";
  } finally {
    busy.value = false;
  }
}
async function closeVisit() {
  $q.dialog({
    title: "إقفال الزيارة",
    message:
      "سيتم ترحيل الفواتير والمرتجعات والتحصيلات المسجلة معًا. هل تريد المتابعة؟",
    cancel: true,
    ok: { label: "إقفال وترحيل", color: "positive" },
    persistent: true,
  }).onOk(async () => {
    busy.value = true;
    try {
      await http.post(`/visits/${id.value}/close`);
      await load();
      $q.notify({ type: "positive", message: "تم إقفال الزيارة وترحيلها" });
    } catch (e) {
      error.value = apiError(e, "تعذر إقفال الزيارة");
    } finally {
      busy.value = false;
    }
  });
}
async function cancelVisit() {
  $q.dialog({
    title: "إلغاء الزيارة",
    message: "تأكيد إلغاء الزيارة؟",
    cancel: true,
    ok: { label: "إلغاء الزيارة", color: "negative" },
  }).onOk(async () => {
    busy.value = true;
    try {
      await http.post(`/visits/${id.value}/cancel`);
      await load();
    } catch (e) {
      error.value = apiError(e, "تعذر إلغاء الزيارة");
    } finally {
      busy.value = false;
    }
  });
}
function openNewCollection() {
  editingCollectionId.value = null;
  dialogError.value = "";
  // الافتراضي أعلى فاتورة في قائمة المديونية (الأقدم/الأكبر مستحقًا) وليس مسودة الزيارة الحالية
  const defaultInv = sortedOpenInvoices.value[0] || null;
  receipt.value = {
    invoiceIds: defaultInv ? [defaultInv.id] : [],
    allocations: defaultInv
      ? {
          [defaultInv.id]: Number(defaultInv.remaining_amount || 0).toFixed(2),
        }
      : {},
    amount: "",
    notes: "",
    clientUuid: uuid(),
  };
  collectionDialog.value = true;
}
function toggleCollectionInvoice(invId, checked) {
  const numId = Number(invId);
  if (checked) {
    if (!receipt.value.invoiceIds.includes(numId)) {
      receipt.value.invoiceIds = [...receipt.value.invoiceIds, numId];
    }
    const inv = (data.value?.openInvoices || []).find(
      (x) => Number(x.id) === numId,
    );
    const remaining = Number(inv?.remaining_amount || 0);
    if (
      receipt.value.allocations[numId] === undefined ||
      receipt.value.allocations[numId] === ""
    ) {
      receipt.value.allocations[numId] =
        remaining > 0 ? remaining.toFixed(2) : "";
    }
  } else {
    receipt.value.invoiceIds = receipt.value.invoiceIds.filter((x) => Number(x) !== numId);
    delete receipt.value.allocations[numId];
  }
}
function onReceiptAmountChange(val) {
  if (receipt.value.invoiceIds.length === 1) {
    const onlyId = receipt.value.invoiceIds[0];
    receipt.value.allocations[onlyId] = String(val ?? "");
  }
}

/** تقييد مبلغ التخصيص حتى لا يتجاوز مديونية الفاتورة (المتبقي بعد المرتجع) */
function onAllocationChange(invId) {
  const numId = Number(invId);
  const inv = (data.value?.openInvoices || []).find(
    (x) => Number(x.id) === numId,
  );
  const remaining = Number(inv?.remaining_amount || 0);
  const current = Number(receipt.value.allocations[numId] || 0);
  if (!Number.isFinite(current) || current < 0) {
    receipt.value.allocations[numId] = "";
  } else if (current > remaining) {
    receipt.value.allocations[numId] = remaining > 0 ? String(remaining) : "";
  }
}
function onReceiptInvoicesChange(ids) {
  if (Array.isArray(ids) && ids.length === 1 && receipt.value.amount) {
    receipt.value.allocations[ids[0]] = String(receipt.value.amount);
  }
}
function openEditCollection(r) {
  editingCollectionId.value = Number(r.id);
  dialogError.value = "";
  const allocs = {};
  const invIds = [];
  for (const a of r.allocations || []) {
    invIds.push(Number(a.invoice_id));
    allocs[Number(a.invoice_id)] = String(a.amount);
  }
  receipt.value = {
    invoiceIds: invIds,
    allocations: allocs,
    amount: String(r.amount),
    notes: r.notes || "",
    clientUuid: uuid(),
  };
  collectionDialog.value = true;
}
function openNewReturn() {
  editingReturnId.value = null;
  dialogError.value = "";
  returnForm.value = {
    invoiceId: null,
    quantities: {},
    notes: "",
    clientUuid: uuid(),
  };
  returnDialog.value = true;
}
function onReturnInvoiceChange() {
  returnForm.value.quantities = {};
  dialogError.value = "";
}
function openEditReturn(ret) {
  editingReturnId.value = Number(ret.id);
  dialogError.value = "";
  const quantities = {};
  for (const line of ret.lines || []) {
    quantities[Number(line.invoice_item_id)] = String(Number(line.qty || 0));
  }
  returnForm.value = {
    invoiceId: Number(ret.invoice_id),
    quantities,
    notes: ret.notes || "",
    clientUuid: uuid(),
  };
  returnDialog.value = true;
}

async function modifyReturnLine(returnId, lineId) {
  const line = (ret.lines || []).find((l) => Number(l.id) === Number(lineId));
  if (!line) return $q.notify({ type: "negative", message: "السطر غير موجود" });
  dialogError.value = "";
  modifyReturnForm.value = {
    returnId: returnId,
    lineId: Number(lineId),
    itemId: Number(line.item_id),
    newQty: String(Number(line.qty) || 0),
  };
  modifyReturnDialog.value = true;
}

async function deleteReturnLine(returnId, lineId) {
  const confirmed = await $q
    .dialog({
      title: "حذف سطر المرتجع",
      message: "هل متأكد من حذف هذا السطر؟",
      cancel: { label: "رجوع", flat: true },
      ok: { label: "حذف", color: "negative" },
      persistent: true,
    })
    .onOk(async () => {
      busy.value = true;
      dialogError.value = "";
      try {
        await http.post(
          `/visits/${id.value}/returns/${returnId}/line/${lineId}/delete`,
          {},
        );
        await load();
        $q.notify({ type: "positive", message: "تم حذف السطر بنجاح" });
      } catch (e) {
        dialogError.value = apiError(e, "تعذر حذف السطر");
      } finally {
        busy.value = false;
      }
    });
  if (confirmed) confirmed.onOk();
}
async function saveCollection() {
  dialogError.value = "";
  // المبلغ الإجمالي يُحسب تلقائيًا من مجموع التخصيصات المدخلة لكل فاتورة
  const totalAmountNum = Number(totalAllocated.value || 0);
  if (!Number.isFinite(totalAmountNum) || totalAmountNum <= 0) {
    return (dialogError.value = "اختر فاتورة وأدخل قيمة التخصيص لسدادها");
  }
  const amountStr = totalAmountNum.toFixed(2);

  let allocations = [];
  if (!receipt.value.invoiceIds.length) {
    return (dialogError.value = "اختر الفواتير المطلوب سدادها أولاً");
  }
  allocations = receipt.value.invoiceIds.map((invoiceId) => ({
    invoice_id: invoiceId,
    amount: String(receipt.value.allocations[invoiceId] ?? "0").trim(),
  }));

  if (editingCollectionId.value) {
    busy.value = true;
    try {
      await http.put(
        `/visits/${id.value}/collections/${editingCollectionId.value}`,
        {
          amount: amountStr,
          notes: receipt.value.notes,
          allocations,
        },
      );
      await load();
      collectionDialog.value = false;
      editingCollectionId.value = null;
      $q.notify({ type: "positive", message: "تم تعديل التحصيل بنجاح" });
    } catch (e) {
      dialogError.value = apiError(e, "تعذر تعديل التحصيل");
    } finally {
      busy.value = false;
    }
    return;
  }
  if (
    await mutate("collections", {
      customer_id: data.value.visit.customer_id,
      amount: amountStr,
      notes: receipt.value.notes,
      allocations,
      client_uuid: receipt.value.clientUuid,
    })
  )
    receipt.value = {
      invoiceIds: [],
      allocations: {},
      amount: "",
      notes: "",
      clientUuid: uuid(),
    };
}
async function saveReturn() {
  dialogError.value = "";
  if (!returnForm.value.invoiceId) {
    dialogError.value = "اختر الفاتورة الأصلية";
    return;
  }
  const items = [];
  for (const row of returnRows.value) {
    const raw = returnForm.value.quantities[row.invoice_item_id];
    if (raw === "" || raw === null || raw === undefined) continue;
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty < 0) {
      dialogError.value = "كمية المرتجع يجب ألا تكون سالبة";
      return;
    }
    if (qty === 0) continue;
    if (qty > row.available) {
      dialogError.value = `الكمية المرتجعة أكبر من المتاح للصنف "${row.name}"، المتاح ${fmtQty(row.available)}`;
      return;
    }
    items.push({
      invoice_item_id: Number(row.invoice_item_id),
      qty: String(qty),
    });
  }
  if (!items.length) {
    dialogError.value = "يجب إدخال كمية لسطر واحد على الأقل";
    return;
  }

  if (editingReturnId.value) {
    busy.value = true;
    try {
      await http.put(`/visits/${id.value}/returns/${editingReturnId.value}`, {
        items,
        notes: returnForm.value.notes,
      });
      await load();
      returnDialog.value = false;
      editingReturnId.value = null;
      $q.notify({ type: "positive", message: "تم تعديل المرتجع بنجاح" });
    } catch (e) {
      dialogError.value = apiError(e, "تعذر تعديل المرتجع");
    } finally {
      busy.value = false;
    }
    return;
  }
  if (
    await mutate("returns", {
      invoice_id: returnForm.value.invoiceId,
      items,
      notes: returnForm.value.notes,
      client_uuid: returnForm.value.clientUuid,
    })
  )
    returnForm.value = {
      invoiceId: null,
      quantities: {},
      notes: "",
      clientUuid: uuid(),
    };
}
function openReschedule() {
  dialogError.value = "";
  newScheduledFor.value = String(data.value?.visit?.scheduled_for || "")
    .replace(" ", "T")
    .slice(0, 16);
  rescheduleDialog.value = true;
}
async function saveReschedule() {
  busy.value = true;
  dialogError.value = "";
  try {
    await http.put(`/visits/${id.value}/schedule`, {
      scheduled_for: newScheduledFor.value,
    });
    rescheduleDialog.value = false;
    await load();
  } catch (e) {
    dialogError.value = apiError(e, "تعذر تعديل الموعد");
  } finally {
    busy.value = false;
  }
}

// 1.12.3/2.2: فتح Dialog تعديل سطر الفاتورة
function openModifyLineDialog(invoiceId, line) {
  modifyLineForm.value = {
    invoiceId: invoiceId,
    lineId: line.id,
    itemName: line.item_name,
    qty: String(line.qty),
    discount: String(line.discount || "0"),
  };
  modifyLineDialog.value = true;
}

// 1.12.3/2.2: حفظ تعديل سطر الفاتورة
async function saveModifyLine() {
  busy.value = true;
  dialogError.value = "";
  try {
    const payload = {};
    if (modifyLineForm.value.qty !== "") payload.qty = modifyLineForm.value.qty;
    if (modifyLineForm.value.discount !== "")
      payload.discount = modifyLineForm.value.discount;
    await http.post(
      `/visits/${id.value}/invoice-lines/${modifyLineForm.value.lineId}/modify`,
      {
        invoice_id: modifyLineForm.value.invoiceId,
        ...payload,
      },
    );
    modifyLineDialog.value = false;
    await load();
    $q.notify({ type: "positive", message: "تم تعديل سطر الفاتورة" });
  } catch (e) {
    dialogError.value = apiError(e, "تعذر تعديل سطر الفاتورة");
  } finally {
    busy.value = false;
  }
}

// 1.12.3/2.2: فتح Dialog إلغاء سطر الفاتورة
function openCancelLineDialog(invoiceId, line) {
  cancelLineForm.value = {
    invoiceId: invoiceId,
    lineId: line.id,
    itemName: line.item_name,
    reason: "",
  };
  cancelLineDialog.value = true;
}

// 1.12.3/2.2: تأكيد إلغاء سطر الفاتورة
async function saveCancelLine() {
  busy.value = true;
  dialogError.value = "";
  try {
    await http.post(
      `/visits/${id.value}/invoice-lines/${cancelLineForm.value.lineId}/cancel`,
      {
        invoice_id: cancelLineForm.value.invoiceId,
        reason: cancelLineForm.value.reason,
      },
    );
    cancelLineDialog.value = false;
    await load();
    $q.notify({ type: "positive", message: "تم إلغاء سطر الفاتورة" });
  } catch (e) {
    dialogError.value = apiError(e, "تعذر إلغاء سطر الفاتورة");
  } finally {
    busy.value = false;
  }
}

function confirmCancelInvoice(inv) {
  $q.dialog({
    title: "حذف الفاتورة",
    message: `هل تريد حذف (إلغاء) الفاتورة ${inv.invoice_no}؟`,
    prompt: {
      model: "",
      type: "text",
      label: "سبب الحذف (اختياري)",
      maxlength: 255,
    },
    cancel: { label: "رجوع", flat: true },
    ok: { label: "تأكيد الحذف", color: "negative" },
    persistent: true,
  }).onOk(async (reason) => {
    busy.value = true;
    actionError.value = "";
    try {
      await http.post(`/invoices/${inv.id}/cancel`, {
        reason: String(reason || "").trim() || "حذف الفاتورة من الزيارة",
      });
      await load();
      $q.notify({
        type: "positive",
        message: `تم حذف الفاتورة ${inv.invoice_no}`,
      });
    } catch (e) {
      actionError.value = apiError(e, "تعذر حذف الفاتورة");
    } finally {
      busy.value = false;
    }
  });
}

onMounted(load);
</script>

<style scoped>
.invoice-block {
  padding: 14px 16px;
  border-bottom: 1px solid #eef1f1;
}
.invoice-block:last-child {
  border-bottom: none;
}
.invoice-lines-scroll {
  overflow-x: auto;
  border: 1px solid #e3ebe9;
  border-radius: 10px;
}
.visit-invoice-table {
  width: 100%;
  min-width: 560px;
  border-collapse: separate;
  border-spacing: 0;
  direction: rtl;
}
.visit-invoice-table th {
  background: #eef4f3;
  color: #2f5c58;
  font-weight: 700;
  font-size: 12.5px;
  white-space: nowrap;
  padding: 10px 10px;
  border-bottom: 2px solid #c8dbd8;
  text-align: right;
}
.visit-invoice-table th.text-center {
  text-align: center;
}
.visit-invoice-table td {
  padding: 9px 10px;
  border-bottom: 1px solid #eef1f1;
  font-size: 13px;
  vertical-align: middle;
}
.visit-invoice-table tbody tr:hover {
  background: #f6faf9;
}
.visit-invoice-table tbody tr:last-child td {
  border-bottom: 1px solid #e3ebe9;
}
.invoice-total-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: #f7f8f4;
  padding: 12px 14px;
  border: 1px solid #d8e6e3;
  border-top: none;
  border-radius: 0 0 10px 10px;
  font-size: 13.5px;
}
.invoice-total-footer .total-value {
  color: #1a5a55;
  font-size: 15px;
  white-space: nowrap;
}
.invoice-lines-scroll {
  overflow-x: auto;
  border: 1px solid #e3ebe9;
  border-radius: 10px 10px 0 0;
}

.p-relative {
  position: relative;
}

.edit-btn {
    position: absolute;
    top: -6px;
    left: 0;
}

</style>
