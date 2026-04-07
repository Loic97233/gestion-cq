// ============================================================
//  ÉTAT DE L'APPLICATION
// ============================================================
const State = {
  adminPassword: sessionStorage.getItem('cq_admin_pwd') || '',
  membres:   [],
  prospects: [],
  membresFiltered:   [],
  prospectsFiltered: [],
  membresPg:   1,
  prospectsPg: 1,
  rowsPerPage: 15,
  chart: null,
};

// ============================================================
//  API — APPELS GOOGLE APPS SCRIPT
// ============================================================
const API = {
  async get(params) {
    const url = new URL(APP_CONFIG.SCRIPT_URL);
    Object.entries(params).forEach(([k,v]) => url.searchParams.set(k, v));
    if (State.adminPassword) url.searchParams.set('password', State.adminPassword);
    const res = await fetch(url.toString());
    return res.json();
  },

  async post(body) {
    if (State.adminPassword && !body.password && body.action !== 'addMembre' && body.action !== 'addProspect') {
      body.password = State.adminPassword;
    }
    const res = await fetch(APP_CONFIG.SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
    });
    return res.json();
  },
};

// ============================================================
//  NAVIGATION
// ============================================================
const App = {
  currentPage: 'home',

  nav(page) {
    // Protéger les pages admin
    const adminPages = ['dashboard','membres','prospects','objectifs'];
    if (adminPages.includes(page) && !State.adminPassword) {
      App.nav('login');
      return;
    }

    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(`page-${page}`)?.classList.add('active');

    App.currentPage = page;

    // Charger les données selon la page
    if (page === 'dashboard') Admin.loadDashboard();
    if (page === 'membres')   Admin.loadMembres();
    if (page === 'prospects') Admin.loadProspects();
    if (page === 'objectifs') Admin.loadObjectifs();
    if (page === 'membre-form') {
      document.getElementById('membre-form')?.reset();
      document.getElementById('membre-form-alert').innerHTML = '';
    }
    if (page === 'prospect-form') {
      document.getElementById('prospect-form')?.reset();
      document.getElementById('prospect-form-alert').innerHTML = '';
      document.getElementById('rdv-field').classList.remove('visible');
      document.getElementById('dept-actuel-field').classList.remove('visible');
    }

    window.scrollTo(0, 0);
  },

  logout() {
    State.adminPassword = '';
    sessionStorage.removeItem('cq_admin_pwd');
    document.body.classList.remove('admin-mode');
    document.getElementById('nav-login-btn').style.display = '';
    App.nav('home');
    App.toast('Déconnecté avec succès');
  },

  closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
  },

  toast(msg, isError = false) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.toggle('error', isError);
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 3200);
  },

  setAlert(id, msg, type = 'success') {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = msg
      ? `<div class="alert alert-${type}">${msg}</div>`
      : '';
  },

  formToObj(form) {
    const data = {};
    new FormData(form).forEach((v, k) => { data[k] = v.trim(); });
    return data;
  },
};

// ============================================================
//  AUTHENTIFICATION
// ============================================================
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('login-btn');
  const pwd = document.getElementById('login-password').value;
  if (!pwd) { App.setAlert('login-alert', 'Entrez votre mot de passe.', 'error'); return; }

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';
  App.setAlert('login-alert', '');

  try {
    const res = await API.post({ action: 'login', password: pwd });
    if (res.success) {
      State.adminPassword = pwd;
      sessionStorage.setItem('cq_admin_pwd', pwd);
      document.body.classList.add('admin-mode');
      document.getElementById('nav-login-btn').style.display = 'none';
      App.toast('Connexion réussie ✓');
      App.nav('dashboard');
    } else {
      const msg = res.error?.includes('bloqué')
        ? '🔒 ' + res.error
        : '❌ Mot de passe incorrect.';
      App.setAlert('login-alert', msg, 'error');
    }
  } catch {
    App.setAlert('login-alert', '⚠️ Erreur de connexion. Vérifiez l\'URL dans config.js.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Se connecter';
  }
});

