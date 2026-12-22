(() => {
  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearch");
  const resetFiltersBtn = document.getElementById("resetFilters");
  const searchStatus = document.getElementById("searchStatus");
  const emptyState = document.getElementById("emptyState");
  const featuredBlocks = Array.from(document.querySelectorAll("[data-featured-block]"));
  const cards = Array.from(document.querySelectorAll("#linksContainer .link-card"));
  const groups = Array.from(document.querySelectorAll(".topic-group"));

  const normalizeText = (text) =>
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();

  // Define atraso escalonado para a animação inicial dos cards
  cards.forEach((card, index) => {
    card.style.setProperty("--stagger", String(index));
  });

  const setGroupOpen = (group, isOpen) => {
    group.classList.toggle("is-open", isOpen);
    const toggle = group.querySelector(".group-toggle");
    if (toggle) {
      toggle.setAttribute("aria-expanded", String(isOpen));
    }
  };

  groups.forEach((group) => {
    const toggle = group.querySelector(".group-toggle");
    if (toggle) {
      toggle.addEventListener("click", () => {
        const nextState = !group.classList.contains("is-open");
        setGroupOpen(group, nextState);
      });
    }
  });

  const applyFilters = (animate = false) => {
    const query = normalizeText(searchInput.value);
    const isFiltering = query.length > 0;
    clearSearchBtn.hidden = query.length === 0;

    let visibleCount = 0;

    cards.forEach((card) => {
      const searchable = normalizeText(
        `${card.textContent} ${card.dataset.keywords || ""}`
      );

      const isVisible = query.length === 0 || searchable.includes(query);

      card.classList.toggle("is-hidden", !isVisible);
      card.classList.remove("is-filtering");
      if (isVisible) {
        visibleCount += 1;
        if (animate) {
          void card.offsetWidth;
          card.classList.add("is-filtering");
        }
      }
    });

    groups.forEach((group) => {
      const visibleInGroup = group.querySelectorAll(".link-card:not(.is-hidden)").length;
      const hasVisibleCards = visibleInGroup > 0;
      group.classList.toggle("is-hidden", !hasVisibleCards);

      const countBadge = group.querySelector(".group-count");
      if (countBadge) {
        countBadge.textContent = String(visibleInGroup);
      }

      // Expande automaticamente ao pesquisar/filtrar; recolhe ao limpar
      setGroupOpen(group, isFiltering && hasVisibleCards);
    });

    emptyState.hidden = visibleCount > 0;
    featuredBlocks.forEach((el) => {
      el.hidden = isFiltering;
    });

    if (isFiltering) {
      searchStatus.textContent =
        visibleCount === 1
          ? "1 resultado"
          : `${visibleCount} resultados`;
    } else {
      searchStatus.textContent = "";
    }
  };

  const resetAll = () => {
    searchInput.value = "";
    applyFilters(true);
    searchInput.focus();
  };

  searchInput.addEventListener("input", () => applyFilters(false));

  clearSearchBtn.addEventListener("click", () => {
    searchInput.value = "";
    applyFilters(true);
    searchInput.focus();
  });

  resetFiltersBtn.addEventListener("click", resetAll);

  // Atalho "/" para focar rapidamente na busca
  document.addEventListener("keydown", (event) => {
    const activeInput = phonesPanel && !phonesPanel.hidden ? phonesSearchInput : searchInput;
    if (event.key === "/" && document.activeElement !== activeInput) {
      event.preventDefault();
      activeInput.focus();
    }
  });

  // Área separada de Telefones Úteis conectada ao site oficial
  const PHONES_SOURCE_URL = "https://www.tremembe.sp.gov.br/telefones";
  const PHONES_CACHE_KEY = "tremembe_phones_cache_v1";

  const searchSection = document.querySelector(".search-section");
  const linksContainer = document.getElementById("linksContainer");
  const phonesPanel = document.getElementById("phonesPanel");
  const openPhonesTriggers = Array.from(document.querySelectorAll("[data-open-phones]"));
  const closePhonesBtn = document.getElementById("closePhonesBtn");
  const phonesSyncStatus = document.getElementById("phonesSyncStatus");
  const phonesPabxLink = document.getElementById("phonesPabxLink");
  const phonesSearchInput = document.getElementById("phonesSearchInput");
  const phonesList = document.getElementById("phonesList");
  const phonesFallbackBox = document.getElementById("phonesFallbackBox");
  const phonesFallbackMsg = document.getElementById("phonesFallbackMsg");

  let phonesData = null;

  const parsePhonesHtml = (htmlText) => {
    const doc = new DOMParser().parseFromString(htmlText, "text/html");
    const pabxEl = doc.querySelector(".page-description");
    const pabxMatch = pabxEl ? pabxEl.textContent.match(/\(\d{2}\)\s*\d{4,5}-\d{4}/) : null;
    const pabx = pabxMatch ? pabxMatch[0] : "(12) 3607-1000";

    const rows = Array.from(doc.querySelectorAll("#tablepress-3 tr"));
    const sections = [];
    let currentSection = null;

    rows.forEach((row) => {
      const cells = Array.from(row.querySelectorAll("th, td")).map((cell) =>
        cell.textContent.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim()
      );
      if (cells.length < 2) return;

      const col0 = cells[0] || "";
      const col1 = cells[1] || "";
      const col2 = cells[2] || "";
      const col3 = cells[3] || "";

      if (!col0 && !col1 && !col2 && !col3) return;
      if (/^LISTA DE RAMAIS/i.test(col0)) return;

      if (/LINHA DIRETA/i.test(col1) || /RAMAL/i.test(col2)) {
        currentSection = { title: col0 || "Geral", items: [] };
        sections.push(currentSection);
        return;
      }

      if (!currentSection) {
        currentSection = { title: "Geral", items: [] };
        sections.push(currentSection);
      }

      if (col0 || col1 || col2) {
        currentSection.items.push({
          sector: col0,
          phone: col1,
          ramal: col2,
          contact: col3
        });
      }
    });

    const filteredSections = sections.filter((sec) => sec.items.length > 0);
    if (filteredSections.length === 0) {
      throw new Error("Tabela de telefones não encontrada");
    }

    return { pabx, sections: filteredSections, updatedAt: Date.now() };
  };

  const fetchPhonesFromOfficialSite = async () => {
    const encoded = encodeURIComponent(PHONES_SOURCE_URL);
    const endpoints = [
      { url: PHONES_SOURCE_URL, type: "text" },
      { url: `https://api.allorigins.win/get?url=${encoded}`, type: "allorigins" },
      { url: `https://api.allorigins.win/raw?url=${encoded}`, type: "text" },
      { url: `https://corsproxy.io/?${encoded}`, type: "text" },
      { url: `https://api.codetabs.com/v1/proxy?quest=${encoded}`, type: "text" }
    ];

    for (const ep of endpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        const res = await fetch(ep.url, { signal: controller.signal, cache: "no-store" });
        clearTimeout(timer);
        if (!res.ok) continue;

        let html = "";
        if (ep.type === "allorigins") {
          const data = await res.json();
          html = data && data.contents ? data.contents : "";
        } else {
          html = await res.text();
        }

        if (html.includes("tablepress-3")) {
          return parsePhonesHtml(html);
        }
      } catch (_) {
        // Tenta próximo endpoint
      }
    }
    throw new Error("Sem resposta dos servidores");
  };

      const buildTelHref = (rawNumber) => {
        const digits = rawNumber.replace(/\D/g, "");
        if (digits.length === 8 || digits.length === 9) {
          return `tel:+5512${digits}`;
        }
        if (digits.length >= 10) {
          return `tel:+55${digits}`;
        }
        return "";
      };

      const renderPhones = () => {
        if (!phonesData) return;

        const cleanPabxDigits = phonesData.pabx.replace(/\D/g, "");
        phonesPabxLink.textContent = `PABX ${phonesData.pabx}`;
        if (cleanPabxDigits) {
          phonesPabxLink.href = `tel:+55${cleanPabxDigits}`;
        }

        const ESSENTIAL_RULES = [
          { label: "Ouvidoria", match: (sec, it) => normalizeText(it.sector).includes("ouvidoria") },
          { label: "Recepção do Gabinete", match: (sec, it) => normalizeText(it.sector).includes("recepcao do gabinete") },
          { label: "Protocolo", match: (sec, it) => normalizeText(it.sector) === "protocolo" },
          { label: "Secretaria de Saúde", match: (sec, it) => normalizeText(sec.title).includes("saude") && normalizeText(it.sector).includes("secretaria de saude") },
          { label: "Secretaria de Educação", match: (sec, it) => normalizeText(sec.title).includes("educacao") && normalizeText(it.sector).includes("secretaria de educacao") },
          { label: "Ação Social (Recepção)", match: (sec, it) => normalizeText(sec.title).includes("acao social") && normalizeText(it.sector).includes("recepcao") },
          { label: "Tributação e IPTU", match: (sec, it) => normalizeText(sec.title).includes("fazendarios") && normalizeText(it.sector).includes("tributacao") },
          { label: "Obras e Serviços Urbanos", match: (sec, it) => normalizeText(sec.title).includes("obras") && normalizeText(it.sector).includes("secretario de obras") },
          { label: "SEBRAE AQUI / Banco do Povo", match: (sec, it) => normalizeText(it.sector).includes("sebrae") }
        ];

        const cleanStr = (val) => (val || "").replace(/\u00a0/g, " ").trim();

        const query = normalizeText(phonesSearchInput.value);
        phonesList.innerHTML = "";
        let totalRendered = 0;

        let sectionsToRender = [];

        if (!query) {
          const essentialItems = [];
          ESSENTIAL_RULES.forEach((rule) => {
            for (const sec of phonesData.sections) {
              const found = sec.items.find((it) => cleanStr(it.phone) && rule.match(sec, it));
              if (found) {
                essentialItems.push({
                  sector: rule.label,
                  phone: cleanStr(found.phone),
                  ramal: cleanStr(found.ramal),
                  contact: ""
                });
                break;
              }
            }
          });
          if (essentialItems.length > 0) {
            sectionsToRender = [{ title: "Telefones Essenciais", items: essentialItems }];
          }
        } else {
          sectionsToRender = phonesData.sections
            .map((section) => ({
              title: section.title,
              items: section.items.filter((item) => {
                const s = cleanStr(item.sector);
                const p = cleanStr(item.phone);
                const r = cleanStr(item.ramal);
                const c = cleanStr(item.contact);
                if (!s && !p && !r) return false;
                const haystack = normalizeText(`${section.title} ${s} ${p} ${r} ${c}`);
                return haystack.includes(query);
              })
            }))
            .filter((section) => section.items.length > 0);
        }

        sectionsToRender.forEach((section) => {
          const secEl = document.createElement("div");
          secEl.className = "phones-section";

          const titleEl = document.createElement("h3");
          titleEl.className = "phones-section-title";
          titleEl.textContent = section.title;
          secEl.appendChild(titleEl);

          const itemsEl = document.createElement("div");
          itemsEl.className = "phones-items";

          section.items.forEach((item) => {
            totalRendered += 1;
            const rowEl = document.createElement("div");
            rowEl.className = "phone-item";

            const infoEl = document.createElement("div");
            infoEl.className = "phone-info";

            const sectorEl = document.createElement("span");
            sectorEl.className = "phone-sector";
            sectorEl.textContent = cleanStr(item.sector) || section.title;
            infoEl.appendChild(sectorEl);

            const metaParts = [];
            const ramalClean = cleanStr(item.ramal);
            const contactClean = cleanStr(item.contact);
            if (ramalClean) metaParts.push(`Ramal: ${ramalClean}`);
            if (contactClean) metaParts.push(contactClean);
            if (metaParts.length > 0) {
              const metaEl = document.createElement("span");
              metaEl.className = "phone-meta";
              metaEl.textContent = metaParts.join(" • ");
              infoEl.appendChild(metaEl);
            }

            rowEl.appendChild(infoEl);

            const numbers = cleanStr(item.phone)
              .split(/[|/]/)
              .map((n) => n.trim())
              .filter(Boolean);

            if (numbers.length > 0) {
              const callsEl = document.createElement("div");
              callsEl.className = "phone-call-group";
              numbers.forEach((num) => {
                const href = buildTelHref(num);
                const btn = document.createElement(href ? "a" : "span");
                btn.className = "phone-call-btn";
                btn.textContent = num;
                if (href) btn.href = href;
                callsEl.appendChild(btn);
              });
              rowEl.appendChild(callsEl);
            }

            itemsEl.appendChild(rowEl);
          });

          secEl.appendChild(itemsEl);
          phonesList.appendChild(secEl);
        });

        if (!query && totalRendered > 0) {
          const hintEl = document.createElement("p");
          hintEl.className = "phones-hint";
          hintEl.textContent = "Digite na busca acima para encontrar outros setores, secretarias ou ramais.";
          phonesList.appendChild(hintEl);
        }

        phonesFallbackBox.hidden = totalRendered > 0;
        if (totalRendered === 0) {
          phonesFallbackMsg.textContent = "Nenhum setor ou telefone encontrado para essa busca.";
        }
      };

      let isSyncingPhones = false;

      const formatDateBR = (timestamp) => {
        const d = new Date(timestamp || Date.now());
        return d.toLocaleDateString("pt-BR");
      };

      const updatePhonesStatusText = () => {
        if (phonesData) {
          phonesSyncStatus.textContent = `Lista oficial atualizada (${formatDateBR(phonesData.updatedAt)})`;
        } else {
          phonesSyncStatus.textContent = "";
        }
      };

      const syncPhones = async () => {
        if (isSyncingPhones) return;
        isSyncingPhones = true;

        try {
          const cachedRaw = localStorage.getItem(PHONES_CACHE_KEY);
          if (cachedRaw && !phonesData) {
            phonesData = JSON.parse(cachedRaw);
            renderPhones();
          }
        } catch (_) {
          // Ignora cache inválido
        }

        if (!phonesData && window.TREMEMBE_PHONES_FALLBACK) {
          phonesData = window.TREMEMBE_PHONES_FALLBACK;
          renderPhones();
        }

        if (phonesData) {
          phonesFallbackBox.hidden = true;
        }
        updatePhonesStatusText();

        try {
          const freshData = await fetchPhonesFromOfficialSite();
          phonesData = freshData;
          localStorage.setItem(PHONES_CACHE_KEY, JSON.stringify(freshData));
          phonesFallbackBox.hidden = true;
          updatePhonesStatusText();
          renderPhones();
        } catch (_) {
          if (phonesData) {
            phonesFallbackBox.hidden = true;
            updatePhonesStatusText();
          } else {
            phonesSyncStatus.textContent = "";
            phonesFallbackMsg.textContent = "Não foi possível carregar os ramais agora.";
            phonesFallbackBox.hidden = false;
          }
        } finally {
          isSyncingPhones = false;
        }
      };

      const turismoPanel = document.getElementById("turismoPanel");
      const openTurismoTriggers = Array.from(document.querySelectorAll("[data-open-turismo]"));
      const closeTurismoBtn = document.getElementById("closeTurismoBtn");

      const showMainView = () => {
        phonesPanel.hidden = true;
        turismoPanel.hidden = true;
        searchSection.hidden = false;
        linksContainer.hidden = false;
        applyFilters(false);
      };

      const openPhonesPanel = () => {
        searchSection.hidden = true;
        featuredBlocks.forEach((el) => { el.hidden = true; });
        linksContainer.hidden = true;
        emptyState.hidden = true;
        turismoPanel.hidden = true;
        phonesPanel.hidden = false;
        window.scrollTo({ top: 0, behavior: "smooth" });
        if (phonesData) renderPhones();
        syncPhones();
      };

      const openTurismoPanel = () => {
        searchSection.hidden = true;
        featuredBlocks.forEach((el) => { el.hidden = true; });
        linksContainer.hidden = true;
        emptyState.hidden = true;
        phonesPanel.hidden = true;
        turismoPanel.hidden = false;
        window.scrollTo({ top: 0, behavior: "smooth" });
      };

      openPhonesTriggers.forEach((btn) => btn.addEventListener("click", openPhonesPanel));
      closePhonesBtn.addEventListener("click", showMainView);
      openTurismoTriggers.forEach((btn) => btn.addEventListener("click", openTurismoPanel));
      closeTurismoBtn.addEventListener("click", showMainView);
      phonesSearchInput.addEventListener("input", renderPhones);

      // Atualiza automaticamente os telefones ao entrar na página
      syncPhones();
    }) ();
