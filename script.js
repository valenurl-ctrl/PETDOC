const screens = [...document.querySelectorAll(".screen")];
const modalBackdrop = document.querySelector("#modal-backdrop");
const modalContent = document.querySelector("#modal-content");
const Subscription = window.PetdocSubscriptions;
const TRANSPORT_EXAMPLE_PRICE = 40000;
const TRANSPORT_EXAMPLE_DISTANCE_KM = 1.2;
const pets = [
  {
    name: "Milo",
    category: "Kucing",
    breed: "Domestic Shorthair",
    gender: "Jantan",
    age: "2 tahun",
    weight: "4.2 kg",
    icon: "🐱"
  }
];
let activePetIndex = 0;
const paymentService = Subscription.createMockPaymentService();
let subscriptionRepository;
let currentSubscription;
let subscriptionLoadError = "";
try {
  subscriptionRepository = Subscription.createLocalRepository();
  currentSubscription = subscriptionRepository.loadSubscription();
} catch (error) {
  subscriptionLoadError = error.message || "Data langganan tidak dapat dimuat.";
  currentSubscription = Subscription.createFreeSubscription();
  subscriptionRepository = {
    loadSubscription() { throw error; },
    saveSubscription() { throw error; },
    loadHistory() { throw error; },
    addHistory() { throw error; },
    loadConsultations() { throw error; },
    addConsultation() { throw error; },
    loadTransportRequests() { throw error; },
    addTransportRequest() { throw error; }
  };
}
const categoryIcons = {
  "Kucing": "🐱",
  "Anjing": "🐶",
  "Kelinci": "🐰",
  "Burung": "🐦",
  "Reptil": "🦎",
  "Lainnya": "🐾"
};

function showScreen(screenName) {
  screens.forEach((screen) => {
    screen.classList.toggle("active", screen.dataset.screen === screenName);
  });

  document.querySelectorAll(".bottom-nav button").forEach((button) => {
    button.classList.toggle("active", button.dataset.go === screenName);
  });

  document.querySelectorAll(".screen-tabs button").forEach((button) => {
    button.classList.toggle("active", button.dataset.go === screenName);
  });

  const activeScreen = document.querySelector(`.screen[data-screen="${screenName}"]`);
  if (activeScreen) {
    activeScreen.scrollTop = 0;
  }
  if (screenName === "subscription") renderSubscriptionScreen();
  if (screenName === "benefits") renderBenefitsScreen();
  if (screenName === "transport") {
    refreshSubscription();
    renderTransportScreen();
  }
  if (screenName === "home" || screenName === "consult") {
    refreshSubscription();
    updateSubscriptionSummary();
  }
}

document.addEventListener("click", (event) => {
  const navigationButton = event.target.closest("[data-go]");
  if (!navigationButton) return;
  if (navigationButton.closest("#modal-content")) closeModal();
  showScreen(navigationButton.dataset.go);
});

function openModal(content) {
  modalContent.innerHTML = content;
  modalBackdrop.hidden = false;
  modalBackdrop.querySelector(".modal-close").focus();
}

function closeModal() {
  modalBackdrop.hidden = true;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  })[character]);
}

function refreshSubscription() {
  try {
    currentSubscription = subscriptionRepository.loadSubscription();
    subscriptionLoadError = "";
    return true;
  } catch (error) {
    subscriptionLoadError = error.message || "Data langganan tidak dapat dimuat.";
    return false;
  }
}

function currentPlanName() {
  return Subscription.PLANS[currentSubscription.planId].name;
}

function updateSubscriptionSummary() {
  const promo = document.querySelector("#home-subscription-promo");
  if (subscriptionLoadError) {
    promo.innerHTML = `
      <div role="alert"><strong>Langganan gagal dimuat</strong><p>${escapeHTML(subscriptionLoadError)}</p></div>
      <button type="button" class="promo-button" data-action="retry-subscription-load">Coba lagi</button>
    `;
    return;
  }
  if (!Subscription.canUse("onlineConsultation", currentSubscription)) {
    promo.innerHTML = `
      <div><strong>Butuh lebih banyak dukungan?</strong><p>Coba Plus untuk konsultasi tanpa batas.</p></div>
      <button type="button" class="promo-button" data-go="subscription">Lihat paket</button>
    `;
  } else {
    promo.innerHTML = `
      <div><strong>Paket ${currentPlanName()}</strong><p>Konsultasi online tanpa batas</p></div>
      <button type="button" class="promo-button" data-go="benefits">Lihat keuntungan</button>
    `;
  }
  const unlimitedConsultations = Subscription.canUse("onlineConsultation", currentSubscription);
  const remainingConsultationQuota = Subscription.getConsultationQuotaRemaining(currentSubscription);
  const specialistAccess = Subscription.canUse("specialistConsultation", currentSubscription);
  document.querySelector("#consult-price").textContent = unlimitedConsultations
    ? "Konsultasi online tanpa batas"
    : remainingConsultationQuota > 0
      ? `${remainingConsultationQuota} kuota chat tersedia`
      : "Tarif chat mengikuti rating dokter";
  document.querySelector("#consult-plan-note").textContent = unlimitedConsultations
    ? "Semua konsultasi termasuk dalam paketmu."
    : remainingConsultationQuota > 0
      ? "Gunakan kuota terlebih dahulu; setelah habis, tarif mengikuti dokter yang dipilih."
      : "Setiap dokter memiliki tarif per sesi sesuai ratingnya.";
  document.querySelectorAll(".doctor-list [data-action='open-chat']").forEach((button) => {
    button.textContent = button.dataset.specialist === "true" && !specialistAccess
      ? "Khusus Plus/Premium"
      : unlimitedConsultations
      ? "Mulai chat"
      : remainingConsultationQuota > 0
        ? "Gunakan kuota"
        : `Chat ${Subscription.formatRupiah(Number(button.dataset.price))}`;
  });
  document.querySelectorAll(".priority-badge").forEach((badge) => {
    badge.hidden = !Subscription.canUse("priorityResponse", currentSubscription);
  });
  renderPaidDoctors();
}