// ============================================================
//  FORMULAIRE NOUVEAU MEMBRE
// ============================================================
document.getElementById('membre-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const btn  = document.getElementById('membre-submit-btn');

  // Validation simple
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Enregistrement…';
  App.setAlert('membre-form-alert', '');

  try {
    const payload = App.formToObj(form);
    const res = await API.post({ action: 'addMembre', payload });
    if (res.success) {
      App.setAlert('membre-form-alert',
        '✅ Votre fiche a bien été enregistrée. Bienvenue dans le département !');
      form.reset();
    } else {
      App.setAlert('membre-form-alert', '❌ Erreur : ' + (res.error || 'Inconnue'), 'error');
    }
  } catch {
    App.setAlert('membre-form-alert', '⚠️ Erreur réseau. Réessayez.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Enregistrer ma fiche';
  }
});

// ============================================================
//  FORMULAIRE PROSPECT
// ============================================================
document.getElementById('prospect-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const btn  = document.getElementById('prospect-submit-btn');

  if (!form.checkValidity()) { form.reportValidity(); return; }

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Enregistrement…';
  App.setAlert('prospect-form-alert', '');

  try {
    const payload = App.formToObj(form);
    const res = await API.post({ action: 'addProspect', payload });
    if (res.success) {
      App.setAlert('prospect-form-alert', '✅ Prospect enregistré avec succès.');
      form.reset();
      document.getElementById('rdv-field').classList.remove('visible');
      document.getElementById('dept-actuel-field').classList.remove('visible');
    } else {
      App.setAlert('prospect-form-alert', '❌ Erreur : ' + (res.error || 'Inconnue'), 'error');
    }
  } catch {
    App.setAlert('prospect-form-alert', '⚠️ Erreur réseau. Réessayez.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Enregistrer le prospect';
  }
});

// Affichage conditionnel dans le formulaire prospect
document.querySelectorAll('[name="rdvSouhaite"]').forEach(r =>
  r.addEventListener('change', () => {
    document.getElementById('rdv-field').classList.toggle(
      'visible', document.querySelector('[name="rdvSouhaite"]:checked')?.value === 'Oui'
    );
  })
);
document.querySelectorAll('[name="sertDepartement"]').forEach(r =>
  r.addEventListener('change', () => {
    document.getElementById('dept-actuel-field').classList.toggle(
      'visible', document.querySelector('[name="sertDepartement"]:checked')?.value === 'Oui'
    );
  })
);

