// ============================================================
// CONFIGURATION — Modifiez ces deux valeurs avant de déployer
// ============================================================
const ADMIN_PASSWORD = 'ChangezmoidPassword123'; // Votre mot de passe admin
const SPREADSHEET_ID  = '1PpVgn8O_4KoHaozkl1f4FiW2mBRhE5mmvmLxD6itSlc';

// ============================================================
// CONSTANTES
// ============================================================
const SHEETS = { MEMBRES: 'Membres', PROSPECTS: 'Prospects', CONFIG: 'Config' };

const H_MEMBRES = [
  'ID','Nom','Prénom','Adresse','Téléphone','Email',
  'Métier','Date intégration','Date naissance','Pôle','Ajouté le'
];
const H_PROSPECTS = [
  'ID','Nom','Prénom','Téléphone','Date contact','Parcours spirituel',
  'Sert département','Département actuel','Fréquente depuis',
  'Intéressé','RDV souhaité','Date RDV','Heure RDV','Ajouté le'
];
const H_CONFIG = ['Clé','Valeur'];

// ============================================================
// UTILITAIRES
// ============================================================
function ok(data)  { return json({ success: true,  ...data }); }
function err(msg)  { return json({ success: false, error: msg }); }
function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sheet(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    const r = sh.getRange(1, 1, 1, headers.length);
    r.setValues([headers]);
    r.setFontWeight('bold');
    r.setBackground('#1e293b');
    r.setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

function uid()     { return Utilities.getUuid(); }
function now()     { return new Date().toLocaleString('fr-FR'); }

// ============================================================
// PROTECTION BRUTE FORCE
// Bloque après 5 tentatives échouées pendant 10 minutes
// ============================================================
const BRUTE_KEY      = 'bf_failed_count';
const BRUTE_TIME_KEY = 'bf_lock_time';
const MAX_ATTEMPTS   = 5;
const LOCK_SECONDS   = 600; // 10 minutes

function isBruteForceBlocked() {
  const cache    = CacheService.getScriptCache();
  const lockTime = cache.get(BRUTE_TIME_KEY);
  if (!lockTime) return false;
  const elapsed = (Date.now() - parseInt(lockTime)) / 1000;
  return elapsed < LOCK_SECONDS;
}

function recordFailedAttempt() {
  const cache    = CacheService.getScriptCache();
  const attempts = parseInt(cache.get(BRUTE_KEY) || '0') + 1;
  cache.put(BRUTE_KEY, String(attempts), LOCK_SECONDS);
  if (attempts >= MAX_ATTEMPTS) {
    cache.put(BRUTE_TIME_KEY, String(Date.now()), LOCK_SECONDS);
  }
  return attempts;
}

function resetBruteForce() {
  const cache = CacheService.getScriptCache();
  cache.remove(BRUTE_KEY);
  cache.remove(BRUTE_TIME_KEY);
}

function authOk(p) {
  if (isBruteForceBlocked()) return 'locked';
  if (p === ADMIN_PASSWORD) {
    resetBruteForce();
    return true;
  }
  recordFailedAttempt();
  return false;
}

// ============================================================
// PROTECTION INJECTION DE FORMULES
// Empêche l'injection de formules Excel/Sheets dans les champs
// ============================================================
function sanitize(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  // Un champ qui commence par =, +, -, @ peut être une formule malveillante
  if (/^[=+\-@]/.test(trimmed)) {
    return "'" + trimmed; // Préfixe apostrophe = texte brut dans Sheets
  }
  return trimmed;
}

function sanitizePayload(payload) {
  const clean = {};
  Object.entries(payload).forEach(([k, v]) => { clean[k] = sanitize(v); });
  return clean;
}

function sheetToObjects(sh, headers) {
  const vals = sh.getDataRange().getValues();
  if (vals.length <= 1) return [];
  const hdrs = vals[0];
  return vals.slice(1).map(row => {
    const o = {};
    hdrs.forEach((h, i) => { o[h] = (row[i] instanceof Date) ? row[i].toLocaleDateString('fr-FR') : row[i]; });
    return o;
  });
}

// ============================================================
// doGet — lectures admin
// ============================================================
function doGet(e) {
  try {
    const p = e.parameter;
    if (p.action === 'ping') return ok({});
    const getAuth = authOk(p.password);
    if (getAuth === 'locked') return err('Compte temporairement bloqué. Réessayez dans 10 minutes.');
    if (!getAuth) return err('Accès non autorisé');

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

    switch (p.action) {
      case 'getMembres':   return ok({ membres:   sheetToObjects(sheet(ss, SHEETS.MEMBRES,   H_MEMBRES),   H_MEMBRES) });
      case 'getProspects': return ok({ prospects: sheetToObjects(sheet(ss, SHEETS.PROSPECTS, H_PROSPECTS), H_PROSPECTS) });
      case 'getObjectif':  return getObjectif(ss);
      case 'getDashboard': return getDashboard(ss);
      default:             return err('Action inconnue');
    }
  } catch(e) { return err(e.toString()); }
}

// ============================================================
// doPost — écritures (formulaires publics + admin)
// ============================================================
function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const ss   = SpreadsheetApp.openById(SPREADSHEET_ID);

    // Actions publiques sans mot de passe
    if (data.action === 'addMembre')   return addMembre(ss, sanitizePayload(data.payload || {}));
    if (data.action === 'addProspect') return addProspect(ss, sanitizePayload(data.payload || {}));

    // Actions admin
    if (data.action === 'login') {
      const auth = authOk(data.password);
      if (auth === 'locked') return err('Compte temporairement bloqué (trop de tentatives). Réessayez dans 10 minutes.');
      return auth ? ok({ message: 'Connexion réussie' }) : err('Mot de passe incorrect');
    }
    const authResult = authOk(data.password);
    if (authResult === 'locked') return err('Compte temporairement bloqué. Réessayez dans 10 minutes.');
    if (!authResult) return err('Accès non autorisé');

    switch (data.action) {
      case 'updateMembre':   return updateRow(ss, SHEETS.MEMBRES,   H_MEMBRES,   data.id, sanitizePayload(data.payload || {}), FIELD_MAP_MEMBRES);
      case 'deleteMembre':   return deleteRow(ss, SHEETS.MEMBRES,   H_MEMBRES,   data.id);
      case 'updateProspect': return updateRow(ss, SHEETS.PROSPECTS, H_PROSPECTS, data.id, sanitizePayload(data.payload || {}), FIELD_MAP_PROSPECTS);
      case 'deleteProspect': return deleteRow(ss, SHEETS.PROSPECTS, H_PROSPECTS, data.id);
      case 'setObjectif':    return setObjectif(ss, data.payload);
      default:               return err('Action inconnue');
    }
  } catch(e) { return err(e.toString()); }
}