function renderPaidDoctors() {
  const section = document.querySelector("#paid-doctor-section");
  const list = document.querySelector("#paid-doctor-list");
  if (!section || !list) return;
  try {
    const paidConsultations = subscriptionRepository.loadConsultations()
      .filter((record) => record.paymentStatus === "dibayar")
      .slice(0, 3);
    section.hidden = paidConsultations.length === 0;
    document.querySelectorAll("[data-doctor-card]").forEach((card) => {
      const isPaid = paidConsultations.some((record) => record.doctorName === card.dataset.doctorCard);
      const badge = card.querySelector(".paid-doctor-badge");
      if (badge) badge.hidden = !isPaid;
    });
    list.innerHTML = paidConsultations.map((record) => `
      <article class="paid-doctor-card">
        <div class="doctor-photo${record.doctorName === "drh. Raka Pratama" ? " alt" : ""}">${record.doctorName === "drh. Raka Pratama" ? "👨🏽‍⚕️" : "👩🏻‍⚕️"}</div>
        <span>
          <strong>${escapeHTML(record.doctorName)}</strong>
          <small>${Subscription.formatRupiah(record.sessionPrice || 0)} • ${Subscription.formatDate(record.consultedAt)}</small>
        </span>
        <span class="paid-status">Sudah dibayar</span>
      </article>
    `).join("");
  } catch (error) {
    section.hidden = true;
  }
}

function planRank(planId) {
  return { gratis: 0, plus: 1, premium: 2 }[planId];
}

function getLatestConsultation() {
  const petName = pets[activePetIndex].name;
  return subscriptionRepository.loadConsultations().find((record) => record.petName === petName) || null;
}

function getPlanQuote(plan, consultation) {
  if (consultation && consultation.quotedPrices && Number.isFinite(consultation.quotedPrices[plan.id])) {
    return consultation.quotedPrices[plan.id];
  }
  return plan.startingPrice;
}

function renderSubscriptionScreen() {
  const planList = document.querySelector("#plan-list");
  if (!refreshSubscription()) {
    planList.innerHTML = `<p class="empty-state" role="alert">Langganan gagal dimuat: ${escapeHTML(subscriptionLoadError)}</p><button class="submit-button" type="button" data-action="retry-subscription-load">Coba lagi</button>`;
    document.querySelector("#comparison-body").innerHTML = "";
    return;
  }
  let consultation;
  try {
    consultation = getLatestConsultation();
  } catch (error) {
    document.querySelector("#subscription-quote-status").innerHTML =
      `<p class="empty-state" role="alert">Riwayat konsultasi gagal dimuat: ${escapeHTML(error.message)}</p>`;
    planList.innerHTML = "";
    document.querySelector("#comparison-body").innerHTML = "";
    return;
  }
  const quoteStatus = document.querySelector("#subscription-quote-status");
  quoteStatus.innerHTML = consultation
    ? `<p class="quote-ready"><strong>Penawaran dokter tersedia untuk ${escapeHTML(consultation.petName)}.</strong><br>Diagnosis: ${escapeHTML(consultation.diagnosis)} • ${Subscription.formatDate(consultation.consultedAt)}</p>`
    : `<p class="quote-pending">Harga di bawah adalah harga awal. Harga final ditentukan dokter umum online setelah meninjau kondisi hewan.</p>`;
  const cards = Object.values(Subscription.PLANS).map((plan) => {
    const active = plan.id === currentSubscription.planId;
    const hasQuote = Boolean(consultation && consultation.quotedPrices && Number.isFinite(consultation.quotedPrices[plan.id]));
    const price = getPlanQuote(plan, consultation);
    const buttonLabel = active ? "Paket aktif" :
      planRank(plan.id) > planRank(currentSubscription.planId) ? "Upgrade" : "Lihat paket";
    const disabled = active || planRank(plan.id) < planRank(currentSubscription.planId);
    return `
      <article class="plan-card${plan.popular ? " popular" : ""}${active ? " selected" : ""}">
        ${plan.popular ? '<span class="popular-label">Paling populer</span>' : ""}
        ${active ? '<span class="active-label">Paket aktif</span>' : ""}
        <h3>${plan.name}</h3>
        <p class="plan-price">${plan.id === "gratis"
          ? "Gratis"
          : `${hasQuote ? "" : "Mulai dari "}${Subscription.formatRupiah(price)}`}</p>
        <p class="plan-duration">${plan.durationLabel}</p>
        ${hasQuote ? '<p class="quote-source">Harga final setelah konsultasi</p>' : ""}
        <ul>${plan.benefits.map((benefit) => `<li><span aria-hidden="true">✓</span>${benefit}</li>`).join("")}</ul>
        <button class="submit-button plan-action" type="button" data-plan="${plan.id}" ${disabled ? "disabled" : ""}>${buttonLabel}</button>
      </article>
    `;
  }).join("");
  planList.innerHTML = cards || '<p class="empty-state">Paket belum tersedia.</p>';
  renderComparison();
}