// ============================================================
//  ADMIN — DASHBOARD
// ============================================================
const Admin = {
  async loadDashboard() {
    const el = document.getElementById('dashboard-content');
    el.innerHTML = '<div class="spinner-page"></div>';
    try {
      const data = await API.get({ action: 'getDashboard' });
      if (!data.success) throw new Error(data.error);
      el.innerHTML = renderDashboard(data);
      initHistoriqueChart(data.historique, data.totalMembres, data.objectifAnnuel);
    } catch(err) {
      el.innerHTML = `<div class="alert alert-error">Erreur : ${err.message}</div>`;
    }
  },

  // ---- MEMBRES ----
  async loadMembres() {
    const el = document.getElementById('membres-content');
    el.innerHTML = '<div class="spinner-page"></div>';
    try {
      const data = await API.get({ action: 'getMembres' });
      if (!data.success) throw new Error(data.error);
      State.membres = data.membres || [];
      State.membresFiltered = [...State.membres];
      State.membresPg = 1;
      Admin.renderMembres();
      Admin.fillPoleFilter();
    } catch(err) {
      el.innerHTML = `<div class="alert alert-error">Erreur : ${err.message}</div>`;
    }
  },

  fillPoleFilter() {
    const sel = document.getElementById('membres-pole-filter');
    if (!sel) return;
    const poles = [...new Set(State.membres.map(m => m['Pôle'] || 'Non affecté'))];
    sel.innerHTML = '<option value="">Tous les pôles</option>' +
      poles.map(p => `<option value="${p}">${p}</option>`).join('');
  },

  filterMembres() {
    const q  = (document.getElementById('membres-search')?.value || '').toLowerCase();
    const pf = document.getElementById('membres-pole-filter')?.value || '';
    State.membresFiltered = State.membres.filter(m => {
      const text = `${m['Nom']} ${m['Prénom']} ${m['Email']} ${m['Téléphone']}`.toLowerCase();
      const poleMatch = !pf || (m['Pôle'] || 'Non affecté') === pf;
      return text.includes(q) && poleMatch;
    });
    State.membresPg = 1;
    Admin.renderMembres();
  },

  renderMembres() {
    const el   = document.getElementById('membres-content');
    const list = State.membresFiltered;
    const total = list.length;

    if (total === 0) {
      el.innerHTML = `<div class="empty-state"><div class="icon">👥</div><p>Aucun membre trouvé.</p></div>`;
      return;
    }

    const start = (State.membresPg - 1) * State.rowsPerPage;
    const page  = list.slice(start, start + State.rowsPerPage);
    const pages = Math.ceil(total / State.rowsPerPage);

    const rows = page.map(m => `
      <tr>
        <td><strong>${esc(m['Nom'])}</strong><br><small>${esc(m['Prénom'])}</small></td>
        <td>${esc(m['Téléphone'])}</td>
        <td>${esc(m['Email'])}</td>
        <td>${esc(m['Métier'])}</td>
        <td>${esc(m['Date intégration'])}</td>
        <td><span class="badge ${poleBadge(m['Pôle'])}">${esc(m['Pôle'] || '—')}</span></td>
        <td>
          <div class="table-actions">
            <button class="btn btn-sm btn-secondary" onclick="Admin.editMembre('${esc(m['ID'])}')">✏️</button>
            <button class="btn btn-sm btn-danger"    onclick="Admin.deleteMembre('${esc(m['ID'])}','${esc(m['Nom'])} ${esc(m['Prénom'])}')">🗑️</button>
          </div>
        </td>
      </tr>`).join('');

    el.innerHTML = `
      <div style="font-size:.82rem;color:var(--muted);margin-bottom:.5rem">${total} membre(s)</div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Identité</th><th>Téléphone</th><th>Email</th>
              <th>Métier</th><th>Intégration</th><th>Pôle</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${renderPagination(pages, State.membresPg, 'Admin.goMembresPg')}`;
  },

  goMembresPg(n) { State.membresPg = n; Admin.renderMembres(); window.scrollTo(0,0); },

  editMembre(id) {
    const m = State.membres.find(x => x['ID'] === id);
    if (!m) return;
    const form = document.getElementById('edit-membre-form');
    form.elements['id'].value             = m['ID'];
    form.elements['nom'].value            = m['Nom'] || '';
    form.elements['prenom'].value         = m['Prénom'] || '';
    form.elements['adresse'].value        = m['Adresse'] || '';
    form.elements['telephone'].value      = m['Téléphone'] || '';
    form.elements['email'].value          = m['Email'] || '';
    form.elements['metier'].value         = m['Métier'] || '';
    form.elements['dateIntegration'].value= toInputDate(m['Date intégration']);
    form.elements['dateNaissance'].value  = toInputDate(m['Date naissance']);
    form.elements['pole'].value           = m['Pôle'] || '';
    document.getElementById('modal-membre').classList.add('open');
  },

  async deleteMembre(id, name) {
    if (!confirm(`Supprimer ${name} ? Cette action est irréversible.`)) return;
    try {
      const res = await API.post({ action: 'deleteMembre', id });
      if (res.success) { App.toast('Membre supprimé ✓'); Admin.loadMembres(); }
      else App.toast(res.error || 'Erreur', true);
    } catch { App.toast('Erreur réseau', true); }
  },

  // ---- PROSPECTS ----
  async loadProspects() {
    const el = document.getElementById('prospects-content');
    el.innerHTML = '<div class="spinner-page"></div>';
    try {
      const data = await API.get({ action: 'getProspects' });
      if (!data.success) throw new Error(data.error);
      State.prospects = data.prospects || [];
      State.prospectsFiltered = [...State.prospects];
      State.prospectsPg = 1;
      Admin.renderProspects();
    } catch(err) {
      el.innerHTML = `<div class="alert alert-error">Erreur : ${err.message}</div>`;
    }
  },

  filterProspects() {
    const q = (document.getElementById('prospects-search')?.value || '').toLowerCase();
    State.prospectsFiltered = State.prospects.filter(p => {
      return `${p['Nom']} ${p['Prénom']} ${p['Téléphone']}`.toLowerCase().includes(q);
    });
    State.prospectsPg = 1;
    Admin.renderProspects();
  },

  renderProspects() {
    const el   = document.getElementById('prospects-content');
    const list = State.prospectsFiltered;
    if (list.length === 0) {
      el.innerHTML = `<div class="empty-state"><div class="icon">🤝</div><p>Aucun prospect enregistré.</p></div>`;
      return;
    }

    const start = (State.prospectsPg - 1) * State.rowsPerPage;
    const page  = list.slice(start, start + State.rowsPerPage);
    const pages = Math.ceil(list.length / State.rowsPerPage);

    const rows = page.map(p => `
      <tr>
        <td><strong>${esc(p['Nom'])}</strong> ${esc(p['Prénom'])}</td>
        <td>${esc(p['Téléphone'])}</td>
        <td>${esc(p['Date contact'])}</td>
        <td style="max-width:160px;font-size:.78rem">${esc(p['Parcours spirituel'])}</td>
        <td><span class="badge ${p['Intéressé']==='Oui'?'badge-green':'badge-gray'}">${esc(p['Intéressé']||'—')}</span></td>
        <td>${p['RDV souhaité']==='Oui'
          ? `<span class="badge badge-orange">📅 ${esc(p['Date RDV']||'')} ${esc(p['Heure RDV']||'')}</span>`
          : '<span class="badge badge-gray">Non</span>'}</td>
        <td>
          <div class="table-actions">
            <button class="btn btn-sm btn-secondary" onclick="Admin.editProspect('${esc(p['ID'])}')">✏️</button>
            <button class="btn btn-sm btn-danger"    onclick="Admin.deleteProspect('${esc(p['ID'])}','${esc(p['Nom'])} ${esc(p['Prénom'])}')">🗑️</button>
          </div>
        </td>
      </tr>`).join('');

    el.innerHTML = `
      <div style="font-size:.82rem;color:var(--muted);margin-bottom:.5rem">${list.length} prospect(s)</div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nom</th><th>Téléphone</th><th>Contact</th>
              <th>Parcours</th><th>Intéressé</th><th>RDV</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${renderPagination(pages, State.prospectsPg, 'Admin.goProspectsPg')}`;
  },

  goProspectsPg(n) { State.prospectsPg = n; Admin.renderProspects(); window.scrollTo(0,0); },

  editProspect(id) {
    const p = State.prospects.find(x => x['ID'] === id);
    if (!p) return;
    const form = document.getElementById('edit-prospect-form');
    form.elements['id'].value               = p['ID'];
    form.elements['nom'].value              = p['Nom'] || '';
    form.elements['prenom'].value           = p['Prénom'] || '';
    form.elements['telephone'].value        = p['Téléphone'] || '';
    form.elements['dateContact'].value      = toInputDate(p['Date contact']);
    form.elements['parcoursSpirituel'].value= p['Parcours spirituel'] || '';
    form.elements['frequenteSince'].value   = p['Fréquente depuis'] || '';
    form.elements['departementActuel'].value= p['Département actuel'] || '';
    form.elements['dateRdv'].value          = toInputDate(p['Date RDV']);
    form.elements['heureRdv'].value         = p['Heure RDV'] || '';
    setRadio(form, 'sertDepartement', p['Sert département'] || 'Non');
    setRadio(form, 'interesse',       p['Intéressé']        || 'Non');
    setRadio(form, 'rdvSouhaite',     p['RDV souhaité']     || 'Non');
    document.getElementById('modal-prospect').classList.add('open');
  },

  async deleteProspect(id, name) {
    if (!confirm(`Supprimer ${name} ?`)) return;
    try {
      const res = await API.post({ action: 'deleteProspect', id });
      if (res.success) { App.toast('Prospect supprimé ✓'); Admin.loadProspects(); }
      else App.toast(res.error || 'Erreur', true);
    } catch { App.toast('Erreur réseau', true); }
  },

  // ---- OBJECTIFS ----
  async loadObjectifs() {
    const el = document.getElementById('objectifs-content');
    el.innerHTML = '<div class="spinner-page"></div>';
    try {
      const [objData, dashData] = await Promise.all([
        API.get({ action: 'getObjectif' }),
        API.get({ action: 'getDashboard' }),
      ]);
      if (!objData.success) throw new Error(objData.error);
      el.innerHTML = renderObjectifs(objData.objectifAnnuel, dashData);
      // Gestion du formulaire objectif inline
      document.getElementById('obj-form')?.addEventListener('submit', Admin.saveObjectif);
    } catch(err) {
      el.innerHTML = `<div class="alert alert-error">Erreur : ${err.message}</div>`;
    }
  },

  async saveObjectif(e) {
    e.preventDefault();
    const val = parseInt(document.getElementById('obj-annuel-input').value);
    if (!val || val < 1) { App.toast('Entrez un objectif valide', true); return; }
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>';
    try {
      const res = await API.post({ action: 'setObjectif', payload: { objectifAnnuel: val } });
      if (res.success) { App.toast('Objectif mis à jour ✓'); Admin.loadObjectifs(); }
      else App.toast(res.error || 'Erreur', true);
    } catch { App.toast('Erreur réseau', true); }
    finally { btn.disabled = false; btn.textContent = 'Enregistrer'; }
  },
};