// ============================================================
// MEMBRES
// ============================================================
const FIELD_MAP_MEMBRES = {
  nom:'Nom', prenom:'Prénom', adresse:'Adresse', telephone:'Téléphone',
  email:'Email', metier:'Métier', dateIntegration:'Date intégration',
  dateNaissance:'Date naissance', pole:'Pôle'
};

function addMembre(ss, p) {
  const sh = sheet(ss, SHEETS.MEMBRES, H_MEMBRES);
  sh.appendRow([
    uid(), p.nom||'', p.prenom||'', p.adresse||'', p.telephone||'',
    p.email||'', p.metier||'', p.dateIntegration||'', p.dateNaissance||'', p.pole||'', now()
  ]);
  return ok({});
}

// ============================================================
// PROSPECTS
// ============================================================
const FIELD_MAP_PROSPECTS = {
  nom:'Nom', prenom:'Prénom', telephone:'Téléphone', dateContact:'Date contact',
  parcoursSpirituel:'Parcours spirituel', sertDepartement:'Sert département',
  departementActuel:'Département actuel', frequenteSince:'Fréquente depuis',
  interesse:'Intéressé', rdvSouhaite:'RDV souhaité', dateRdv:'Date RDV', heureRdv:'Heure RDV'
};

function addProspect(ss, p) {
  const sh = sheet(ss, SHEETS.PROSPECTS, H_PROSPECTS);
  sh.appendRow([
    uid(), p.nom||'', p.prenom||'', p.telephone||'', p.dateContact||'',
    p.parcoursSpirituel||'', p.sertDepartement||'', p.departementActuel||'',
    p.frequenteSince||'', p.interesse||'', p.rdvSouhaite||'',
    p.dateRdv||'', p.heureRdv||'', now()
  ]);
  return ok({});
}