function renderComparison() {
  const plans = Object.values(Subscription.PLANS);
  const entitlements = plans.map((plan) => plan.entitlements);
  const yesNo = (value) => value ? "✓" : "—";
  const rows = [
    ["Panduan & fitur darurat", entitlements.map((item) => yesNo(item.guide && item.emergency))],
    ["Pengingat", plans.map((plan) => plan.comparison.reminders)],
    ["Rekam medis digital", plans.map((plan) => plan.comparison.medicalRecord)],
    ["Konsultasi online", entitlements.map((item) => item.onlineConsultation.unlimited
      ? "Tanpa batas"
      : "Gunakan kuota, lalu bayar sesuai tarif dokter")],
    ["Akses dokter spesialis hewan", entitlements.map((item) => yesNo(item.specialistConsultation))],
    ["Respons dokter prioritas", entitlements.map((item) => yesNo(item.priorityResponse))],
    ["Antar jemput", entitlements.map((item) => item.transportFree ? "Gratis" : "Bayar sesuai jarak")]
  ];
  document.querySelector("#comparison-body").innerHTML = rows.map(([label, values]) =>
    `<tr><th scope="row">${label}</th>${values.map((value) => `<td>${value}</td>`).join("")}</tr>`
  ).join("");
}

function renderBenefitsScreen() {
  const content = document.querySelector("#benefits-content");
  if (!refreshSubscription()) {
    content.innerHTML = `<p class="empty-state" role="alert">Keuntungan gagal dimuat: ${escapeHTML(subscriptionLoadError)}</p><button class="submit-button" type="button" data-action="retry-subscription-load">Coba lagi</button>`;
    return;
  }
  const plan = Subscription.PLANS[currentSubscription.planId];
  const endDate = currentSubscription.expiresAt;
  const unlimitedConsultations = Subscription.canUse("onlineConsultation", currentSubscription);
  const remainingConsultationQuota = Subscription.getConsultationQuotaRemaining(currentSubscription);
  const consultationStatus = unlimitedConsultations
    ? "Tanpa batas"
    : remainingConsultationQuota > 0
      ? `${remainingConsultationQuota} kuota tersisa`
      : "Tarif sesuai rating dokter";
  const benefits = [
    { label: "Buku panduan kesehatan", feature: "guide", icon: "📖" },
    { label: "Panduan pertolongan pertama & fitur darurat", feature: "emergency", icon: "🆘" },
    { label: `Pengingat ${Subscription.getEntitlements(currentSubscription).reminders.level}`, feature: "reminders", icon: "🔔" },
    { label: `Rekam medis ${Subscription.getEntitlements(currentSubscription).medicalRecord}`, feature: "medicalRecord", icon: "📋" },
    { label: "Konsultasi online tanpa batas", feature: "onlineConsultation", icon: "💬" },
    { label: "Akses dokter spesialis hewan", feature: "specialistConsultation", icon: "🩺" },
    { label: "Respons dokter prioritas", feature: "priorityResponse", icon: "⚡" },
    {
      label: Subscription.getEntitlements(currentSubscription).transportFree
        ? "Antar jemput gratis"
        : "Antar jemput sesuai jarak",
      feature: "transportFree",
      icon: "🚗"
    }
  ];
  const benefitList = benefits.map((item) => {
    const unlocked = Subscription.canUse(item.feature, currentSubscription);
    return `<article class="benefit-row${unlocked ? "" : " locked"}">
      <span class="benefit-icon" aria-hidden="true">${item.icon}</span>
      <span class="benefit-label">${item.label}</span>
      ${unlocked
        ? '<span class="benefit-state" aria-label="Aktif">✓</span>'
        : '<span class="benefit-state" aria-label="Terkunci">🔒</span><button type="button" class="upgrade-link" data-go="subscription">Upgrade</button>'}
    </article>`;
  }).join("");
  let historyMarkup;
  try {
    const history = subscriptionRepository.loadHistory();
    historyMarkup = history.length
      ? history.map((entry) => `<article class="history-row"><strong>${escapeHTML(entry.planName)}</strong><span>${Subscription.formatDate(entry.startedAt)} • ${escapeHTML(entry.durationLabel || (entry.cycle === "tahunan" ? "Paket sebelumnya" : "Bulanan"))}${entry.diagnosis ? `<br>Diagnosis: ${escapeHTML(entry.diagnosis)}` : ""}</span><b>${Subscription.formatRupiah(entry.amount)}</b></article>`).join("")
      : '<p class="empty-state">Belum ada riwayat langganan.</p>';
  } catch (error) {
    historyMarkup = `<p class="empty-state" role="alert">Riwayat gagal dimuat: ${escapeHTML(error.message)}</p>`;
  }
  content.innerHTML = `
    <article class="membership-card">
      <span class="membership-kicker">PAKET SAAT INI</span>
      <h3>${plan.name}</h3>
      <p>Masa aktif sejak ${Subscription.formatDate(currentSubscription.startedAt)}</p>
      <p>${currentSubscription.autoRenew ? "Perpanjangan berikutnya" : "Berakhir"}: ${Subscription.formatDate(endDate)}</p>
      <div class="quota-heading"><strong>Konsultasi online</strong><span>${consultationStatus}</span></div>
      ${unlimitedConsultations ? "" : `<p class="membership-note">${remainingConsultationQuota > 0
        ? "Gunakan kuota yang tersedia; setelah habis, tarif chat mengikuti rating dokter."
        : "Tarif chat per sesi mengikuti rating dokter yang dipilih."}</p>`}
    </article>
    <section class="benefits-section"><h3>Keuntungan paketmu</h3><div class="benefits-list">${benefitList}</div></section>
    <section class="renewal-card">
      <div><h3>Perpanjangan otomatis</h3><p>${currentSubscription.autoRenew ? "Paket akan diperpanjang otomatis." : "Paket tidak diperpanjang otomatis."}</p></div>
      <label class="switch-control"><input type="checkbox" data-action="toggle-renewal" ${currentSubscription.autoRenew ? "checked" : ""} ${!Subscription.canUse("onlineConsultation", currentSubscription) || currentSubscription.status === "akan_berakhir" ? "disabled" : ""}><span class="switch-slider"></span><span class="visually-hidden">Perpanjangan otomatis</span></label>
      ${Subscription.canUse("onlineConsultation", currentSubscription) && currentSubscription.status !== "akan_berakhir"
        ? '<button class="cancel-link" type="button" data-action="cancel-subscription">Berhenti berlangganan</button>'
        : ""}
    </section>
    <section class="history-section"><h3>Riwayat langganan</h3><div class="history-list">${historyMarkup}</div></section>
  `;
}

