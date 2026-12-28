(function (root, factory) {
  const subscriptions = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = subscriptions;
  }
  if (root) {
    root.PetdocSubscriptions = subscriptions;
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const PLANS = {
    gratis: {
      id: "gratis",
      name: "Gratis",
      durationMonths: 0,
      durationLabel: "Tanpa batas waktu",
      startingPrice: 0,
      popular: false,
      entitlements: {
        guide: true,
        emergency: true,
        reminders: { maxPets: 1, level: "dasar" },
        medicalRecord: "dasar",
        onlineConsultation: { unlimited: false },
        specialistConsultation: false,
        priorityResponse: false,
        transportFree: false
      },
      benefits: ["Panduan & fitur darurat", "Pengingat untuk 1 hewan", "Rekam medis dasar", "Konsultasi sesuai rating dokter"],
      comparison: {
        reminders: "1 hewan • dasar",
        medicalRecord: "Dasar"
      }
    },
    plus: {
      id: "plus",
      name: "Plus",
      durationMonths: 1,
      durationLabel: "Aktif 1 bulan",
      startingPrice: 299000,
      popular: true,
      entitlements: {
        guide: true,
        emergency: true,
        reminders: { maxPets: Infinity, level: "lengkap" },
        medicalRecord: "lengkap",
        onlineConsultation: { unlimited: true },
        specialistConsultation: true,
        priorityResponse: false,
        transportFree: true
      },
      benefits: ["Panduan & fitur darurat", "Pengingat lengkap untuk banyak hewan", "Rekam medis lengkap", "Konsultasi online tanpa batas", "Akses dokter spesialis hewan", "Antar jemput gratis"],
      comparison: {
        reminders: "Banyak hewan • lengkap",
        medicalRecord: "Lengkap"
      }
    },
    premium: {
      id: "premium",
      name: "Premium",
      durationMonths: 3,
      durationLabel: "Aktif 3 bulan",
      startingPrice: 599000,
      popular: false,
      entitlements: {
        guide: true,
        emergency: true,
        reminders: { maxPets: Infinity, level: "lengkap" },
        medicalRecord: "lengkap",
        onlineConsultation: { unlimited: true },
        specialistConsultation: true,
        priorityResponse: true,
        transportFree: true
      },
      benefits: ["Semua keuntungan Plus", "Konsultasi online tanpa batas", "Akses dokter spesialis hewan", "Respons dokter prioritas", "Antar jemput gratis"],
      comparison: {
        reminders: "Banyak hewan • lengkap",
        medicalRecord: "Lengkap"
      }
    }
  };
  function getEntitlements(plan) {
    const planId = typeof plan === "string" ? plan : (plan && plan.planId);
    if (!planId || !PLANS[planId]) {
      throw new Error("Paket langganan tidak dikenali.");
    }
    return PLANS[planId].entitlements;
  }

  function canUse(feature, subscription) {
    const entitlements = getEntitlements(subscription);
    if (feature === "consultationQuota") {
      return entitlements.onlineConsultation.unlimited || getConsultationQuotaRemaining(subscription) > 0;
    }
    if (feature === "reminders") {
      return Boolean(entitlements.reminders);
    }
    if (feature === "medicalRecord") {
      return Boolean(entitlements.medicalRecord);
    }
    if (feature === "onlineConsultation") {
      return entitlements.onlineConsultation.unlimited;
    }
    return Boolean(entitlements[feature]);
  }

  function getConsultationQuotaRemaining(subscription) {
    const total = subscription && subscription.consultQuotaTotal;
    if (!Number.isFinite(total) || total < 0) return 0;
    const used = Number.isFinite(subscription.consultQuotaUsed) && subscription.consultQuotaUsed >= 0
      ? subscription.consultQuotaUsed
      : 0;
    return Math.max(0, total - used);
  }

  function consumeConsultationQuota(subscription) {
    if (getEntitlements(subscription).onlineConsultation.unlimited) return subscription;
    const remaining = getConsultationQuotaRemaining(subscription);
    if (remaining <= 0) {
      throw new Error("Kuota konsultasi sudah habis.");
    }
    const used = Number.isFinite(subscription.consultQuotaUsed) && subscription.consultQuotaUsed >= 0
      ? subscription.consultQuotaUsed
      : 0;
    return Object.assign({}, subscription, {
      consultQuotaUsed: used + 1
    });
  }

  function canAddPet(petCount, subscription) {
    return petCount < getEntitlements(subscription).reminders.maxPets;
  }

  function calculateTransportPrice(basePrice, subscription) {
    return getEntitlements(subscription).transportFree ? 0 : Math.max(0, Math.round(basePrice));
  }

  function createFreeSubscription(userId, now, consultQuotaTotal) {
    return {
      id: "sub-free",
      userId: userId || "petdoc-user",
      planId: "gratis",
      billingCycle: "bulanan",
      status: "aktif",
      startedAt: (now || new Date()).toISOString(),
      expiresAt: null,
      autoRenew: false,
      consultQuotaTotal: consultQuotaTotal === undefined ? 1 : consultQuotaTotal,
      consultQuotaUsed: 0
    };
  }

  function expireSubscription(subscription, now) {
    if (!subscription || subscription.planId === "gratis" || !subscription.expiresAt ||
        new Date(subscription.expiresAt).getTime() > (now || new Date()).getTime()) {
      return subscription;
    }
    return Object.assign({}, createFreeSubscription(subscription.userId, now, 0), {
      id: subscription.id,
      status: "kedaluwarsa"
    });
  }

  function formatRupiah(amount) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(amount);
  }

  function addMonths(date, monthCount) {
    const result = new Date(date);
    const targetDay = result.getDate();
    result.setDate(1);
    result.setMonth(result.getMonth() + monthCount);
    const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
    result.setDate(Math.min(targetDay, lastDay));
    return result;
  }

  function formatDate(date) {
    if (!date) return "Tidak ada";
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(new Date(date));
  }

  function createLocalRepository(storage) {
    const store = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    const subscriptionKey = "petdoc.subscription";
    const historyKey = "petdoc.subscriptionHistory";
    const consultationKey = "petdoc.consultationHistory";
    const transportKey = "petdoc.transportHistory";
    if (!store) {
      throw new Error("Penyimpanan lokal tidak tersedia.");
    }

    return {
      loadSubscription: function () {
        const saved = store.getItem(subscriptionKey);
        let current = saved ? JSON.parse(saved) : createFreeSubscription();
        getEntitlements(current.planId);
        if (saved && current.planId === "gratis" && current.consultQuotaTotal == null) {
          current = Object.assign({}, current, { consultQuotaTotal: 1 });
          this.saveSubscription(current);
        }
        const updated = expireSubscription(current);
        if (updated !== current) this.saveSubscription(updated);
        return updated;
      },
      saveSubscription: function (subscription) {
        store.setItem(subscriptionKey, JSON.stringify(subscription));
        return subscription;
      },
      loadHistory: function () {
        const saved = store.getItem(historyKey);
        const history = saved ? JSON.parse(saved) : [];
        if (!Array.isArray(history)) {
          throw new Error("Riwayat langganan tidak valid.");
        }
        return history;
      },
      addHistory: function (entry) {
        const history = this.loadHistory();
        history.unshift(entry);
        store.setItem(historyKey, JSON.stringify(history));
      },
      loadConsultations: function () {
        const saved = store.getItem(consultationKey);
        const consultations = saved ? JSON.parse(saved) : [];
        if (!Array.isArray(consultations)) {
          throw new Error("Riwayat konsultasi tidak valid.");
        }
        return consultations;
      },
      addConsultation: function (entry) {
        const consultations = this.loadConsultations();
        consultations.unshift(entry);
        store.setItem(consultationKey, JSON.stringify(consultations));
      },
      loadTransportRequests: function () {
        const saved = store.getItem(transportKey);
        const requests = saved ? JSON.parse(saved) : [];
        if (!Array.isArray(requests)) {
          throw new Error("Riwayat antar jemput tidak valid.");
        }
        return requests;
      },
      addTransportRequest: function (request) {
        const requests = this.loadTransportRequests();
        requests.unshift(request);
        store.setItem(transportKey, JSON.stringify(requests));
      }
    };
  }

  function createMockPaymentService() {
    return {
      pay: function (order) {
        return Promise.resolve({
          transactionId: "MOCK-" + Date.now(),
          amount: order.amount,
          paidAt: new Date().toISOString(),
          method: "Simulasi pembayaran"
        });
      }
    };
  }

  return {
    PLANS,
    getEntitlements,
    canUse,
    getConsultationQuotaRemaining,
    consumeConsultationQuota,
    canAddPet,
    calculateTransportPrice,
    createFreeSubscription,
    expireSubscription,
    formatRupiah,
    addMonths,
    formatDate,
    createLocalRepository,
    createMockPaymentService
  };
}));