// ============================================================
// UTILITAIRES CRUD
// ============================================================
function updateRow(ss, shName, headers, id, payload, fieldMap) {
  const sh   = sheet(ss, shName, headers);
  const vals = sh.getDataRange().getValues();
  const hdrs = vals[0];
  const idC  = hdrs.indexOf('ID');

  for (let i = 1; i < vals.length; i++) {
    if (vals[i][idC] === id) {
      Object.entries(payload).forEach(([k, v]) => {
        const col = hdrs.indexOf(fieldMap[k]);
        if (col !== -1) sh.getRange(i + 1, col + 1).setValue(v);
      });
      return ok({});
    }
  }
  return err('Enregistrement non trouvé');
}

function deleteRow(ss, shName, headers, id) {
  const sh   = sheet(ss, shName, headers);
  const vals = sh.getDataRange().getValues();
  const idC  = vals[0].indexOf('ID');

  for (let i = 1; i < vals.length; i++) {
    if (vals[i][idC] === id) { sh.deleteRow(i + 1); return ok({}); }
  }
  return err('Enregistrement non trouvé');
}

// ============================================================
// OBJECTIFS
// ============================================================
function getObjectif(ss) {
  const sh   = sheet(ss, SHEETS.CONFIG, H_CONFIG);
  const vals = sh.getDataRange().getValues();
  const cfg  = {};
  vals.slice(1).forEach(r => { cfg[r[0]] = r[1]; });
  return ok({ objectifAnnuel: parseInt(cfg['objectif_annuel']) || 0 });
}

function setObjectif(ss, payload) {
  const sh   = sheet(ss, SHEETS.CONFIG, H_CONFIG);
  const vals = sh.getDataRange().getValues();

  for (let i = 1; i < vals.length; i++) {
    if (vals[i][0] === 'objectif_annuel') {
      sh.getRange(i + 1, 2).setValue(payload.objectifAnnuel);
      return ok({});
    }
  }
  sh.appendRow(['objectif_annuel', payload.objectifAnnuel]);
  return ok({});
}

// ============================================================
// DASHBOARD
// ============================================================
function getDashboard(ss) {
  const shM = sheet(ss, SHEETS.MEMBRES,   H_MEMBRES);
  const shP = sheet(ss, SHEETS.PROSPECTS, H_PROSPECTS);
  const vM  = shM.getDataRange().getValues();
  const vP  = shP.getDataRange().getValues();

  // Effectif total
  const totalMembres = Math.max(0, vM.length - 1);

  // Répartition par pôle
  const poles = {};
  if (vM.length > 1) {
    const poleC = vM[0].indexOf('Pôle');
    vM.slice(1).forEach(r => {
      const pole = r[poleC] || 'Non affecté';
      poles[pole] = (poles[pole] || 0) + 1;
    });
  }

  // Prospects
  const totalProspects = Math.max(0, vP.length - 1);

  // RDV à venir
  const rdvAVenir = [];
  if (vP.length > 1) {
    const hP   = vP[0];
    const nC   = hP.indexOf('Nom');
    const pnC  = hP.indexOf('Prénom');
    const rdvC = hP.indexOf('RDV souhaité');
    const dC   = hP.indexOf('Date RDV');
    const hC   = hP.indexOf('Heure RDV');
    const today = new Date(); today.setHours(0,0,0,0);

    vP.slice(1).forEach(r => {
      if (String(r[rdvC]).toLowerCase() === 'oui' && r[dC]) {
        const d = new Date(r[dC]);
        if (!isNaN(d) && d >= today)
          rdvAVenir.push({ nom: r[nC], prenom: r[pnC], date: r[dC], heure: r[hC] });
      }
    });
    rdvAVenir.sort((a,b) => new Date(a.date) - new Date(b.date));
  }

  // Historique mensuel des intégrations (12 derniers mois)
  const historique = {};
  if (vM.length > 1) {
    const diC = vM[0].indexOf('Date intégration');
    vM.slice(1).forEach(r => {
      if (r[diC]) {
        const d = new Date(r[diC]);
        if (!isNaN(d)) {
          const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
          historique[key] = (historique[key] || 0) + 1;
        }
      }
    });
  }

  // Objectif annuel
  const shC  = sheet(ss, SHEETS.CONFIG, H_CONFIG);
  const vC   = shC.getDataRange().getValues();
  let objectifAnnuel = 0;
  vC.slice(1).forEach(r => { if (r[0] === 'objectif_annuel') objectifAnnuel = parseInt(r[1]) || 0; });

  return ok({ totalMembres, poles, totalProspects, rdvAVenir, historique, objectifAnnuel });
}