function openOrderConfirmation(planId) {
  const plan = Subscription.PLANS[planId];
  const consultation = getLatestConsultation();
  if (!consultation || !consultation.quotedPrices || !Number.isFinite(consultation.quotedPrices[planId])) {
    openModal(`
      <h2 id="modal-title">Konsultasi dulu untuk harga final</h2>
      <p>Harga ${plan.name} mulai dari ${Subscription.formatRupiah(plan.startingPrice)} untuk ${plan.durationLabel}. Dokter umum online akan meninjau kondisi dan mencatat harga final untuk ${pets[activePetIndex].name}.</p>
      <button class="submit-button" type="button" data-go="consult">Konsultasi dokter umum online</button>
    `);
    return;
  }
  const amount = getPlanQuote(plan, consultation);
  openModal(`
    <h2 id="modal-title">Ringkasan pesanan</h2>
    <p>Penawaran dokter untuk ${escapeHTML(consultation.petName)} setelah konsultasi tentang ${escapeHTML(consultation.diagnosis)}.</p>
    <div class="order-summary"><span>${plan.name} • ${plan.durationLabel}</span><strong>${Subscription.formatRupiah(amount)}</strong></div>
    <p class="payment-note">Pembayaran ini simulasi. Tidak ada data kartu yang diminta atau disimpan.</p>
    <button class="submit-button" type="button" data-action="confirm-payment" data-plan="${planId}">Konfirmasi & bayar</button>
  `);
}

async function completeMockPayment(planId) {
  const plan = Subscription.PLANS[planId];
  modalContent.innerHTML = `<div class="loading-state" role="status">Memproses pembayaran tiruan...</div>`;
  try {
    const consultation = getLatestConsultation();
    if (!consultation || !consultation.quotedPrices || !Number.isFinite(consultation.quotedPrices[planId])) {
      openOrderConfirmation(planId);
      return;
    }
    const amount = getPlanQuote(plan, consultation);
    const billingCycle = plan.durationMonths === 3 ? "3_bulan" : "bulanan";
    const order = { amount, planId, billingCycle };
    const payment = await paymentService.pay(order);
    const startedAt = new Date();
    const expiresAt = Subscription.addMonths(startedAt, plan.durationMonths);
    currentSubscription = {
      id: payment.transactionId,
      userId: currentSubscription.userId,
      planId,
      billingCycle,
      status: "aktif",
      startedAt: startedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      autoRenew: true,
      consultQuotaTotal: null,
      consultQuotaUsed: 0,
      consultationId: consultation.id
    };
    subscriptionRepository.saveSubscription(currentSubscription);
    subscriptionRepository.addHistory({
      planId,
      planName: plan.name,
      cycle: billingCycle,
      durationLabel: plan.durationLabel,
      amount,
      startedAt: currentSubscription.startedAt,
      diagnosis: consultation.diagnosis,
      transactionId: payment.transactionId
    });
    updateSubscriptionSummary();
    renderSubscriptionScreen();
    modalContent.innerHTML = `
      <div class="modal-success">
        <div class="success-icon">✓</div>
        <h2 id="modal-title">Langganan aktif!</h2>
        <p>Paket ${plan.name} sudah aktif. Selamat menikmati keuntungannya.</p>
        <button class="submit-button" type="button" data-action="payment-done">Lihat keuntungan</button>
      </div>
    `;
  } catch (error) {
    modalContent.innerHTML = `
      <h2 id="modal-title">Pembayaran belum berhasil</h2>
      <p>${escapeHTML(error.message || "Terjadi kendala saat memproses pembayaran tiruan.")}</p>
      <button class="submit-button" type="button" data-action="retry-payment" data-plan="${planId}">Coba lagi</button>
    `;
  }
}

function openConsultationResultForm(doctorName, accessNote, sessionPrice, paymentStatus = "termasuk_paket") {
  const pet = pets[activePetIndex];
  const plus = Subscription.PLANS.plus;
  const premium = Subscription.PLANS.premium;
  openModal(`
    <h2 id="modal-title">Konsultasi dokter umum online</h2>
    <p>${escapeHTML(accessNote)} Tarif chat ${Subscription.formatRupiah(sessionPrice)} per sesi mengikuti rating ${escapeHTML(doctorName)}. Simulasikan hasil konsultasi untuk ${escapeHTML(pet.name)}.</p>
    <form id="consultation-result-form">
      <label for="consult-diagnosis">Diagnosis atau kondisi hewan</label>
      <textarea id="consult-diagnosis" placeholder="Contoh: hasil pemeriksaan dan catatan dokter..." required></textarea>
      <label for="quote-plus">Penawaran Plus • mulai ${Subscription.formatRupiah(plus.startingPrice)}</label>
      <input id="quote-plus" type="number" min="${plus.startingPrice}" step="1000" value="${plus.startingPrice}" required>
      <label for="quote-premium">Penawaran Premium • mulai ${Subscription.formatRupiah(premium.startingPrice)}</label>
      <input id="quote-premium" type="number" min="${premium.startingPrice}" step="1000" value="${premium.startingPrice}" required>
      <p class="payment-note">Penawaran langganan Plus/Premium akan dicatat terpisah setelah penilaian dokter.</p>
      <button class="submit-button" type="submit">Simpan hasil konsultasi</button>
    </form>
  `);
  document.querySelector("#consultation-result-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const quotedPrices = {
      plus: Number(document.querySelector("#quote-plus").value),
      premium: Number(document.querySelector("#quote-premium").value)
    };
    if (quotedPrices.plus < plus.startingPrice || quotedPrices.premium < premium.startingPrice) {
      openModal(`
        <h2 id="modal-title">Harga penawaran tidak valid</h2>
        <p>Harga final tidak boleh lebih rendah dari harga awal paket.</p>
        <button class="submit-button" type="button" data-close-modal>Kembali</button>
      `);
      return;
    }
    const consultation = {
      id: `consult-${Date.now()}`,
      petName: pet.name,
      doctorName,
      diagnosis: document.querySelector("#consult-diagnosis").value.trim(),
      quotedPrices,
      sessionPrice,
      paymentStatus,
      consultedAt: new Date().toISOString()
    };
    try {
      subscriptionRepository.addConsultation(consultation);
      updateSubscriptionSummary();
      openModal(`
        <div class="modal-success">
          <div class="success-icon">✓</div>
          <h2 id="modal-title">Hasil konsultasi tersimpan</h2>
          <p>Penawaran Plus ${Subscription.formatRupiah(quotedPrices.plus)} dan Premium ${Subscription.formatRupiah(quotedPrices.premium)} tersimpan untuk ${escapeHTML(pet.name)}.</p>
          <button class="submit-button" type="button" data-go="subscription">Lihat paket</button>
        </div>
      `);
    } catch (error) {
      openModal(`
        <h2 id="modal-title">Hasil konsultasi gagal disimpan</h2>
        <p>${escapeHTML(error.message)}</p>
        <button class="submit-button" type="button" data-close-modal>Kembali</button>
      `);
    }
  });
}