// ============================================================
//  FORMULAIRE ÉDITION MEMBRE (modal)
// ============================================================
document.getElementById('edit-membre-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data    = App.formToObj(e.target);
  const id      = data.id;
  const payload = { ...data };
  delete payload.id;
  try {
    const res = await API.post({ action: 'updateMembre', id, payload });
    if (res.success) {
      App.closeModal('modal-membre');
      App.toast('Membre mis à jour ✓');
      Admin.loadMembres();
    } else App.toast(res.error || 'Erreur', true);
  } catch { App.toast('Erreur réseau', true); }
});

// ============================================================
//  FORMULAIRE ÉDITION PROSPECT (modal)
// ============================================================
document.getElementById('edit-prospect-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data    = App.formToObj(e.target);
  const id      = data.id;
  const payload = { ...data };
  delete payload.id;
  try {
    const res = await API.post({ action: 'updateProspect', id, payload });
    if (res.success) {
      App.closeModal('modal-prospect');
      App.toast('Prospect mis à jour ✓');
      Admin.loadProspects();
    } else App.toast(res.error || 'Erreur', true);
  } catch { App.toast('Erreur réseau', true); }
});

// Fermer modals en cliquant l'overlay
document.querySelectorAll('.modal-overlay').forEach(o =>
  o.addEventListener('click', e => { if (e.target === o) App.closeModal(o.id); })
);

