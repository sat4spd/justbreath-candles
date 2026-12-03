(() => {
  const PAGE_SIZE = 24;
  let allProducts = [];
  let filtered = [];
  let currentPage = 1;

  const els = {
    grid: document.getElementById("product-grid"),
    search: document.getElementById("search-input"),
    cat: document.getElementById("filter-category"),
    wax: document.getElementById("filter-wax"),
    sort: document.getElementById("sort-by"),
    hasImage: document.getElementById("filter-has-image"),
    reset: document.getElementById("reset-filters"),
    summaryTop: document.getElementById("results-summary"),
    summaryBottom: document.getElementById("results-summary-bottom"),
    pagTop: document.getElementById("pagination-top"),
    pagBottom: document.getElementById("pagination-bottom"),
    modal: document.getElementById("product-modal"),
    modalBody: document.getElementById("modal-body"),
    modalClose: document.getElementById("modal-close"),
    modalBackdrop: document.getElementById("modal-backdrop"),
    enquiryForm: document.getElementById("enquiry-form"),
    enquiryStatus: document.getElementById("enquiry-status"),
  };

  function esc(str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatINR(val) {
    if (val == null || Number.isNaN(Number(val))) return "Price on enquiry";
    return "₹" + Number(val).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  }

  function buildDescription(p) {
    if (p.description && p.description.length >= 25) return p.description;
    const parts = [];
    if (p.wax_type && p.wax_type !== "Unknown") parts.push(`Crafted with ${p.wax_type.toLowerCase()} wax`);
    else parts.push(`Handcrafted ${(p.category || "artisan").toLowerCase()} candle`);
    if (p.candle_type && p.candle_type !== "Other") parts.push(`in a ${p.candle_type.toLowerCase()} format`);
    const details = [];
    if (p.fragrance) details.push(`${p.fragrance} fragrance`);
    if (p.weight_g) details.push(`${p.weight_g}g net weight`);
    if (p.burn_time_h) details.push(`up to ${p.burn_time_h} hours burn time`);
    if (p.pack_size) details.push(`pack of ${p.pack_size}`);
    if (p.colour) details.push(`${p.colour.toLowerCase()} finish`);
    return parts.join(" ") + (details.length ? " featuring " + details.join(", ") + "." : " for retail, gifting, and bespoke hospitality.");
  }

  async function init() {
    try {
      const resp = await fetch("data/catalogue.json");
      const data = await resp.json();
      allProducts = data.products || [];

      document.getElementById("stat-products").textContent = (data.stats?.total_products || allProducts.length).toLocaleString();
      document.getElementById("nav-count").textContent = allProducts.length.toLocaleString();

      populateSelect(els.cat, data.stats?.categories || [], "All Categories");
      populateSelect(els.wax, data.stats?.wax_types || [], "All Wax Types");

      const params = new URLSearchParams(window.location.search);
      const qParam = params.get("q");
      const pidParam = params.get("product");
      if (qParam) els.search.value = qParam;

      applyFilters();

      if (pidParam) {
        openModal(pidParam);
      }
    } catch (err) {
      els.summaryTop.textContent = "Failed to load catalogue.json.";
      console.error(err);
    }
  }

  function populateSelect(select, values, defaultLabel) {
    select.innerHTML = `<option value="">${defaultLabel}</option>`;
    values.forEach((v) => {
      if (!v) return;
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      select.appendChild(opt);
    });
  }

  function applyFilters() {
    const q = els.search.value.trim().toLowerCase();
    const cat = els.cat.value;
    const wax = els.wax.value;
    const imgOnly = els.hasImage.checked;
    const sortBy = els.sort.value;

    filtered = allProducts.filter((p) => {
      if (cat && p.category !== cat) return false;
      if (wax && p.wax_type !== wax) return false;
      if (imgOnly && !p.image_url) return false;
      if (q) {
        const hay = [p.id, p.name, p.category, p.wax_type, p.fragrance, p.colour, p.description]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "price-asc") {
      filtered.sort((a, b) => (a.min_inr ?? 1e12) - (b.min_inr ?? 1e12));
    } else if (sortBy === "price-desc") {
      filtered.sort((a, b) => (b.min_inr ?? -1) - (a.min_inr ?? -1));
    } else if (sortBy === "moq-asc") {
      filtered.sort((a, b) => (a.min_moq ?? 1e12) - (b.min_moq ?? 1e12));
    }

    currentPage = 1;
    render();
  }

  function render() {
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    currentPage = Math.min(currentPage, totalPages);
    const start = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(start, start + PAGE_SIZE);

    const summaryText = total
      ? `Showing ${start + 1}–${Math.min(start + PAGE_SIZE, total)} of ${total.toLocaleString()} candle products`
      : "No matching products found. Try clearing some filters.";
    els.summaryTop.textContent = summaryText;
    els.summaryBottom.textContent = summaryText;

    if (!pageItems.length) {
      els.grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:48px;color:var(--muted);">No products match your search criteria.</div>`;
    } else {
      els.grid.innerHTML = pageItems.map(renderCard).join("");
    }

    renderPagination(els.pagTop, totalPages);
    renderPagination(els.pagBottom, totalPages);
  }

  function renderCard(p) {
    const specs = [
      p.wax_type && p.wax_type !== "Unknown" ? `${p.wax_type} Wax` : null,
      p.weight_g ? `${p.weight_g}g` : null,
      p.burn_time_h ? `${p.burn_time_h}h burn` : null,
      p.fragrance ? p.fragrance : null,
    ]
      .filter(Boolean)
      .slice(0, 3)
      .join(" • ");

    const media = p.image_url
      ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
         <div class="card-fallback" style="display:none;"><img src="assets/logo.jpg" alt="JUST breathe" /><span>${esc(p.category)}</span></div>`
      : `<div class="card-fallback"><img src="assets/logo.jpg" alt="JUST breathe" /><span>${esc(p.category)}</span></div>`;

    const waxBadge = p.wax_type && p.wax_type !== "Unknown" ? `${p.wax_type} Wax` : p.candle_type;
    const moqLabel = p.min_moq != null ? `MOQ: ${p.min_moq} ${p.moq_unit || ""}` : "Custom MOQ";

    return `
      <article class="product-card" data-pid="${esc(p.id)}">
        <div class="card-media">
          ${media}
          <span class="card-id">${esc(p.id)}</span>
        </div>
        <div class="card-body">
          <div class="card-tags">
            <span class="tag">${esc(p.category)}</span>
            ${waxBadge && waxBadge !== "Other" ? `<span class="tag tag-amber">${esc(waxBadge)}</span>` : ""}
          </div>
          <h3 class="card-title">${esc(p.name)}</h3>
          <div class="card-specs">${esc(specs || p.candle_type || "Artisanal Candle")}</div>
          <div class="card-footer">
            <span class="price-text">${formatINR(p.min_inr)}</span>
            <span class="moq-text">${esc(moqLabel)}</span>
          </div>
        </div>
      </article>
    `;
  }

  function renderPagination(container, totalPages) {
    if (totalPages <= 1) {
      container.innerHTML = "";
      return;
    }
    const buttons = [];
    buttons.push(`<button class="page-btn" data-page="${currentPage - 1}" ${currentPage === 1 ? "disabled" : ""}>Prev</button>`);

    const windowSize = 2;
    const pages = new Set([1, totalPages]);
    for (let i = Math.max(1, currentPage - windowSize); i <= Math.min(totalPages, currentPage + windowSize); i++) {
      pages.add(i);
    }
    const sorted = Array.from(pages).sort((a, b) => a - b);
    let prev = 0;
    for (const pg of sorted) {
      if (prev && pg - prev > 1) buttons.push(`<span style="padding:6px 4px;">…</span>`);
      buttons.push(`<button class="page-btn ${pg === currentPage ? "active" : ""}" data-page="${pg}">${pg}</button>`);
      prev = pg;
    }
    buttons.push(`<button class="page-btn" data-page="${currentPage + 1}" ${currentPage === totalPages ? "disabled" : ""}>Next</button>`);
    container.innerHTML = buttons.join("");
  }

  function openModal(pid) {
    const p = allProducts.find((item) => item.id === pid);
    if (!p) return;

    const imgHtml = p.image_url
      ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" class="modal-img" referrerpolicy="no-referrer" onerror="this.src='assets/logo.jpg';" />`
      : `<img src="assets/logo.jpg" alt="JUST breathe" class="modal-img" />`;

    const desc = buildDescription(p);
    const shareUrl = `${window.location.origin}/?product=${encodeURIComponent(p.id)}`;
    const waText = encodeURIComponent(`Hi JUST breathe, I'm interested in ${p.id} (${p.name}). Please share wholesale pricing & customisation details.`);

    els.modalBody.innerHTML = `
      <div class="modal-top">
        ${imgHtml}
        <div>
          <span class="eyebrow">${esc(p.id)} &bull; ${esc(p.category)}</span>
          <h2 id="modal-title" style="font-size:1.85rem;margin-bottom:10px;">${esc(p.name)}</h2>
          <div class="spec-grid">
            <div class="spec-item"><span>Wax Type:</span> <strong>${esc(p.wax_type || "Unknown")}</strong></div>
            <div class="spec-item"><span>Candle Type:</span> <strong>${esc(p.candle_type || "Other")}</strong></div>
            <div class="spec-item"><span>Fragrance:</span> <strong>${esc(p.fragrance || "Customisable")}</strong></div>
            <div class="spec-item"><span>Weight:</span> <strong>${p.weight_g ? p.weight_g + " g" : "Custom"}</strong></div>
            <div class="spec-item"><span>Burn Time:</span> <strong>${p.burn_time_h ? p.burn_time_h + " hrs" : "—"}</strong></div>
            <div class="spec-item"><span>Pack Size:</span> <strong>${p.pack_size || "1 pc / Custom"}</strong></div>
            <div class="spec-item"><span>Indicative Price:</span> <strong>${formatINR(p.min_inr)} ${p.price_unit ? "(" + esc(p.price_unit) + ")" : ""}</strong></div>
            <div class="spec-item"><span>MOQ:</span> <strong>${p.min_moq != null ? p.min_moq + " " + esc(p.moq_unit || "") : "Flexible / Sample Ready"}</strong></div>
          </div>
          <p style="font-size:0.9rem;color:var(--muted);margin:10px 0 18px;">${esc(desc)}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            <button class="btn btn-primary" id="modal-enquire-btn" data-pid="${esc(p.id)}" data-pname="${esc(p.name)}">
              Request Quote
            </button>
            <a href="https://wa.me/918987757881?text=${waText}" target="_blank" rel="noopener" class="btn btn-outline">
              WhatsApp Studio
            </a>
            <button class="btn btn-ghost" id="modal-share-btn" data-url="${esc(shareUrl)}" data-title="${esc(p.name)}">
              Share Product
            </button>
          </div>
          <div id="share-toast" style="margin-top:10px;font-size:0.82rem;color:var(--forest);font-weight:600;" hidden></div>
        </div>
      </div>
      <div style="background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:16px;font-size:0.85rem;color:var(--muted);">
        <strong style="color:var(--forest);">Private Label &amp; Custom Manufacturing:</strong> Available with custom fragrance blends, branded labels, bespoke gift boxes, and worldwide export. Contact <strong>+91 8987757881</strong> or <strong>candles@trivastu.com</strong>.
      </div>
    `;
    els.modal.hidden = false;
  }

  function closeModal() {
    els.modal.hidden = true;
  }

  // Event listeners
  els.search.addEventListener("input", applyFilters);
  els.cat.addEventListener("change", applyFilters);
  els.wax.addEventListener("change", applyFilters);
  els.sort.addEventListener("change", applyFilters);
  els.hasImage.addEventListener("change", applyFilters);

  els.reset.addEventListener("click", () => {
    els.search.value = "";
    els.cat.value = "";
    els.wax.value = "";
    els.sort.value = "default";
    els.hasImage.checked = true;
    applyFilters();
  });

  document.querySelectorAll("[data-filter-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      els.cat.value = btn.getAttribute("data-filter-cat") || "";
      applyFilters();
      document.getElementById("catalogue").scrollIntoView({ behavior: "smooth" });
    });
  });

  [els.pagTop, els.pagBottom].forEach((pag) => {
    pag.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-page]");
      if (!btn || btn.disabled) return;
      currentPage = Number(btn.getAttribute("data-page"));
      render();
      document.getElementById("catalogue").scrollIntoView({ behavior: "smooth" });
    });
  });

  els.grid.addEventListener("click", (e) => {
    const card = e.target.closest(".product-card[data-pid]");
    if (card) openModal(card.getAttribute("data-pid"));
  });

  els.modalBody.addEventListener("click", async (e) => {
    const enqBtn = e.target.closest("#modal-enquire-btn");
    if (enqBtn) {
      const pid = enqBtn.getAttribute("data-pid");
      const pname = enqBtn.getAttribute("data-pname");
      document.getElementById("eq-product").value = `${pid} — ${pname}`;
      closeModal();
      document.getElementById("enquiry").scrollIntoView({ behavior: "smooth" });
      return;
    }

    const shareBtn = e.target.closest("#modal-share-btn");
    if (shareBtn) {
      const url = shareBtn.getAttribute("data-url");
      const title = shareBtn.getAttribute("data-title");
      const toast = document.getElementById("share-toast");
      if (navigator.share) {
        try {
          await navigator.share({ title: `${title} | JUST breathe`, url });
          return;
        } catch (_) {}
      }
      try {
        await navigator.clipboard.writeText(url);
        toast.textContent = `Share link copied: ${url}`;
        toast.hidden = false;
      } catch (_) {
        toast.textContent = `Share URL: ${url}`;
        toast.hidden = false;
      }
    }
  });

  els.modalClose.addEventListener("click", closeModal);
  els.modalBackdrop.addEventListener("click", closeModal);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !els.modal.hidden) closeModal();
  });

  els.enquiryForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = els.enquiryForm.querySelector('button[type="submit"]');
    const name = document.getElementById("eq-name").value.trim();
    const contact = document.getElementById("eq-contact").value.trim();
    const prod = document.getElementById("eq-product").value.trim() || "Candle Catalogue";
    const qty = document.getElementById("eq-qty").value.trim() || "TBD";
    const notes = document.getElementById("eq-notes").value.trim();
    const msg = encodeURIComponent(
      `New Candle Enquiry from ${name} (${contact})\nProduct: ${prod}\nQuantity: ${qty}\nNotes: ${notes}`
    );

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Sending...";
    }

    try {
      const resp = await fetch("https://formsubmit.co/ajax/candles@trivastu.com", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          name,
          contact,
          product: prod,
          quantity: qty,
          notes: notes || "—",
          _subject: `New JUST breathe Enquiry: ${prod}`,
          _template: "table",
        }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      els.enquiryStatus.hidden = false;
      els.enquiryStatus.innerHTML = `Thank you, ${esc(name)}! Your enquiry has been sent to <strong>candles@trivastu.com</strong>. Need faster help? <a href="https://wa.me/918987757881?text=${msg}" target="_blank" rel="noopener" style="color:#065f46;text-decoration:underline;">Chat on WhatsApp (+91 8987757881)</a>.`;
      els.enquiryForm.reset();
    } catch (_) {
      els.enquiryStatus.hidden = false;
      els.enquiryStatus.innerHTML = `Could not auto-send right now. Please <a href="https://wa.me/918987757881?text=${msg}" target="_blank" rel="noopener" style="color:#065f46;text-decoration:underline;">send via WhatsApp (+91 8987757881)</a> or <a href="mailto:candles@trivastu.com?subject=Quote%20Request&body=${msg}" style="color:#065f46;text-decoration:underline;">email candles@trivastu.com</a>.`;
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Send Enquiry via WhatsApp / Email";
      }
    }
  });

  // View-only Lookbook Canvas Viewer (blocks save/print/right-click inside viewer)
  const lb = {
    modal: document.getElementById("lookbook-modal"),
    backdrop: document.getElementById("lookbook-backdrop"),
    close: document.getElementById("lookbook-close"),
    prev: document.getElementById("lb-prev"),
    next: document.getElementById("lb-next"),
    indicator: document.getElementById("lb-page-indicator"),
    canvas: document.getElementById("lookbook-canvas"),
    stage: document.getElementById("lookbook-stage"),
    pages: [],
    idx: 0,
  };

  async function openLookbook() {
    lb.modal.hidden = false;
    if (!lb.pages.length) {
      try {
        const res = await fetch("data/portfolio_pages.json");
        const data = await res.json();
        lb.pages = data.pages || [];
      } catch (e) {
        console.error(e);
      }
    }
    renderLookbookPage();
  }

  function renderLookbookPage() {
    if (!lb.pages.length) return;
    lb.indicator.textContent = `Page ${lb.idx + 1} / ${lb.pages.length}`;
    lb.prev.disabled = lb.idx === 0;
    lb.next.disabled = lb.idx >= lb.pages.length - 1;

    const img = new Image();
    img.onload = () => {
      lb.canvas.width = img.naturalWidth;
      lb.canvas.height = img.naturalHeight;
      const ctx = lb.canvas.getContext("2d");
      ctx.clearRect(0, 0, lb.canvas.width, lb.canvas.height);
      ctx.drawImage(img, 0, 0);
      lb.stage.scrollTop = 0;
    };
    img.src = lb.pages[lb.idx];
  }

  function closeLookbook() {
    lb.modal.hidden = true;
  }

  document.getElementById("open-lookbook-nav")?.addEventListener("click", openLookbook);
  document.getElementById("open-lookbook-hero")?.addEventListener("click", openLookbook);
  lb.close?.addEventListener("click", closeLookbook);
  lb.backdrop?.addEventListener("click", closeLookbook);
  lb.prev?.addEventListener("click", () => {
    if (lb.idx > 0) {
      lb.idx--;
      renderLookbookPage();
    }
  });
  lb.next?.addEventListener("click", () => {
    if (lb.idx < lb.pages.length - 1) {
      lb.idx++;
      renderLookbookPage();
    }
  });

  lb.modal?.addEventListener("contextmenu", (e) => e.preventDefault());
  lb.modal?.addEventListener("dragstart", (e) => e.preventDefault());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lb.modal && !lb.modal.hidden) closeLookbook();
    if ((e.ctrlKey || e.metaKey) && ["s", "p", "u"].includes(e.key.toLowerCase())) {
      e.preventDefault();
    }
  });

  init();
})();