function startConsultation(doctorName, sessionPrice, isSpecialist) {
  const price = Number(sessionPrice);
  if (!Number.isFinite(price) || price <= 0) {
    openModal(`
      <h2 id="modal-title">Tarif dokter tidak tersedia</h2>
      <p>Silakan pilih dokter dengan tarif konsultasi yang valid.</p>
      <button class="submit-button" type="button" data-close-modal>Kembali</button>
    `);
    return;
  }
  if (!refreshSubscription()) {
    openModal(`
      <h2 id="modal-title">Kuota konsultasi belum dapat diperiksa</h2>
      <p>${escapeHTML(subscriptionLoadError)}</p>
      <button class="submit-button" type="button" data-action="retry-consultation-start" data-doctor="${escapeHTML(doctorName)}" data-price="${price}" data-specialist="${Boolean(isSpecialist)}">Coba lagi</button>
    `);
    return;
  }

  if (isSpecialist && !Subscription.canUse("specialistConsultation", currentSubscription)) {
    openModal(`
      <h2 id="modal-title">Dokter spesialis khusus pelanggan</h2>
      <p>Akses dokter spesialis hewan tersedia untuk pelanggan Plus dan Premium.</p>
      <button class="submit-button" type="button" data-go="subscription">Lihat paket Plus/Premium</button>
    `);
    return;
  }

  if (Subscription.canUse("onlineConsultation", currentSubscription)) {
    openConsultationResultForm(doctorName, "Sesi ini termasuk dalam paket aktifmu.", price);
    return;
  }

  if (Subscription.getConsultationQuotaRemaining(currentSubscription) > 0) {
    try {
      const updatedSubscription = Subscription.consumeConsultationQuota(currentSubscription);
      subscriptionRepository.saveSubscription(updatedSubscription);
      currentSubscription = updatedSubscription;
      updateSubscriptionSummary();
      openConsultationResultForm(doctorName, "1 kuota konsultasi telah digunakan.", price);
    } catch (error) {
      openModal(`
        <h2 id="modal-title">Kuota konsultasi gagal digunakan</h2>
        <p>${escapeHTML(error.message || "Kuota konsultasi tidak dapat diperbarui.")}</p>
        <button class="submit-button" type="button" data-close-modal>Kembali</button>
      `);
    }
    return;
  }

  openModal(`
    <h2 id="modal-title">Kuota chat habis</h2>
    <p>Tarif chat ${escapeHTML(doctorName)} adalah ${Subscription.formatRupiah(price)} per sesi sesuai rating dokter. Pembayaran ini simulasi.</p>
    <button class="submit-button" type="button" data-action="pay-consultation-session" data-doctor="${escapeHTML(doctorName)}" data-price="${price}">Bayar & mulai chat</button>
  `);
}

async function payForConsultationSession(doctorName, sessionPrice) {
  const price = Number(sessionPrice);
  modalContent.innerHTML = '<div class="loading-state" role="status">Memproses pembayaran simulasi...</div>';
  try {
    const payment = await paymentService.pay({
      amount: price,
      type: "consultation",
      doctorName
    });
    openConsultationResultForm(
      doctorName,
      `Pembayaran ${Subscription.formatRupiah(payment.amount)} berhasil (simulasi).`,
      price,
      "dibayar"
    );
  } catch (error) {
    openModal(`
      <h2 id="modal-title">Pembayaran belum berhasil</h2>
      <p>${escapeHTML(error.message || "Terjadi kendala saat memproses pembayaran.")}</p>
      <button class="submit-button" type="button" data-action="retry-consultation-payment" data-doctor="${escapeHTML(doctorName)}" data-price="${price}">Coba lagi</button>
    `);
  }
}