// ============================================================
//  RENDERERS HTML
// ============================================================
function renderDashboard(data) {
  const { totalMembres, poles, totalProspects, rdvAVenir, historique, objectifAnnuel } = data;

  // Stats cards
  const statsHtml = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-val">${totalMembres}</div>
        <div class="stat-lbl">Membres actifs</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${totalProspects}</div>
        <div class="stat-lbl">Prospects</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${rdvAVenir.length}</div>
        <div class="stat-lbl">RDV à venir</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${objectifAnnuel || '—'}</div>
        <div class="stat-lbl">Objectif annuel</div>
      </div>
    </div>`;

  // Pôles
  const poleEntries = Object.entries(poles || {});
  const polesHtml = poleEntries.length === 0
    ? '<p style="color:var(--muted);font-size:.85rem">Aucun membre.</p>'
    : poleEntries
        .sort((a,b) => b[1]-a[1])
        .map(([name, count]) => {
          const pct = totalMembres ? Math.round(count/totalMembres*100) : 0;
          return `<div class="pole-row">
            <span class="pole-name">${esc(name)}</span>
            <div class="pole-bar-wrap"><div class="pole-bar-fill" style="width:${pct}%"></div></div>
            <span class="pole-count">${count}</span>
          </div>`;
        }).join('');

  // RDV
  const rdvHtml = rdvAVenir.length === 0
    ? '<p style="color:var(--muted);font-size:.85rem">Aucun RDV à venir.</p>'
    : rdvAVenir.map(r => `
        <div class="rdv-item">
          <div>
            <div class="rdv-name">${esc(r.nom)} ${esc(r.prenom)}</div>
            <div class="rdv-date">📅 ${esc(String(r.date))} ${r.heure ? '⏰ ' + esc(String(r.heure)) : ''}</div>
          </div>
        </div>`).join('');

  // Objectifs mini-progress (pour dashboard)
  const objProgressHtml = objectifAnnuel > 0
    ? renderObjectifsCompact(objectifAnnuel, totalMembres, historique)
    : `<p style="color:var(--muted);font-size:.85rem">
        <a href="#" onclick="App.nav('objectifs')" style="color:var(--green)">Définir un objectif annuel →</a>
      </p>`;

  return `
    ${statsHtml}
    <div class="dashboard-grid">
      <div class="card">
        <div class="card-title">🏛️ Répartition par pôle</div>
        ${polesHtml}
      </div>
      <div class="card">
        <div class="card-title">📅 Prochains RDV prospects</div>
        ${rdvHtml}
      </div>
      <div class="card">
        <div class="card-title">🎯 Objectifs recrutement</div>
        ${objProgressHtml}
        <div style="margin-top:.75rem">
          <button class="btn btn-sm btn-ghost" onclick="App.nav('objectifs')">Voir le détail →</button>
        </div>
      </div>
      <div class="card">
        <div class="card-title">📈 Intégrations (12 mois)</div>
        <div class="chart-container">
          <canvas id="historique-chart"></canvas>
        </div>
      </div>
    </div>`;
}

function renderObjectifsCompact(objectifAnnuel, totalMembres, historique) {
  const now         = new Date();
  const year        = now.getFullYear();
  const month       = now.getMonth(); // 0-indexed
  const quarter     = Math.floor(month / 3);

  const objTri  = Math.round(objectifAnnuel / 4);
  const objMois = Math.round(objectifAnnuel / 12);

  // Recrues ce mois (depuis Date intégration dans historique)
  const monthKey = `${year}-${String(month+1).padStart(2,'0')}`;
  const recsMois = (historique || {})[monthKey] || 0;

  // Recrues ce trimestre
  let recsTri = 0;
  for (let m = quarter*3; m < quarter*3+3; m++) {
    const k = `${year}-${String(m+1).padStart(2,'0')}`;
    recsTri += (historique || {})[k] || 0;
  }

  // Recrues cette année
  let recsAnnee = 0;
  for (let m = 0; m < 12; m++) {
    const k = `${year}-${String(m+1).padStart(2,'0')}`;
    recsAnnee += (historique || {})[k] || 0;
  }

  return `
    ${progressBar('Ce mois', recsMois, objMois)}
    ${progressBar('Ce trimestre', recsTri, objTri)}
    ${progressBar('Cette année', recsAnnee, objectifAnnuel)}`;
}

function renderObjectifs(objectifAnnuel, dashData) {
  const now    = new Date();
  const year   = now.getFullYear();
  const month  = now.getMonth();
  const quarter= Math.floor(month / 3);
  const historique  = dashData?.historique  || {};
  const totalMembres= dashData?.totalMembres || 0;

  const objTri  = Math.round(objectifAnnuel / 4);
  const objMois = Math.round(objectifAnnuel / 12);

  const monthKey = `${year}-${String(month+1).padStart(2,'0')}`;
  const recsMois = historique[monthKey] || 0;

  let recsTri = 0;
  for (let m = quarter*3; m < quarter*3+3; m++) {
    recsTri += historique[`${year}-${String(m+1).padStart(2,'0')}`] || 0;
  }
  let recsAnnee = 0;
  for (let m = 0; m < 12; m++) {
    recsAnnee += historique[`${year}-${String(m+1).padStart(2,'0')}`] || 0;
  }

  // Jours restants
  const lastDayMonth = new Date(year, month+1, 0);
  const lastDayQ     = new Date(year, (quarter+1)*3, 0);
  const lastDayYear  = new Date(year, 11, 31);
  const daysToMonth  = Math.ceil((lastDayMonth - now) / 86400000);
  const daysToQ      = Math.ceil((lastDayQ     - now) / 86400000);
  const daysToYear   = Math.ceil((lastDayYear  - now) / 86400000);

  // Historique mensuel (12 derniers mois)
  const labels = [], counts = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(year, month - i, 1);
    const k = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    labels.push(d.toLocaleString('fr-FR', { month:'short', year:'2-digit' }));
    counts.push(historique[k] || 0);
  }

  const quarterNames = ['1er trimestre','2e trimestre','3e trimestre','4e trimestre'];
  const monthNames = now.toLocaleString('fr-FR', { month:'long' });

  return `
    <div class="card">
      <div class="card-title">⚙️ Définir l'objectif annuel ${year}</div>
      <form id="obj-form" style="display:flex;gap:.75rem;align-items:flex-end;flex-wrap:wrap">
        <div class="form-group" style="margin:0;flex:1;min-width:160px">
          <label>Objectif de recrues pour ${year}</label>
          <input type="number" id="obj-annuel-input" min="1" max="500"
            value="${objectifAnnuel || ''}" placeholder="ex : 24" required>
        </div>
        <button type="submit" class="btn btn-primary">Enregistrer</button>
      </form>
    </div>

    ${objectifAnnuel > 0 ? `
    <div class="card">
      <div class="card-title">📊 Progression ${year}</div>

      <div class="progress-section">
        <div class="progress-label">
          <span>${monthNames} (mensuel)</span>
          <span>${recsMois} / ${objMois} recrues</span>
        </div>
        ${progressBarFull(recsMois, objMois)}
        <div class="days-remaining">⏳ <strong>${daysToMonth}</strong> jours restants ce mois</div>
      </div>

      <div class="progress-section" style="margin-top:1.5rem">
        <div class="progress-label">
          <span>${quarterNames[quarter]}</span>
          <span>${recsTri} / ${objTri} recrues</span>
        </div>
        ${progressBarFull(recsTri, objTri)}
        <div class="days-remaining">⏳ <strong>${daysToQ}</strong> jours restants ce trimestre</div>
      </div>

      <div class="progress-section" style="margin-top:1.5rem">
        <div class="progress-label">
          <span>Année ${year}</span>
          <span>${recsAnnee} / ${objectifAnnuel} recrues</span>
        </div>
        ${progressBarFull(recsAnnee, objectifAnnuel)}
        <div class="days-remaining">⏳ <strong>${daysToYear}</strong> jours restants cette année</div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">📈 Historique mensuel (12 mois)</div>
      <div class="chart-container">
        <canvas id="objectifs-chart"></canvas>
      </div>
    </div>` : ''}`;
}

function progressBar(label, actual, target) {
  if (!target) return '';
  const pct   = Math.min(100, target ? Math.round(actual/target*100) : 0);
  const color = pct >= 90 ? 'green' : pct >= 60 ? 'orange' : 'red';
  return `
    <div class="progress-section">
      <div class="progress-label"><span>${label}</span><span>${actual}/${target}</span></div>
      <div class="progress-wrap">
        <div class="progress-fill ${color}" style="width:${pct}%">${pct > 15 ? pct+'%' : ''}</div>
      </div>
    </div>`;
}

function progressBarFull(actual, target) {
  if (!target) return '';
  const pct   = Math.min(100, Math.round(actual/target*100));
  const color = pct >= 90 ? 'green' : pct >= 60 ? 'orange' : 'red';
  const label = color === 'green' ? '✅ Dans les temps' : color === 'orange' ? '⚠️ Léger retard' : '🔴 Retard important';
  return `
    <div class="progress-wrap" style="height:22px">
      <div class="progress-fill ${color}" style="width:${pct}%;font-size:.76rem">${pct > 10 ? pct+'%' : ''}</div>
    </div>
    <div style="margin-top:.5rem">
      <span class="status-badge ${color}">${label}</span>
    </div>`;
}

function initHistoriqueChart(historique, totalMembres, objectifAnnuel) {
  const canvas = document.getElementById('historique-chart');
  if (!canvas) return;
  const now   = new Date();
  const year  = now.getFullYear();
  const month = now.getMonth();
  const labels = [], counts = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(year, month - i, 1);
    const k = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    labels.push(d.toLocaleString('fr-FR', { month:'short' }));
    counts.push((historique||{})[k] || 0);
  }
  if (State.chart) { State.chart.destroy(); State.chart = null; }
  State.chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Intégrations',
        data: counts,
        backgroundColor: '#16a34a',
        borderRadius: 5,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
    },
  });
}

// Objectifs chart (page dédiée)
const _origRenderObjectifs = renderObjectifs;
// On hook le rendu pour initialiser le chart après insertion dans le DOM
const _renderObjectifsWrap = (objAnn, dashData) => {
  const html = _origRenderObjectifs(objAnn, dashData);
  return html;
};

document.addEventListener('DOMContentLoaded', () => {
  // Observer pour initialiser le chart des objectifs quand la page est activée
  const observer = new MutationObserver(() => {
    const canvas = document.getElementById('objectifs-chart');
    if (canvas && !canvas._chartInit) {
      canvas._chartInit = true;
      // On récupère les données depuis le DOM (déjà rendu)
      Admin.loadObjectifs(); // will re-render + init chart
    }
  });
});

// Watcher pour initialiser le chart objectifs après rendu
function maybeInitObjectifsChart(historique) {
  const canvas = document.getElementById('objectifs-chart');
  if (!canvas || canvas._chartInit) return;
  canvas._chartInit = true;
  const now   = new Date();
  const year  = now.getFullYear();
  const month = now.getMonth();
  const labels = [], counts = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(year, month - i, 1);
    const k = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    labels.push(d.toLocaleString('fr-FR', { month:'short', year:'2-digit' }));
    counts.push((historique||{})[k] || 0);
  }
  new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Intégrations',
        data: counts,
        backgroundColor: '#16a34a',
        borderRadius: 5,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
    },
  });
}

// Patch Admin.loadObjectifs pour initialiser le chart après rendu
const _origLoadObjectifs = Admin.loadObjectifs.bind(Admin);
Admin.loadObjectifs = async function() {
  const el = document.getElementById('objectifs-content');
  el.innerHTML = '<div class="spinner-page"></div>';
  try {
    const [objData, dashData] = await Promise.all([
      API.get({ action: 'getObjectif' }),
      API.get({ action: 'getDashboard' }),
    ]);
    if (!objData.success) throw new Error(objData.error);
    el.innerHTML = renderObjectifs(objData.objectifAnnuel, dashData);
    document.getElementById('obj-form')?.addEventListener('submit', Admin.saveObjectif);
    maybeInitObjectifsChart(dashData?.historique || {});
  } catch(err) {
    el.innerHTML = `<div class="alert alert-error">Erreur : ${err.message}</div>`;
  }
};

// ============================================================
//  UTILITAIRES
// ============================================================
function renderPagination(totalPages, current, fnName) {
  if (totalPages <= 1) return '';
  let html = '<div class="pagination">';
  html += `<button onclick="${fnName}(${current-1})" ${current===1?'disabled':''}>◀</button>`;
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - current) <= 1) {
      html += `<button onclick="${fnName}(${i})" class="${i===current?'current':''}">${i}</button>`;
    } else if (Math.abs(i - current) === 2) {
      html += `<button disabled>…</button>`;
    }
  }
  html += `<button onclick="${fnName}(${current+1})" ${current===totalPages?'disabled':''}>▶</button>`;
  return html + '</div>';
}

function poleBadge(pole) {
  if (!pole) return 'badge-gray';
  if (pole.includes('Technique'))    return 'badge-blue';
  if (pole.includes('Logistique'))   return 'badge-green';
  if (pole.includes('Communication'))return 'badge-orange';
  if (pole.includes('Hygiène'))      return 'badge-blue';
  return 'badge-gray';
}

function esc(str) {
  if (str == null) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function toInputDate(str) {
  if (!str) return '';
  // Try parsing DD/MM/YYYY or YYYY-MM-DD
  const parts = String(str).split('/');
  if (parts.length === 3) return `${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
  const d = new Date(str);
  if (!isNaN(d)) return d.toISOString().split('T')[0];
  return '';
}

function setRadio(form, name, value) {
  const radios = form.querySelectorAll(`[name="${name}"]`);
  radios.forEach(r => { r.checked = r.value === value; });
}

// ============================================================
//  INITIALISATION
// ============================================================
(function init() {
  // Remplir les selects avec les options de config
  const polesSelects = ['membre-pole-select', 'edit-pole-select'];
  polesSelects.forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    APP_CONFIG.POLES.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p; opt.textContent = p;
      sel.appendChild(opt);
    });
  });

  const parcoursSelects = ['parcours-select', 'edit-parcours-select'];
  parcoursSelects.forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    APP_CONFIG.PARCOURS.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p; opt.textContent = p;
      sel.appendChild(opt);
    });
  });

  // Date d'aujourd'hui par défaut
  const today = new Date().toISOString().split('T')[0];
  document.querySelector('[name="dateIntegration"]').value = today;
  document.querySelector('#prospect-form [name="dateContact"]').value = today;

  // Restaurer session admin si existante
  if (State.adminPassword) {
    document.body.classList.add('admin-mode');
    document.getElementById('nav-login-btn').style.display = 'none';
  }

  // Afficher la page d'accueil
  App.nav('home');
})();
