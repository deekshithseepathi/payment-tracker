(() => {
  const STORAGE_KEY = 'paytrack_backup_v1';
  const PENDING_KEY = 'paytrack_unsaved';
  let savingBlocked = false;

  const state = {
    currency: '₹',
    people: [],
    borrowed: [],
    loans: [],
    expenses: [],
    expandedPeople: new Set(),
    expandedBorrowed: new Set(),
    expandedLoans: new Set(),
    spendingFilterDate: todayISO(),
    spendingFilterCategory: ''
  };

  const els = {
    netPositionPill: document.getElementById('netPositionPill'),
    saveStatus: document.getElementById('saveStatus'),
    currencySelect: document.getElementById('currencySelect'),
    exportBtn: document.getElementById('exportBtn'),
    importInput: document.getElementById('importInput'),

    totalReceivable: document.getElementById('totalReceivable'),
    summaryPeopleMeta: document.getElementById('summaryPeopleMeta'),
    totalBorrowed: document.getElementById('totalBorrowed'),
    summaryBorrowedMeta: document.getElementById('summaryBorrowedMeta'),
    totalPayable: document.getElementById('totalPayable'),
    summaryLoansMeta: document.getElementById('summaryLoansMeta'),
    totalSpentToday: document.getElementById('totalSpentToday'),
    summarySpentMeta: document.getElementById('summarySpentMeta'),

    addPersonBtn: document.getElementById('addPersonBtn'),
    peopleSearch: document.getElementById('peopleSearch'),
    hideSettledPeople: document.getElementById('hideSettledPeople'),
    peopleGivenTotal: document.getElementById('peopleGivenTotal'),
    peoplePaidTotal: document.getElementById('peoplePaidTotal'),
    peopleRemainingTotal: document.getElementById('peopleRemainingTotal'),
    peopleList: document.getElementById('peopleList'),

    addBorrowedBtn: document.getElementById('addBorrowedBtn'),
    borrowedSearch: document.getElementById('borrowedSearch'),
    hideSettledBorrowed: document.getElementById('hideSettledBorrowed'),
    borrowedTakenTotal: document.getElementById('borrowedTakenTotal'),
    borrowedPaidTotal: document.getElementById('borrowedPaidTotal'),
    borrowedRemainingTotal: document.getElementById('borrowedRemainingTotal'),
    borrowedList: document.getElementById('borrowedList'),

    addLoanBtn: document.getElementById('addLoanBtn'),
    loansSearch: document.getElementById('loansSearch'),
    hideSettledLoans: document.getElementById('hideSettledLoans'),
    loansDueTotal: document.getElementById('loansDueTotal'),
    loansPaidTotal: document.getElementById('loansPaidTotal'),
    loansRemainingTotal: document.getElementById('loansRemainingTotal'),
    loansList: document.getElementById('loansList'),

    spendingDateFilter: document.getElementById('spendingDateFilter'),
    showAllDatesBtn: document.getElementById('showAllDatesBtn'),
    spendingCategoryFilter: document.getElementById('spendingCategoryFilter'),
    spendingTopCategory: document.getElementById('spendingTopCategory'),
    spendingSelectedLabel: document.getElementById('spendingSelectedLabel'),
    spendingSelectedTotal: document.getElementById('spendingSelectedTotal'),
    spendingMonthTotal: document.getElementById('spendingMonthTotal'),
    spendingAllTotal: document.getElementById('spendingAllTotal'),
    quickSpendForm: document.getElementById('quickSpendForm'),
    spendAmount: document.getElementById('spendAmount'),
    spendCategory: document.getElementById('spendCategory'),
    spendDate: document.getElementById('spendDate'),
    spendNote: document.getElementById('spendNote'),
    spendingList: document.getElementById('spendingList'),

    modalBackdrop: document.getElementById('modalBackdrop'),
    modalTitle: document.getElementById('modalTitle'),
    modalForm: document.getElementById('modalForm'),
    modalCloseBtn: document.getElementById('modalCloseBtn'),
    toast: document.getElementById('toast')
  };

  function uid() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function formatMoney(amount) {
    const val = round2(amount);
    const sign = val < 0 ? '-' : '';
    const absVal = Math.abs(val);
    const formatted = Number.isInteger(absVal)
      ? absVal.toLocaleString('en-IN')
      : absVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${sign}${state.currency}${formatted}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 2200);
  }

  function calcTotals(transactions, plusType, minusType) {
    let plus = 0;
    let minus = 0;
    for (const tx of transactions || []) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === plusType) plus += amt;
      else if (tx.type === minusType) minus += amt;
    }
    plus = round2(plus);
    minus = round2(minus);
    return { plus, minus, remaining: round2(plus - minus) };
  }

  function readLocal() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch {
      return null;
    }
  }

  function ledgerText(d) {
    return JSON.stringify([d.currency, d.people, d.borrowed, d.loans, d.expenses]);
  }

  async function loadData() {
    const local = readLocal();
    try {
      const res = await fetch('/api/data');
      if (res.status === 500) {
        savingBlocked = true;
        els.saveStatus.textContent = 'Not saving';
        alert('Your data file is damaged, so nothing will be saved. A copy was kept as data.json.damaged.');
        return;
      }
      if (!res.ok) throw new Error('API unavailable');
      const data = await res.json();
      const unsaved = localStorage.getItem(PENDING_KEY) && local && ledgerText(local) !== ledgerText(data);
      if (unsaved && confirm('This browser has changes that were not saved to the server.\n\nOK: keep this browser\'s copy.\nCancel: keep the server copy and discard those changes.')) {
        applyLoadedData(local);
        persist();
      } else {
        localStorage.removeItem(PENDING_KEY);
        applyLoadedData(data);
      }
    } catch {
      if (local) applyLoadedData(local);
    }
    render();
  }

  function applyLoadedData(data) {
    state.currency = ['₹', '$', '€', '£'].includes(data.currency) ? data.currency : '₹';
    state.people = Array.isArray(data.people) ? data.people : [];
    state.borrowed = Array.isArray(data.borrowed) ? data.borrowed : [];
    state.loans = Array.isArray(data.loans) ? data.loans : [];
    state.expenses = Array.isArray(data.expenses) ? data.expenses : [];
    els.currencySelect.value = state.currency;
  }

  let saveTimer = null;
  function persist() {
    if (savingBlocked) return;
    const payload = {
      currency: state.currency,
      people: state.people,
      borrowed: state.borrowed,
      loans: state.loans,
      expenses: state.expenses
    };
    const snapshot = JSON.stringify(payload);
    localStorage.setItem(STORAGE_KEY, snapshot);
    localStorage.setItem(PENDING_KEY, '1');
    els.saveStatus.textContent = 'Saving...';

    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        const res = await fetch('/api/data', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok && localStorage.getItem(STORAGE_KEY) === snapshot) {
          localStorage.removeItem(PENDING_KEY);
        }
        els.saveStatus.textContent = res.ok ? 'Saved' : 'Local only';
      } catch {
        els.saveStatus.textContent = 'Local only';
      }
    }, 150);
  }

  function render() {
    renderSummary();
    renderPersonLedger({
      items: state.people,
      plusType: 'given',
      minusType: 'received',
      plusLabel: 'Given',
      minusLabel: 'Paid Back',
      txPlusLabel: 'Gave',
      txMinusLabel: 'Received',
      btnPlusText: '+ Give More',
      btnMinusText: '+ Paid Back',
      btnClass: 'btn-people',
      fillClass: 'fill-people',
      prefix: 'person',
      emptyMsg: 'No people tracked yet. Click <strong>+ Add Person</strong> to record money you gave someone.',
      expandedSet: state.expandedPeople,
      searchEl: els.peopleSearch,
      hideEl: els.hideSettledPeople,
      plusTotalEl: els.peopleGivenTotal,
      minusTotalEl: els.peoplePaidTotal,
      remTotalEl: els.peopleRemainingTotal,
      listEl: els.peopleList
    });
    renderPersonLedger({
      items: state.borrowed,
      plusType: 'taken',
      minusType: 'repaid',
      plusLabel: 'Taken',
      minusLabel: 'Paid Back',
      txPlusLabel: 'Took',
      txMinusLabel: 'Paid Back',
      btnPlusText: '+ Borrowed More',
      btnMinusText: '+ Paid Back',
      btnClass: 'btn-borrowed',
      fillClass: 'fill-borrowed',
      prefix: 'borrowed',
      emptyMsg: 'No borrowed money tracked yet. Click <strong>+ Add Lender</strong> to record money you took from someone.',
      expandedSet: state.expandedBorrowed,
      searchEl: els.borrowedSearch,
      hideEl: els.hideSettledBorrowed,
      plusTotalEl: els.borrowedTakenTotal,
      minusTotalEl: els.borrowedPaidTotal,
      remTotalEl: els.borrowedRemainingTotal,
      listEl: els.borrowedList
    });
    renderLoans();
    renderSpending();
  }

  function renderSummary() {
    let peopleRem = 0;
    let activePeople = 0;
    for (const p of state.people) {
      const { remaining } = calcTotals(p.transactions, 'given', 'received');
      if (remaining > 0) {
        peopleRem += remaining;
        activePeople += 1;
      }
    }

    let borrowedRem = 0;
    let activeBorrowed = 0;
    for (const b of state.borrowed) {
      const { remaining } = calcTotals(b.transactions, 'taken', 'repaid');
      if (remaining > 0) {
        borrowedRem += remaining;
        activeBorrowed += 1;
      }
    }

    let loansRem = 0;
    let activeLoans = 0;
    for (const l of state.loans) {
      const { remaining } = calcTotals(l.transactions, 'due', 'paid');
      if (remaining > 0) {
        loansRem += remaining;
        activeLoans += 1;
      }
    }

    const today = todayISO();
    const todayExpenses = state.expenses.filter((e) => e.date === today);
    const todaySum = todayExpenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

    const net = round2(peopleRem - borrowedRem - loansRem);
    els.netPositionPill.className = `net-pill ${net >= 0 ? 'net-positive' : 'net-negative'}`;
    els.netPositionPill.innerHTML = `Net Position: <strong>${net > 0 ? '+' : ''}${formatMoney(net)}</strong>`;

    els.totalReceivable.textContent = formatMoney(peopleRem);
    els.summaryPeopleMeta.textContent = `${activePeople} ${activePeople === 1 ? 'person' : 'people'} with balance`;

    els.totalBorrowed.textContent = formatMoney(borrowedRem);
    els.summaryBorrowedMeta.textContent = `${activeBorrowed} active ${activeBorrowed === 1 ? 'lender' : 'lenders'}`;

    els.totalPayable.textContent = formatMoney(loansRem);
    els.summaryLoansMeta.textContent = `${activeLoans} active ${activeLoans === 1 ? 'app' : 'apps'}`;

    els.totalSpentToday.textContent = formatMoney(todaySum);
    els.summarySpentMeta.textContent = `${todayExpenses.length} ${todayExpenses.length === 1 ? 'transaction' : 'transactions'} today`;
  }

  function renderPersonLedger(cfg) {
    let totalPlus = 0;
    let totalMinus = 0;
    let totalRem = 0;

    for (const item of cfg.items) {
      const t = calcTotals(item.transactions, cfg.plusType, cfg.minusType);
      totalPlus += t.plus;
      totalMinus += t.minus;
      totalRem += Math.max(0, t.remaining);
    }

    cfg.plusTotalEl.textContent = formatMoney(totalPlus);
    cfg.minusTotalEl.textContent = formatMoney(totalMinus);
    cfg.remTotalEl.textContent = formatMoney(totalRem);

    const query = cfg.searchEl.value.trim().toLowerCase();
    const hideSettled = cfg.hideEl.checked;

    const filtered = cfg.items.filter((item) => {
      const matches = item.name.toLowerCase().includes(query) || (item.note || '').toLowerCase().includes(query);
      if (!matches) return false;
      if (hideSettled) {
        const { remaining } = calcTotals(item.transactions, cfg.plusType, cfg.minusType);
        return remaining > 0;
      }
      return true;
    });

    if (filtered.length === 0) {
      cfg.listEl.innerHTML = `<div class="empty-state">${cfg.emptyMsg}</div>`;
      return;
    }

    cfg.listEl.innerHTML = filtered.map((item) => {
      const t = calcTotals(item.transactions, cfg.plusType, cfg.minusType);
      const pct = t.plus > 0 ? Math.min(100, Math.round((t.minus / t.plus) * 100)) : 0;
      const isSettled = t.remaining <= 0;
      const isExpanded = cfg.expandedSet.has(item.id);

      return `
        <article class="item-card">
          <div class="item-top">
            <div>
              <h3 class="item-title">${escapeHtml(item.name)}</h3>
              ${item.note ? `<div class="item-sub">${escapeHtml(item.note)}</div>` : ''}
            </div>
            <span class="badge ${isSettled ? 'badge-settled' : ''}">${isSettled ? 'Settled' : `${pct}% paid`}</span>
          </div>

          <div class="amounts-row">
            <div><span>${cfg.plusLabel}</span><strong>${formatMoney(t.plus)}</strong></div>
            <div><span>${cfg.minusLabel}</span><strong>${formatMoney(t.minus)}</strong></div>
            <div><span>Remaining</span><strong>${formatMoney(t.remaining)}</strong></div>
          </div>

          <div class="progress-track">
            <div class="progress-fill ${cfg.fillClass}" style="width: ${pct}%"></div>
          </div>

          <div class="item-actions">
            <button class="btn btn-sm ${cfg.btnClass}" data-action="${cfg.prefix}-minus" data-id="${escapeHtml(item.id)}">${cfg.btnMinusText}</button>
            <button class="btn btn-sm btn-ghost" data-action="${cfg.prefix}-plus" data-id="${escapeHtml(item.id)}">${cfg.btnPlusText}</button>
            <button class="btn btn-sm btn-ghost" data-action="${cfg.prefix}-edit" data-id="${escapeHtml(item.id)}">Edit</button>
            <button class="btn btn-sm btn-ghost" data-action="${cfg.prefix}-history" data-id="${escapeHtml(item.id)}">
              ${isExpanded ? 'Hide History' : `History (${(item.transactions || []).length})`}
            </button>
            <button class="btn btn-sm btn-danger" data-action="${cfg.prefix}-delete" data-id="${escapeHtml(item.id)}">Delete</button>
          </div>

          ${isExpanded ? renderHistory(item.transactions, cfg.prefix, item.id, { plusLabel: cfg.txPlusLabel, minusLabel: cfg.txMinusLabel, plusType: cfg.plusType }) : ''}
        </article>
      `;
    }).join('');
  }

  function renderLoans() {
    let totalDue = 0;
    let totalPaid = 0;
    let totalRem = 0;

    for (const l of state.loans) {
      const t = calcTotals(l.transactions, 'due', 'paid');
      totalDue += t.plus;
      totalPaid += t.minus;
      totalRem += Math.max(0, t.remaining);
    }

    els.loansDueTotal.textContent = formatMoney(totalDue);
    els.loansPaidTotal.textContent = formatMoney(totalPaid);
    els.loansRemainingTotal.textContent = formatMoney(totalRem);

    const query = els.loansSearch.value.trim().toLowerCase();
    const hideSettled = els.hideSettledLoans.checked;

    const filtered = state.loans.filter((l) => {
      const matches = l.name.toLowerCase().includes(query) || (l.kind || '').toLowerCase().includes(query);
      if (!matches) return false;
      if (hideSettled) {
        const { remaining } = calcTotals(l.transactions, 'due', 'paid');
        return remaining > 0;
      }
      return true;
    });

    if (filtered.length === 0) {
      els.loansList.innerHTML = `<div class="empty-state">No loan or credit apps added. Click <strong>+ Add App</strong> to track what you need to pay.</div>`;
      return;
    }

    els.loansList.innerHTML = filtered.map((l) => {
      const t = calcTotals(l.transactions, 'due', 'paid');
      const pct = t.plus > 0 ? Math.min(100, Math.round((t.minus / t.plus) * 100)) : 0;
      const isPaidOff = t.remaining <= 0;
      const isExpanded = state.expandedLoans.has(l.id);
      const kindBadge = l.kind === 'credit'
        ? '<span class="badge badge-credit">Credit App</span>'
        : '<span class="badge badge-loan">Loan App</span>';

      return `
        <article class="item-card">
          <div class="item-top">
            <div>
              <h3 class="item-title">${escapeHtml(l.name)}</h3>
              <div class="item-sub">${l.dueDate ? `Due: ${escapeHtml(l.dueDate)}` : 'No due date set'}</div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              ${kindBadge}
              ${isPaidOff ? '<span class="badge badge-settled">Paid Off</span>' : ''}
            </div>
          </div>

          <div class="amounts-row">
            <div><span>Total Due</span><strong>${formatMoney(t.plus)}</strong></div>
            <div><span>Paid</span><strong>${formatMoney(t.minus)}</strong></div>
            <div><span>Remaining</span><strong>${formatMoney(t.remaining)}</strong></div>
          </div>

          <div class="progress-track">
            <div class="progress-fill fill-loans" style="width: ${pct}%"></div>
          </div>

          <div class="item-actions">
            <button class="btn btn-sm btn-loans" data-action="loan-pay" data-id="${escapeHtml(l.id)}">+ Pay</button>
            <button class="btn btn-sm btn-ghost" data-action="loan-add-due" data-id="${escapeHtml(l.id)}">+ Add Due</button>
            <button class="btn btn-sm btn-ghost" data-action="loan-edit" data-id="${escapeHtml(l.id)}">Edit</button>
            <button class="btn btn-sm btn-ghost" data-action="loan-history" data-id="${escapeHtml(l.id)}">
              ${isExpanded ? 'Hide History' : `History (${(l.transactions || []).length})`}
            </button>
            <button class="btn btn-sm btn-danger" data-action="loan-delete" data-id="${escapeHtml(l.id)}">Delete</button>
          </div>

          ${isExpanded ? renderHistory(l.transactions, 'loan', l.id, { plusLabel: 'Due Added', minusLabel: 'Paid', plusType: 'due' }) : ''}
        </article>
      `;
    }).join('');
  }

  function renderHistory(transactions, entityKind, entityId, labels) {
    const sorted = [...(transactions || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (sorted.length === 0) {
      return '<div class="history-box"><span class="item-sub">No transactions yet.</span></div>';
    }
    return `
      <div class="history-box">
        ${sorted.map((tx) => {
          const isPlus = tx.type === labels.plusType;
          return `
            <div class="history-row">
              <div>
                <span class="${isPlus ? 'tx-type-plus' : 'tx-type-pay'}">${isPlus ? labels.plusLabel : labels.minusLabel}</span>
                <span> · ${escapeHtml(tx.date || '')}</span>
                ${tx.note ? `<div class="item-sub">${escapeHtml(tx.note)}</div>` : ''}
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <strong>${formatMoney(tx.amount)}</strong>
                <button class="btn btn-sm btn-danger" data-action="${entityKind}-tx-delete" data-id="${escapeHtml(entityId)}" data-tx-id="${escapeHtml(tx.id)}" aria-label="Delete transaction">&times;</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderSpending() {
    const today = todayISO();
    const monthPrefix = today.slice(0, 7);

    const monthTotal = state.expenses
      .filter((e) => (e.date || '').startsWith(monthPrefix))
      .reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
    const allTotal = state.expenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

    const filterDate = state.spendingFilterDate;
    const filterCat = state.spendingFilterCategory;

    const visible = state.expenses
      .filter((e) => (!filterDate || e.date === filterDate) && (!filterCat || e.category === filterCat))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const selectedTotal = visible.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

    // Top category for visible items
    const catTotals = {};
    for (const e of visible) {
      catTotals[e.category] = (catTotals[e.category] || 0) + (Number(e.amount) || 0);
    }
    const topEntry = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];
    els.spendingTopCategory.textContent = topEntry
      ? `Top: ${topEntry[0]} (${formatMoney(topEntry[1])})`
      : 'Top: —';

    els.spendingSelectedLabel.textContent = !filterDate
      ? 'Filtered Total'
      : filterDate === today
        ? 'Spent Today'
        : `Spent (${filterDate})`;
    els.spendingSelectedTotal.textContent = formatMoney(selectedTotal);
    els.spendingMonthTotal.textContent = formatMoney(monthTotal);
    els.spendingAllTotal.textContent = formatMoney(allTotal);

    if (visible.length === 0) {
      els.spendingList.innerHTML = `<div class="empty-state">No spending recorded${filterDate ? ` for ${escapeHtml(filterDate)}` : ''}. Use the quick form above to log an expense.</div>`;
      return;
    }

    els.spendingList.innerHTML = visible.map((e) => `
      <div class="spend-row">
        <div class="spend-left">
          <div class="spend-title">${escapeHtml(e.note || e.category)}</div>
          <div class="spend-meta">${escapeHtml(e.category)} · ${escapeHtml(e.date)}</div>
        </div>
        <div class="spend-right">
          <span class="spend-amount">${formatMoney(e.amount)}</span>
          <button class="btn btn-sm btn-danger" data-action="expense-delete" data-id="${escapeHtml(e.id)}" aria-label="Delete expense">&times;</button>
        </div>
      </div>
    `).join('');
  }

  // Modal helpers
  let currentModalSubmit = null;

  function openModal(title, fieldsHtml, onSubmit) {
    els.modalTitle.textContent = title;
    els.modalForm.innerHTML = `
      ${fieldsHtml}
      <div class="modal-footer">
        <button type="button" class="btn btn-ghost" id="modalCancelBtn">Cancel</button>
        <button type="submit" class="btn btn-spending">Save</button>
      </div>
    `;
    currentModalSubmit = onSubmit;
    els.modalBackdrop.classList.remove('hidden');
    document.getElementById('modalCancelBtn').addEventListener('click', closeModal);
    const firstInput = els.modalForm.querySelector('input, select');
    if (firstInput) firstInput.focus();
  }

  function closeModal() {
    els.modalBackdrop.classList.add('hidden');
    els.modalForm.innerHTML = '';
    currentModalSubmit = null;
  }

  els.modalCloseBtn.addEventListener('click', closeModal);
  els.modalBackdrop.addEventListener('click', (e) => {
    if (e.target === els.modalBackdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.modalBackdrop.classList.contains('hidden')) {
      closeModal();
    }
  });
  els.modalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (currentModalSubmit) {
      const fd = new FormData(els.modalForm);
      currentModalSubmit(fd);
    }
    closeModal();
  });

  // Add Person (Given)
  els.addPersonBtn.addEventListener('click', () => {
    openModal(
      'Add Person (Money Given)',
      `
        <div class="field">
          <label>Person Name</label>
          <input name="name" type="text" required placeholder="e.g., Rahul, Amit" />
        </div>
        <div class="field">
          <label>Initial Amount Given (${escapeHtml(state.currency)})</label>
          <input name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" />
        </div>
        <div class="field">
          <label>Date</label>
          <input name="date" type="date" value="${todayISO()}" required />
        </div>
        <div class="field">
          <label>Note (optional)</label>
          <input name="note" type="text" placeholder="e.g., UPI transfer, cash" />
        </div>
      `,
      (fd) => {
        const name = fd.get('name').toString().trim();
        const amount = round2(fd.get('amount'));
        const date = fd.get('date').toString();
        const note = fd.get('note').toString().trim();
        if (!name || amount <= 0) return;

        state.people.unshift({
          id: uid(),
          name,
          note: '',
          transactions: [{ id: uid(), type: 'given', amount, date, note }]
        });
        persist();
        render();
        showToast(`Added ${name}`);
      }
    );
  });

  // Add Lender (Borrowed / Taken from Others)
  els.addBorrowedBtn.addEventListener('click', () => {
    openModal(
      'Add Lender (Money Taken)',
      `
        <div class="field">
          <label>Person Name</label>
          <input name="name" type="text" required placeholder="e.g., Suresh, Vikram" />
        </div>
        <div class="field">
          <label>Initial Amount Taken (${escapeHtml(state.currency)})</label>
          <input name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" />
        </div>
        <div class="field">
          <label>Date</label>
          <input name="date" type="date" value="${todayISO()}" required />
        </div>
        <div class="field">
          <label>Note (optional)</label>
          <input name="note" type="text" placeholder="e.g., Emergency cash, UPI" />
        </div>
      `,
      (fd) => {
        const name = fd.get('name').toString().trim();
        const amount = round2(fd.get('amount'));
        const date = fd.get('date').toString();
        const note = fd.get('note').toString().trim();
        if (!name || amount <= 0) return;

        state.borrowed.unshift({
          id: uid(),
          name,
          note: '',
          transactions: [{ id: uid(), type: 'taken', amount, date, note }]
        });
        persist();
        render();
        showToast(`Added lender ${name}`);
      }
    );
  });

  // Add Loan / Credit App
  els.addLoanBtn.addEventListener('click', () => {
    openModal(
      'Add Loan / Credit App',
      `
        <div class="field">
          <label>App / Card Name</label>
          <input name="name" type="text" required placeholder="e.g., Navi, KreditBee, Slice" />
        </div>
        <div class="field">
          <label>Type</label>
          <select name="kind">
            <option value="loan">Loan App</option>
            <option value="credit">Credit App / Card</option>
          </select>
        </div>
        <div class="field">
          <label>Amount to Pay (${escapeHtml(state.currency)})</label>
          <input name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" />
        </div>
        <div class="field">
          <label>Due Date (optional)</label>
          <input name="dueDate" type="date" />
        </div>
        <div class="field">
          <label>Note (optional)</label>
          <input name="note" type="text" placeholder="e.g., EMI #1 or monthly bill" />
        </div>
      `,
      (fd) => {
        const name = fd.get('name').toString().trim();
        const kind = fd.get('kind').toString();
        const amount = round2(fd.get('amount'));
        const dueDate = fd.get('dueDate').toString();
        const note = fd.get('note').toString().trim();
        if (!name || amount <= 0) return;

        state.loans.unshift({
          id: uid(),
          name,
          kind,
          dueDate,
          transactions: [{ id: uid(), type: 'due', amount, date: todayISO(), note }]
        });
        persist();
        render();
        showToast(`Added ${name}`);
      }
    );
  });

  // Shared handler for People Given & People Taken
  function handlePersonLedgerClick(e, { items, setItems, expandedSet, prefix, plusType, minusType, plusTitle, minusTitle }) {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const item = items.find((x) => x.id === id);
    if (!item) return;

    if (action === `${prefix}-minus` || action === `${prefix}-plus`) {
      const isMinus = action === `${prefix}-minus`;
      openModal(
        isMinus ? `${minusTitle} (${item.name})` : `${plusTitle} (${item.name})`,
        `
          <div class="field">
            <label>Amount (${escapeHtml(state.currency)})</label>
            <input name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" />
          </div>
          <div class="field">
            <label>Date</label>
            <input name="date" type="date" value="${todayISO()}" required />
          </div>
          <div class="field">
            <label>Note (optional)</label>
            <input name="note" type="text" placeholder="e.g., GPay, Cash" />
          </div>
        `,
        (fd) => {
          const amount = round2(fd.get('amount'));
          if (amount <= 0) return;
          item.transactions = item.transactions || [];
          item.transactions.push({
            id: uid(),
            type: isMinus ? minusType : plusType,
            amount,
            date: fd.get('date').toString(),
            note: fd.get('note').toString().trim()
          });
          persist();
          render();
          showToast('Payment updated');
        }
      );
    } else if (action === `${prefix}-edit`) {
      openModal(
        `Edit ${item.name}`,
        `
          <div class="field">
            <label>Name</label>
            <input name="name" type="text" value="${escapeHtml(item.name)}" required />
          </div>
          <div class="field">
            <label>Note / Phone (optional)</label>
            <input name="note" type="text" value="${escapeHtml(item.note || '')}" />
          </div>
        `,
        (fd) => {
          const name = fd.get('name').toString().trim();
          if (!name) return;
          item.name = name;
          item.note = fd.get('note').toString().trim();
          persist();
          render();
          showToast('Details updated');
        }
      );
    } else if (action === `${prefix}-history`) {
      if (expandedSet.has(id)) expandedSet.delete(id);
      else expandedSet.add(id);
      render();
    } else if (action === `${prefix}-delete`) {
      if (!confirm(`Delete ${item.name} and all their history?`)) return;
      setItems(items.filter((x) => x.id !== id));
      persist();
      render();
      showToast(`Removed ${item.name}`);
    } else if (action === `${prefix}-tx-delete`) {
      if (!confirm('Delete this transaction?')) return;
      const txId = btn.dataset.txId;
      item.transactions = (item.transactions || []).filter((tx) => tx.id !== txId);
      persist();
      render();
      showToast('Transaction deleted');
    }
  }

  els.peopleList.addEventListener('click', (e) => {
    handlePersonLedgerClick(e, {
      items: state.people,
      setItems: (next) => { state.people = next; },
      expandedSet: state.expandedPeople,
      prefix: 'person',
      plusType: 'given',
      minusType: 'received',
      plusTitle: 'Give More',
      minusTitle: 'Paid You Back'
    });
  });

  els.borrowedList.addEventListener('click', (e) => {
    handlePersonLedgerClick(e, {
      items: state.borrowed,
      setItems: (next) => { state.borrowed = next; },
      expandedSet: state.expandedBorrowed,
      prefix: 'borrowed',
      plusType: 'taken',
      minusType: 'repaid',
      plusTitle: 'Borrowed More',
      minusTitle: 'Paid Back'
    });
  });

  // Delegated actions for Loans
  els.loansList.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const loan = state.loans.find((l) => l.id === id);
    if (!loan) return;

    if (action === 'loan-pay' || action === 'loan-add-due') {
      const isPay = action === 'loan-pay';
      openModal(
        isPay ? `Record Payment to ${loan.name}` : `Add Due Amount to ${loan.name}`,
        `
          <div class="field">
            <label>Amount (${escapeHtml(state.currency)})</label>
            <input name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" />
          </div>
          <div class="field">
            <label>Date</label>
            <input name="date" type="date" value="${todayISO()}" required />
          </div>
          <div class="field">
            <label>Note (optional)</label>
            <input name="note" type="text" placeholder="e.g., EMI paid, UPI" />
          </div>
        `,
        (fd) => {
          const amount = round2(fd.get('amount'));
          if (amount <= 0) return;
          loan.transactions = loan.transactions || [];
          loan.transactions.push({
            id: uid(),
            type: isPay ? 'paid' : 'due',
            amount,
            date: fd.get('date').toString(),
            note: fd.get('note').toString().trim()
          });
          persist();
          render();
          showToast('Loan updated');
        }
      );
    } else if (action === 'loan-edit') {
      openModal(
        `Edit ${loan.name}`,
        `
          <div class="field">
            <label>App / Card Name</label>
            <input name="name" type="text" value="${escapeHtml(loan.name)}" required />
          </div>
          <div class="field">
            <label>Type</label>
            <select name="kind">
              <option value="loan" ${loan.kind === 'loan' ? 'selected' : ''}>Loan App</option>
              <option value="credit" ${loan.kind === 'credit' ? 'selected' : ''}>Credit App / Card</option>
            </select>
          </div>
          <div class="field">
            <label>Due Date (optional)</label>
            <input name="dueDate" type="date" value="${escapeHtml(loan.dueDate || '')}" />
          </div>
        `,
        (fd) => {
          const name = fd.get('name').toString().trim();
          if (!name) return;
          loan.name = name;
          loan.kind = fd.get('kind').toString();
          loan.dueDate = fd.get('dueDate').toString();
          persist();
          render();
          showToast('App updated');
        }
      );
    } else if (action === 'loan-history') {
      if (state.expandedLoans.has(id)) state.expandedLoans.delete(id);
      else state.expandedLoans.add(id);
      renderLoans();
    } else if (action === 'loan-delete') {
      if (!confirm(`Delete ${loan.name} and all its history?`)) return;
      state.loans = state.loans.filter((l) => l.id !== id);
      persist();
      render();
      showToast(`Removed ${loan.name}`);
    } else if (action === 'loan-tx-delete') {
      if (!confirm('Delete this transaction?')) return;
      const txId = btn.dataset.txId;
      loan.transactions = (loan.transactions || []).filter((tx) => tx.id !== txId);
      persist();
      render();
      showToast('Transaction deleted');
    }
  });

  // Spending quick-add & delete
  els.spendDate.value = todayISO();
  els.spendingDateFilter.value = state.spendingFilterDate;

  els.quickSpendForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = round2(els.spendAmount.value);
    if (amount <= 0) return;
    const category = els.spendCategory.value;
    const date = els.spendDate.value || todayISO();
    const note = els.spendNote.value.trim();

    state.expenses.unshift({
      id: uid(),
      amount,
      category,
      date,
      note
    });
    state.spendingFilterDate = date;
    els.spendingDateFilter.value = date;

    els.spendAmount.value = '';
    els.spendNote.value = '';
    persist();
    render();
    showToast(`Logged ${formatMoney(amount)} (${category})`);
  });

  els.spendingList.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action="expense-delete"]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (!confirm('Delete this expense?')) return;
    state.expenses = state.expenses.filter((ex) => ex.id !== id);
    persist();
    render();
    showToast('Expense deleted');
  });

  // Filters & Settings
  els.peopleSearch.addEventListener('input', render);
  els.hideSettledPeople.addEventListener('change', render);
  els.borrowedSearch.addEventListener('input', render);
  els.hideSettledBorrowed.addEventListener('change', render);
  els.loansSearch.addEventListener('input', renderLoans);
  els.hideSettledLoans.addEventListener('change', renderLoans);

  els.spendingDateFilter.addEventListener('change', () => {
    state.spendingFilterDate = els.spendingDateFilter.value;
    renderSpending();
  });
  els.showAllDatesBtn.addEventListener('click', () => {
    state.spendingFilterDate = '';
    els.spendingDateFilter.value = '';
    renderSpending();
  });
  els.spendingCategoryFilter.addEventListener('change', () => {
    state.spendingFilterCategory = els.spendingCategoryFilter.value;
    renderSpending();
  });

  els.currencySelect.addEventListener('change', () => {
    state.currency = els.currencySelect.value;
    persist();
    render();
  });

  els.exportBtn.addEventListener('click', () => {
    const blob = new Blob(
      [JSON.stringify({
        currency: state.currency,
        people: state.people,
        borrowed: state.borrowed,
        loans: state.loans,
        expenses: state.expenses
      }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paytrack-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  els.importInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!['people', 'borrowed', 'loans', 'expenses'].every((k) => Array.isArray(parsed[k]))) {
        throw new Error('Not a PayTrack backup');
      }
      if (!confirm('Importing replaces ALL current records. Export a backup first if unsure. Continue?')) return;
      applyLoadedData(parsed);
      persist();
      render();
      showToast('Backup imported');
    } catch {
      alert('Invalid backup JSON file.');
    } finally {
      els.importInput.value = '';
    }
  });

  loadData();
})();