function renderTransportScreen() {
  const status = document.querySelector("#transport-status");
  const historyList = document.querySelector("#transport-history");
  try {
    const requests = subscriptionRepository.loadTransportRequests();
    const latestRequest = requests[0];
    const pickupAddress = latestRequest ? latestRequest.pickupAddress : "Rumah Alief";
    const destination = latestRequest ? latestRequest.destination : "Klinik Hewan Sehat";
    document.querySelector("#transport-pickup").textContent = pickupAddress;
    document.querySelector("#transport-destination").textContent = destination;
    document.querySelector("#transport-map-pickup-label").textContent = pickupAddress;
    document.querySelector("#transport-map-destination-label").textContent = destination;
    document.querySelector(".transport-map").classList.toggle("has-request", Boolean(latestRequest));
    const transportFree = Subscription.getEntitlements(currentSubscription).transportFree;
    const currentPrice = Subscription.calculateTransportPrice(TRANSPORT_EXAMPLE_PRICE, currentSubscription);
    status.innerHTML = latestRequest
      ? `<strong>Permintaan dijadwalkan</strong><span>${escapeHTML(latestRequest.petName)} • ${escapeHTML(latestRequest.pickupDate)} pukul ${escapeHTML(latestRequest.pickupTime)}</span>`
      : "<strong>Siap mengantar hewanmu</strong><span>Pilih tujuan dan jadwal untuk membuat permintaan.</span>";
    status.innerHTML += transportFree
      ? '<span class="transport-benefit-note">Antar jemput gratis termasuk paket Plus/Premium.</span>'
      : `<span class="transport-benefit-note">Tarif simulasi ${Subscription.formatRupiah(currentPrice)} untuk jarak ${TRANSPORT_EXAMPLE_DISTANCE_KM} km; tarif nyata mengikuti jarak.</span>`;
    historyList.innerHTML = latestRequest
      ? `<article class="transport-history-card"><strong>${escapeHTML(latestRequest.petName)} ke ${escapeHTML(latestRequest.destination)}</strong><span>${escapeHTML(latestRequest.pickupDate)} • ${escapeHTML(latestRequest.pickupTime)}</span><span>${latestRequest.transportPrice === 0 ? "Gratis (paket)" : Subscription.formatRupiah(latestRequest.transportPrice || currentPrice)}</span></article>`
      : '<p class="empty-state">Belum ada permintaan antar jemput.</p>';
  } catch (error) {
    status.innerHTML = `<p role="alert">Data antar jemput gagal dimuat: ${escapeHTML(error.message)}</p><button class="submit-button" type="button" data-action="retry-transport">Coba lagi</button>`;
    historyList.innerHTML = "";
  }
}

function openEmergencyModal() {
  openModal(`
    <h2 id="modal-title">Bantuan darurat</h2>
    <p>Pilih rumah sakit atau klinik hewan terdekat untuk Milo.</p>
    <div class="clinic-list">
      <button class="clinic-option" type="button" data-action="select-emergency-clinic" data-clinic="Rumah Sakit Hewan 24 Jam">
        <span class="clinic-option-icon">🏥</span>
        <span><strong>Rumah Sakit Hewan 24 Jam</strong><small>0.8 km • Buka 24 jam • estimasi 12 menit</small></span>
        <b>›</b>
      </button>
      <button class="clinic-option" type="button" data-action="select-emergency-clinic" data-clinic="Klinik Hewan Sehat">
        <span class="clinic-option-icon">🩺</span>
        <span><strong>Klinik Hewan Sehat</strong><small>1.2 km • Buka sampai 22.00 • estimasi 18 menit</small></span>
        <b>›</b>
      </button>
      <button class="clinic-option" type="button" data-action="select-emergency-clinic" data-clinic="Rumah Sakit Anabul Care">
        <span class="clinic-option-icon">🚑</span>
        <span><strong>Rumah Sakit Anabul Care</strong><small>2.1 km • Gawat darurat • estimasi 25 menit</small></span>
        <b>›</b>
      </button>
    </div>
  `);
}

function startEmergencyRoute(emergencyDestination) {
  closeModal();
  showScreen("transport");
  document.querySelector("#transport-destination").textContent = emergencyDestination;
  document.querySelector("#transport-map-destination-label").textContent = emergencyDestination;
  openTransportBookingForm(emergencyDestination);
  document.querySelector("#transport-destination-input").focus();
}

