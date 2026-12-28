const test = require("node:test");
const assert = require("node:assert/strict");
const {
  PLANS,
  canAddPet,
  canUse,
  consumeConsultationQuota,
  createFreeSubscription,
  expireSubscription,
  getEntitlements,
  getConsultationQuotaRemaining,
  calculateTransportPrice
} = require("./subscription.js");

test("hak akses membuat edukasi gratis dan konsultasi paket berbayar tanpa batas", () => {
  const free = { planId: "gratis", status: "aktif" };
  const plus = { planId: "plus", status: "aktif" };
  const premium = { planId: "premium", status: "aktif" };

  assert.equal(canUse("guide", free), true);
  assert.equal(canUse("emergency", free), true);
  assert.equal(canUse("onlineConsultation", free), false);
  assert.equal(canUse("onlineConsultation", plus), true);
  assert.equal(canUse("onlineConsultation", premium), true);
  assert.equal(canUse("specialistConsultation", free), false);
  assert.equal(canUse("specialistConsultation", plus), true);
  assert.equal(canUse("specialistConsultation", premium), true);
  assert.equal(getEntitlements("premium").priorityResponse, true);
});

test("harga awal dan masa aktif paket mengikuti konfigurasi", () => {
  assert.equal(PLANS.plus.startingPrice, 299000);
  assert.equal(PLANS.plus.durationMonths, 1);
  assert.equal(PLANS.premium.startingPrice, 599000);
  assert.equal(PLANS.premium.durationMonths, 3);
  assert.equal("tahunan" in PLANS.plus, false);
});

test("langganan kedaluwarsa kembali ke paket Gratis tanpa mengubah pemilik", () => {
  const subscription = {
    id: "sub-1",
    userId: "pemilik-1",
    planId: "plus",
    status: "aktif",
    expiresAt: "2025-01-01T00:00:00.000Z"
  };
  const result = expireSubscription(subscription, new Date("2025-01-02T00:00:00.000Z"));

  assert.equal(result.planId, "gratis");
  assert.equal(result.status, "kedaluwarsa");
  assert.equal(result.userId, "pemilik-1");
  assert.equal(result.consultQuotaTotal, 0);
});

test("akun Gratis baru mendapat satu kuota konsultasi", () => {
  const subscription = createFreeSubscription("pemilik-1", new Date("2026-01-01T00:00:00.000Z"));

  assert.equal(subscription.consultQuotaTotal, 1);
  assert.equal(subscription.consultQuotaUsed, 0);
  assert.equal(canUse("consultationQuota", subscription), true);
});

test("paket Gratis membatasi satu hewan, paket Plus tidak membatasi jumlah", () => {
  assert.equal(canAddPet(0, { planId: "gratis" }), true);
  assert.equal(canAddPet(1, { planId: "gratis" }), false);
  assert.equal(canAddPet(2, { planId: "plus" }), true);
});

test("konsultasi memakai kuota tersisa dan berhenti saat kuota habis", () => {
  const subscription = {
    planId: "gratis",
    consultQuotaTotal: 2,
    consultQuotaUsed: 1
  };
  const updated = consumeConsultationQuota(subscription);

  assert.equal(canUse("consultationQuota", subscription), true);
  assert.equal(getConsultationQuotaRemaining(subscription), 1);
  assert.equal(updated.consultQuotaUsed, 2);
  assert.equal(getConsultationQuotaRemaining(updated), 0);
  assert.equal(canUse("consultationQuota", updated), false);
  assert.equal(subscription.consultQuotaUsed, 1);
  assert.throws(() => consumeConsultationQuota(updated), /Kuota konsultasi sudah habis/);
});

test("antar jemput Gratis berbayar sesuai jarak dan gratis untuk Plus/Premium", () => {
  assert.equal(calculateTransportPrice(100000, { planId: "gratis" }), 100000);
  assert.equal(calculateTransportPrice(40000, { planId: "gratis" }), 40000);
  assert.equal(calculateTransportPrice(100000, { planId: "plus" }), 0);
  assert.equal(calculateTransportPrice(100000, { planId: "premium" }), 0);
});