function openTransportBookingForm(defaultDestination = "") {
  const transportFree = Subscription.getEntitlements(currentSubscription).transportFree;
  const transportPrice = Subscription.calculateTransportPrice(TRANSPORT_EXAMPLE_PRICE, currentSubscription);
  const petOptions = pets.map((pet) =>
    `<option value="${escapeHTML(pet.name)}">${escapeHTML(pet.name)} • ${escapeHTML(pet.category)}</option>`
  ).join("");
  openModal(`
    <h2 id="modal-title">Jadwalkan antar jemput</h2>
    <p>Isi tujuan dan waktu yang kamu inginkan. Peta perjalanan ditampilkan sebagai simulasi.</p>
    <p class="payment-note">${transportFree
    ? "Gratis untuk pelanggan Plus dan Premium selama paket aktif."
    : `Tarif simulasi ${Subscription.formatRupiah(transportPrice)} (contoh jarak ${TRANSPORT_EXAMPLE_DISTANCE_KM} km). Tarif nyata akan menyesuaikan jarak; peta saat ini masih simulasi.`}</p>
    <form id="transport-booking-form">
      <label for="transport-pet">Hewan</label>
      <select id="transport-pet" required>${petOptions}</select>
      <label for="transport-pickup-input">Alamat jemput</label>
      <input id="transport-pickup-input" value="Rumah Alief" required>
      <label for="transport-destination-input">Tujuan pengantaran</label>
      <input id="transport-destination-input" value="${escapeHTML(defaultDestination)}" placeholder="Contoh: Klinik Hewan Sehat" required>
      <div class="form-grid">
        <div>
          <label for="transport-date">Tanggal jemput</label>
          <input id="transport-date" type="date" required>
        </div>
        <div>
          <label for="transport-time">Waktu jemput</label>
          <input id="transport-time" type="time" required>
        </div>
      </div>
      <button class="submit-button" type="submit">${transportFree ? "Jadwalkan gratis" : `Bayar ${Subscription.formatRupiah(transportPrice)} & jadwalkan`}</button>
    </form>
  `);
  document.querySelector("#transport-booking-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const request = {
      id: `transport-${Date.now()}`,
      petName: document.querySelector("#transport-pet").value,
      pickupAddress: document.querySelector("#transport-pickup-input").value.trim(),
      destination: document.querySelector("#transport-destination-input").value.trim(),
      pickupDate: document.querySelector("#transport-date").value,
      pickupTime: document.querySelector("#transport-time").value,
      transportPrice,
      status: "dijadwalkan",
      requestedAt: new Date().toISOString()
    };
    const submitButton = document.querySelector("#transport-booking-form button[type='submit']");
    submitButton.disabled = true;
    submitButton.textContent = transportPrice ? "Memproses pembayaran simulasi..." : "Menyimpan permintaan...";
    try {
      if (transportPrice > 0) {
        const payment = await paymentService.pay({
          amount: transportPrice,
          type: "transport",
          destination: request.destination
        });
        request.transactionId = payment.transactionId;
        request.paymentStatus = "dibayar_simulasi";
      } else {
        request.paymentStatus = "termasuk_paket";
      }
      subscriptionRepository.addTransportRequest(request);
      renderTransportScreen();
      openModal(`
        <div class="modal-success">
          <div class="success-icon">✓</div>
          <h2 id="modal-title">Permintaan tercatat</h2>
          <p>Antar jemput ${escapeHTML(request.petName)} ke ${escapeHTML(request.destination)} dijadwalkan pada ${escapeHTML(request.pickupDate)} pukul ${escapeHTML(request.pickupTime)}. ${transportPrice > 0
            ? `Tarif ${Subscription.formatRupiah(transportPrice)} dibayar dalam simulasi.`
            : "Biaya gratis termasuk paket aktifmu."}</p>
          <button class="submit-button" type="button" data-close-modal>Lihat peta</button>
        </div>
      `);
    } catch (error) {
      openModal(`
        <h2 id="modal-title">Permintaan gagal disimpan</h2>
        <p>${escapeHTML(error.message)}</p>
        <button class="submit-button" type="button" data-close-modal>Kembali</button>
      `);
    }
  });
}

function openCancellationConfirmation() {
  openModal(`
    <h2 id="modal-title">Berhenti berlangganan?</h2>
    <p>Keuntungan tetap aktif sampai ${Subscription.formatDate(currentSubscription.expiresAt)}. Setelah itu akun kembali ke paket Gratis.</p>
    <button class="submit-button" type="button" data-action="confirm-cancel">Ya, berhenti berlangganan</button>
  `);
}

function updatePetCard() {
  const pet = pets[activePetIndex];
  document.querySelector(".pet-avatar").textContent = pet.icon;
  document.querySelector(".pet-details h3").textContent = pet.name;
  document.querySelector(".pet-details span").textContent = `${pet.category} • ${pet.age}`;
}

function openPetPicker() {
  const petOptions = pets.map((pet, index) => `
    <button class="pet-option${index === activePetIndex ? " active" : ""}" type="button" data-pet-index="${index}">
      <span class="pet-option-avatar">${pet.icon}</span>
      <span>
        <strong>${pet.name}</strong>
        <small>${pet.category} • ${pet.breed} • ${pet.age}</small>
      </span>
      <b>${index === activePetIndex ? "✓" : "›"}</b>
    </button>
  `).join("");

  openModal(`
    <h2 id="modal-title">Pilih hewan peliharaan</h2>
    <p>Pilih salah satu hewan atau tambahkan hewan baru.</p>
    <div class="pet-picker">${petOptions}</div>
    <button class="add-pet-button" type="button" data-action="add-pet">+ Tambah hewan peliharaan</button>
  `);
}

function openAddPetForm() {
  if (!Subscription.canAddPet(pets.length, currentSubscription)) {
    openModal(`
      <h2 id="modal-title">Tambah hewan dengan Plus</h2>
      <p>Paket Gratis mencakup pengingat untuk 1 hewan. Upgrade ke Plus untuk menambahkan lebih banyak hewan.</p>
      <button class="submit-button" type="button" data-go="subscription" data-close-modal>Lihat paket Plus</button>
    `);
    return;
  }
  openModal(`
    <h2 id="modal-title">Tambah hewan peliharaan</h2>
    <p>Lengkapi data hewan agar layanan dan pengingat lebih sesuai.</p>
    <form id="add-pet-form">
      <div class="form-grid">
        <div class="full-width">
          <label for="pet-category">Kategori hewan</label>
          <select id="pet-category" required>
            <option value="">Pilih kategori</option>
            <option>Kucing</option>
            <option>Anjing</option>
            <option>Kelinci</option>
            <option>Burung</option>
            <option>Reptil</option>
            <option>Lainnya</option>
          </select>
        </div>
        <div class="full-width">
          <label for="pet-new-name">Nama hewan</label>
          <input id="pet-new-name" placeholder="Contoh: Bella" required>
        </div>
        <div class="full-width">
          <label for="pet-breed">Ras / jenis</label>
          <input id="pet-breed" placeholder="Contoh: Persia atau Kampung" required>
        </div>
        <div>
          <label for="pet-gender">Jenis kelamin</label>
          <select id="pet-gender" required>
            <option value="">Pilih</option>
            <option>Jantan</option>
            <option>Betina</option>
          </select>
        </div>
        <div>
          <label for="pet-age">Usia</label>
          <input id="pet-age" placeholder="Contoh: 2 tahun" required>
        </div>
        <div class="full-width">
          <label for="pet-weight">Berat badan</label>
          <input id="pet-weight" placeholder="Contoh: 4.2 kg" required>
        </div>
      </div>
      <button class="submit-button" type="submit">Simpan hewan</button>
    </form>
  `);

  document.querySelector("#add-pet-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const category = document.querySelector("#pet-category").value;
    const pet = {
      name: document.querySelector("#pet-new-name").value.trim(),
      category,
      breed: document.querySelector("#pet-breed").value.trim(),
      gender: document.querySelector("#pet-gender").value,
      age: document.querySelector("#pet-age").value.trim(),
      weight: document.querySelector("#pet-weight").value.trim(),
      icon: categoryIcons[category]
    };

    pets.push(pet);
    activePetIndex = pets.length - 1;
    updatePetCard();
    openModal(`
      <div class="modal-success">
        <div class="success-icon">✓</div>
        <h2 id="modal-title">Hewan berhasil ditambahkan</h2>
        <div class="pet-summary">
          <span class="pet-option-avatar">${pet.icon}</span>
          <div>
            <h3>${pet.name}</h3>
            <p>${pet.category} • ${pet.breed}<br>${pet.gender} • ${pet.age} • ${pet.weight}</p>
          </div>
        </div>
        <button class="submit-button" type="button" data-close-modal>Selesai</button>
      </div>
    `);
  });
}

document.querySelector(".modal-close").addEventListener("click", closeModal);

document.querySelector(".pet-switch").addEventListener("click", openPetPicker);

modalBackdrop.addEventListener("click", (event) => {
  if (event.target === modalBackdrop) {
    closeModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modalBackdrop.hidden) {
    closeModal();
  }
});

document.querySelector('[data-action="open-consultation"]').addEventListener("click", () => {
  showScreen("consult");
});

document.querySelector('[data-action="open-complaint"]').addEventListener("click", () => {
  openModal(`
    <h2 id="modal-title">Laporkan keluhan</h2>
    <p>Isi informasi singkat agar dokter dapat memahami kondisi hewanmu.</p>
    <form id="complaint-form">
      <label for="pet-name">Nama hewan</label>
      <input id="pet-name" value="Milo" required>
      <label for="symptom">Gejala atau keluhan</label>
      <textarea id="symptom" placeholder="Contoh: tidak mau makan sejak kemarin..." required></textarea>
      <label for="duration">Sudah berlangsung</label>
      <select id="duration">
        <option>Kurang dari 24 jam</option>
        <option>1–3 hari</option>
        <option>Lebih dari 3 hari</option>
      </select>
      <button class="submit-button" type="submit">Kirim keluhan</button>
    </form>
  `);

  document.querySelector("#complaint-form").addEventListener("submit", (event) => {
    event.preventDefault();
    openModal(`
      <div class="modal-success">
        <div class="success-icon">✓</div>
        <h2 id="modal-title">Keluhan terkirim</h2>
        <p>Dokter akan meninjau informasi Milo dan akan membalas dalam 15 menit.</p>
        <button class="submit-button" type="button" data-close-modal>Kembali ke aplikasi</button>
      </div>
    `);
  });
});

document.querySelectorAll('[data-action="open-chat"]').forEach((button) => {
  button.addEventListener("click", () => {
    startConsultation(button.dataset.doctor, button.dataset.price, button.dataset.specialist === "true");
  });
});

document.addEventListener("click", (event) => {
  const planButton = event.target.closest(".plan-action[data-plan]");
  if (planButton && !planButton.disabled) {
    openOrderConfirmation(planButton.dataset.plan);
    return;
  }

  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  if (actionButton.dataset.action === "confirm-payment" || actionButton.dataset.action === "retry-payment") {
    completeMockPayment(actionButton.dataset.plan);
  } else if (actionButton.dataset.action === "pay-consultation-session" || actionButton.dataset.action === "retry-consultation-payment") {
    payForConsultationSession(actionButton.dataset.doctor, actionButton.dataset.price);
  } else if (actionButton.dataset.action === "retry-consultation-start") {
    startConsultation(actionButton.dataset.doctor, actionButton.dataset.price, actionButton.dataset.specialist === "true");
  } else if (actionButton.dataset.action === "retry-subscription-load") {
    refreshSubscription();
    updateSubscriptionSummary();
    renderSubscriptionScreen();
    renderBenefitsScreen();
  } else if (actionButton.dataset.action === "book-transport") {
    openTransportBookingForm();
  } else if (actionButton.dataset.action === "retry-transport") {
    renderTransportScreen();
  } else if (actionButton.dataset.action === "open-emergency") {
    openEmergencyModal();
  } else if (actionButton.dataset.action === "select-emergency-clinic") {
    startEmergencyRoute(actionButton.dataset.clinic);
  } else if (actionButton.dataset.action === "payment-done") {
    closeModal();
    showScreen("benefits");
  } else if (actionButton.dataset.action === "cancel-subscription") {
    openCancellationConfirmation();
  } else if (actionButton.dataset.action === "confirm-cancel") {
    currentSubscription.autoRenew = false;
    currentSubscription.status = "akan_berakhir";
    subscriptionRepository.saveSubscription(currentSubscription);
    closeModal();
    renderBenefitsScreen();
    updateSubscriptionSummary();
  }
});

document.addEventListener("change", (event) => {
  if (event.target.matches('[data-action="toggle-renewal"]')) {
    currentSubscription.autoRenew = event.target.checked;
    if (currentSubscription.status === "akan_berakhir" && event.target.checked) {
      currentSubscription.status = "aktif";
    }
    subscriptionRepository.saveSubscription(currentSubscription);
    renderBenefitsScreen();
  }
});

modalContent.addEventListener("click", (event) => {
  const petOption = event.target.closest("[data-pet-index]");
  if (petOption) {
    activePetIndex = Number(petOption.dataset.petIndex);
    updatePetCard();
    closeModal();
    return;
  }

  if (event.target.closest('[data-action="add-pet"]')) {
    openAddPetForm();
    return;
  }

  if (event.target.closest("[data-close-modal]")) {
    closeModal();
  }
});

updateSubscriptionSummary();
