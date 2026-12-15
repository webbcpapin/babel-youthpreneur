/**
 * BYP 2026 PRIVATE ARCHIVE SYNC
 * Pasang sebagai file terpisah "archive-sync.gs" dalam project Apps Script BYP.
 * Backend monitoring tidak diubah. Tidak menggunakan doGet / doPost.
 *
 * WAJIB: Services > + > Drive API (Advanced Google service) v3.
 * Trigger: installArchiveSyncTrigger() sekali, lalu syncArchiveNow().
 *
 * Prinsip: fail closed, pemilik + AppUsers panitia/admin/juri aktif,
 * hanya karya final 2026, tidak mengubah berkas sumber atau database,
 * berkas historis disimpan, fingerprint content untuk deteksi revisi.
 *
 * Catatan native Google Docs: ekspor sementara PDF di memori HANYA
 * untuk SHA-256, bukan sebagai file arsip. Salinan mempertahankan MIME asli.
 */

const BYP_ARCHIVE_CONFIG = Object.freeze({
  spreadsheetId: '1PqRraw7Qt5nfpWECAemnTRH4edrKDZfti0gBImmgDbI',
  rootId: '1pncnoPe2PZIbWoas6APbOTM19PQF0Tw5',
  ownerEmail: 'agung3956@gmail.com',
  cutoff: '2026-12-17T14:00:00+07:00',
  runLimitMs: 240000,
  statusProperty: 'BYP_ARCHIVE_LAST_RUN_V1',
  legacyFolderId: '1KFIMHttZPAdDjca9q9yfoVakmLeTRM3f',
  teams: [
    {id: 'byp26-unmuh-1', name: 'LOKALINK', folder: '1J5hxPIMqfTohzCboLcqGy0J2E3DKF-tw'},
    {id: 'byp26-unmuh-2', name: 'TRUNTUM', folder: '1ZvLi_WBW-WVkdVO41RJtGBXS6d46AAbS'},
    {id: 'byp26-iain-1', name: 'HANREVEL', folder: '12WIhuk1s6PQShHvq3pfy8bkTDIIW2tg9'},
    {id: 'byp26-iain-2', name: 'SASFLO', folder: '1AAKfKzhMBgXJuOXt4cLiKS4fZkIsG_xv'},
    {id: 'byp26-pertiba-1', name: 'GO GREEN', folder: '1MgJohNWBfSLC8LxTPKAcu9_tfcnsjC7d'},
    {id: 'byp26-pertiba-2', name: 'BENANG MERAH', folder: '1p9nZTLlDpcw2PjBBKnfUVwtw1yw7yTx6'},
    {id: 'byp26-unaba-1', name: 'FLORATRACE', folder: '1sVa-CCbW5LphfdKh2Kel2jLsH0IWdCTq'},
    {id: 'byp26-unaba-2', name: 'DIGISCORAL', folder: '1voaPJqiGJHXNPApwy_6F14Cu_zt2qiXX'},
    {id: 'byp26-ubb-1', name: 'WASTRA SERUMPUN', folder: '1LoExd3qe6n8oBWU4mOEjkJ4ZamqNLZAH'},
    {id: 'byp26-ubb-2', name: 'THE SANDAU', folder: '1CU3dmSr4P-Tj7t8NzdS4pToX5bo7K_TW'}
  ]
});

/** Instalasi aman. Jalankan manual sekali dari editor Apps Script. */
function installArchiveSyncTrigger() {
  bypArchiveRequireBeforeCutoff_();
  const ss = SpreadsheetApp.openById(BYP_ARCHIVE_CONFIG.spreadsheetId);
  const allowed = bypArchiveAllowedEmails_(ss);
  bypArchiveCheckPermission_(bypArchiveGet_(BYP_ARCHIVE_CONFIG.spreadsheetId), allowed);
  bypArchiveCheckPermission_(bypArchiveGet_(BYP_ARCHIVE_CONFIG.rootId), allowed);
  bypArchiveDeleteTriggers_();
  ScriptApp.newTrigger('archiveSyncTick').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('archiveSyncDeadlineStop')
    .timeBased().at(new Date(BYP_ARCHIVE_CONFIG.cutoff)).create();
  return {ok: true, message: 'Trigger sinkronisasi 5 menit terpasang.', cutoff: BYP_ARCHIVE_CONFIG.cutoff};
}

/** Sinkronisasi manual. Tidak mengubah jadwal atau backend. */
function syncArchiveNow() {
  return bypArchiveRun_();
}

/** Handler khusus trigger berkala. */
function archiveSyncTick() {
  return bypArchiveRun_();
}

/** Hapus HANYA trigger modul arsip. */
function stopArchiveSyncTrigger() {
  const removed = bypArchiveDeleteTriggers_();
  return {ok: true, removed: removed, stoppedAt: new Date().toISOString()};
}

/** Handler penghentian. Batas waktu juga ditegakkan sebelum setiap salinan. */
function archiveSyncDeadlineStop() {
  if (Date.now() >= Date.parse(BYP_ARCHIVE_CONFIG.cutoff)) {
    return stopArchiveSyncTrigger();
  }
  return {ok: true, message: 'Batas waktu belum tercapai.'};
}

/** Status terakhir + jumlah file fisik di setiap folder (read-only). */
function getArchiveSyncStatus() {
  const raw = PropertiesService.getScriptProperties()
    .getProperty(BYP_ARCHIVE_CONFIG.statusProperty);
  let last = {};
  try { last = JSON.parse(raw || '{}'); } catch (error) { last = {}; }
  const triggers = ScriptApp.getProjectTriggers()
    .filter(function(t) { return bypArchiveHandler_(t.getHandlerFunction()); })
    .map(function(t) { return t.getHandlerFunction(); });
  const state = {
    now: new Date().toISOString(),
    cutoff: BYP_ARCHIVE_CONFIG.cutoff,
    triggerHandlers: triggers,
    lastRun: last,
    folders: [],
    totalFiles: 0
  };
  try {
    const ss = SpreadsheetApp.openById(BYP_ARCHIVE_CONFIG.spreadsheetId);
    const allowed = bypArchiveAllowedEmails_(ss);
    bypArchiveCheckPermission_(bypArchiveGet_(BYP_ARCHIVE_CONFIG.spreadsheetId), allowed);
    bypArchiveCheckPermission_(bypArchiveGet_(BYP_ARCHIVE_CONFIG.rootId), allowed);
    BYP_ARCHIVE_CONFIG.teams.forEach(function(t) {
      try {
        const folder = bypArchiveGet_(t.folder);
        bypArchiveCheckTeamFolder_(folder, t, allowed);
        const contents = bypArchiveListChildren_(t.folder);
        const count = contents.filter(function(f) {
          return f.mimeType !== 'application/vnd.google-apps.folder' && f.trashed !== true;
        }).length;
        state.folders.push({team: t.id, name: t.name, files: count});
        state.totalFiles += count;
      } catch (error) {
        state.folders.push({team: t.id, error: String(error.message || error)});
      }
    });
  } catch (error) {
    state.blocker = String(error.message || error);
  }
  return state;
}

function bypArchiveRun_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return {ok: false, reason: 'ALREADY_RUNNING'};
  const started = Date.now();
  const result = {
    startedAt: new Date().toISOString(),
    newCopies: 0,
    duplicates: 0,
    renamed: 0,
    blocked: [],
    teams: {}
  };
  try {
    if (started >= Date.parse(BYP_ARCHIVE_CONFIG.cutoff)) {
      result.reason = 'CUTOFF_REACHED';
      result.triggersRemoved = bypArchiveDeleteTriggers_();
      return result;
    }
    const ss = SpreadsheetApp.openById(BYP_ARCHIVE_CONFIG.spreadsheetId);
    const allowed = bypArchiveAllowedEmails_(ss);
    bypArchiveCheckPermission_(bypArchiveGet_(BYP_ARCHIVE_CONFIG.spreadsheetId), allowed);
    const root = bypArchiveGet_(BYP_ARCHIVE_CONFIG.rootId);
    bypArchiveCheckPermission_(root, allowed);
    if (!Array.isArray(root.owners) || root.owners.length !== 1 ||
        String(root.owners[0].emailAddress || '').toLowerCase() !== BYP_ARCHIVE_CONFIG.ownerEmail) {
      throw new Error('ARCHIVE_ROOT_OWNER_NOT_AGUNG');
    }
    if (root.mimeType !== 'application/vnd.google-apps.folder') {
      throw new Error('ROOT_NOT_FOLDER');
    }
    const records = bypArchiveReadRecords_(ss);
    const jobs = bypArchiveCollectJobs_(records);
    const ordered = BYP_ARCHIVE_CONFIG.teams.slice();
    ordered.sort(function(a, b) {
      return (jobs[a.id] || []).length - (jobs[b.id] || []).length;
    });
    ordered.forEach(function(team) {
      if (Date.now() - started > BYP_ARCHIVE_CONFIG.runLimitMs) {
        bypArchiveBlock_(result, team.id, 'RUNTIME_BUDGET', 'Pekerjaan ditunda ke run berikutnya.');
        return;
      }
      if (Date.now() >= Date.parse(BYP_ARCHIVE_CONFIG.cutoff)) return;
      const stat = {copied: 0, duplicates: 0, errors: 0};
      result.teams[team.id] = stat;
      try {
        const folder = bypArchiveGet_(team.folder);
        bypArchiveCheckTeamFolder_(folder, team, allowed);
        let existing = bypArchiveListChildren_(team.folder);
        // Selalu baca metadata eksisting untuk MD5, appProperties, MIME.
        existing = existing.filter(function(f) {
          return f.mimeType !== 'application/vnd.google-apps.folder';
        }).map(function(f) { return bypArchiveGet_(f.id); });
        // Salinan lama pun wajib lolos pemeriksaan izin sebelum tim diproses.
        existing.forEach(function(f) { bypArchiveCheckPermission_(f, allowed); });
        (jobs[team.id] || []).forEach(function(job) {
          if (Date.now() - started > BYP_ARCHIVE_CONFIG.runLimitMs ||
              Date.now() >= Date.parse(BYP_ARCHIVE_CONFIG.cutoff)) return;
          try {
            const files = bypArchiveResolve_(job);
            files.forEach(function(source) {
              if (Date.now() - started > BYP_ARCHIVE_CONFIG.runLimitMs ||
                  Date.now() >= Date.parse(BYP_ARCHIVE_CONFIG.cutoff)) return;
              const outcome = bypArchiveCopyOne_(team, job, source, existing, allowed);
              if (outcome.action === 'copied') {
                existing.push(outcome.file);
                result.newCopies++; stat.copied++;
              } else if (outcome.action === 'renamed') {
                result.renamed++;
                result.duplicates++; stat.duplicates++;
              } else {
                result.duplicates++; stat.duplicates++;
              }
            });
          } catch (error) {
            stat.errors++;
            bypArchiveBlock_(result, team.id, job.category,
              String(error.message || error));
          }
        });
      } catch (error) {
        stat.errors++;
        bypArchiveBlock_(result, team.id, 'TEAM_SECURITY',
          String(error.message || error));
      }
    });
    result.ok = !result.blocked.length;
  } catch (error) {
    result.ok = false;
    result.globalBlocker = String(error.message || error);
  } finally {
    result.finishedAt = new Date().toISOString();
    const payload = JSON.stringify(result);
    PropertiesService.getScriptProperties().setProperty(
      BYP_ARCHIVE_CONFIG.statusProperty,
      payload.length <= 8500 ? payload : JSON.stringify({
        startedAt: result.startedAt, finishedAt: result.finishedAt,
        newCopies: result.newCopies, duplicates: result.duplicates,
        renamed: result.renamed, ok: result.ok,
        globalBlocker: result.globalBlocker || '',
        blocked: result.blocked.slice(0, 16)
      })
    );
    console.log('BYP_ARCHIVE_SYNC ' + JSON.stringify(result));
    lock.releaseLock();
  }
  return result;
}

/** Read-only. Field names taken from deployed monitoring-backend.gs. */
function bypArchiveReadRecords_(ss) {
  function rows(name) {
    const s = ss.getSheetByName(name);
    if (!s) throw new Error('MISSING_SHEET: ' + name);
    const data = s.getDataRange().getValues();
    if (!data.length) throw new Error('EMPTY_SHEET: ' + name);
    const header = data.shift().map(String);
    return data.filter(function(row) {
      return row.some(function(v) { return v !== ''; });
    }).map(function(row) {
      const x = {};
      header.forEach(function(key, i) { x[key] = row[i]; });
      return x;
    });
  }
  const reports = rows('WeeklyReports').filter(function(r) {
    return Number(r.week) === 3 && String(r.team_id).indexOf('byp26-') === 0 &&
      (String(r.program_year) === '2026' || !r.program_year);
  });
  const latest = {};
  reports.forEach(function(r) {
    const key = String(r.team_id);
    const time = Date.parse(String(r.updated_at || r.submitted_at || '')) || 0;
    const previous = latest[key];
    const previousTime = previous ?
      Date.parse(String(previous.updated_at || previous.submitted_at || '')) || 0 : -1;
    if (time >= previousTime) latest[key] = r;
  });
  return {
    reports: latest,
    outputs: rows('Outputs').filter(function(r) {
      return String(r.team_id).indexOf('byp26-') === 0 &&
        ['submitted', 'approved', 'verified', 'draft'].indexOf(
          String(r.status || '').toLowerCase()) !== -1;
    })
  };
}

function bypArchiveCollectJobs_(records) {
  const result = {};
  const seen = {};
  BYP_ARCHIVE_CONFIG.teams.forEach(function(t) {
    result[t.id] = []; seen[t.id] = {};
  });
  function add(team, category, url, status, extra, updated) {
    const clean = String(url || '').trim();
    if (!result[team] || !clean) return;
    const key = category + '|' + clean;
    const rank = bypArchiveStatusRank_(status);
    const job = {team: team, category: category, url: clean,
      status: String(status || 'draft').toLowerCase(),
      extra: !!extra, updated: String(updated || ''), rank: rank};
    if (seen[team][key] !== undefined) {
      const index = seen[team][key];
      if (rank > result[team][index].rank) result[team][index] = job;
      return;
    }
    seen[team][key] = result[team].length;
    result[team].push(job);
  }
  Object.keys(records.reports).forEach(function(team) {
    const r = records.reports[team];
    let finals = {};
    try { finals = JSON.parse(String(r.final_outputs_json || '{}')); }
    catch (error) { return; }
    ['marketing', 'catalog', 'business'].forEach(function(category) {
      add(team, category, finals[category], r.report_status,
        false, r.updated_at);
    });
  });
  records.outputs.forEach(function(r) {
    const type = String(r.type || '').toLowerCase();
    let category = '';
    if (/digital marketing strategy/.test(type)) category = 'marketing';
    if (/best catalog product/.test(type)) category = 'catalog';
    if (/best innovative business idea/.test(type)) category = 'business';
    if (!category) return;
    const canonicalId = 'byp26-final-' + r.team_id + '-' + category;
    add(String(r.team_id), category, r.drive_link, r.status,
      String(r.id) !== canonicalId, r.submitted_at);
  });
  return result;
}

function bypArchiveStatusRank_(status) {
  const s = String(status || '').toLowerCase();
  if (['approved', 'verified'].indexOf(s) >= 0) return 3;
  if (s === 'submitted') return 2;
  return 1;
}

/** Only official Google Drive / Google Docs links. No Canva previews. */
function bypArchiveParseUrl_(url) {
  const s = String(url || '').trim();
  if (/^https:\/\/(canva\.link|www\.canva\.com)\//i.test(s)) {
    throw new Error('PERLU_EKSPOR_CANVA: minta PDF/DOCX atau tautan Drive dari peserta.');
  }
  if (!/^https:\/\/(drive|docs)\.google\.com\//i.test(s)) {
    throw new Error('UNSUPPORTED_URL: hanya Google Drive / Docs resmi.');
  }
  let match = s.match(/\/(?:file\/d|folders|document\/d|spreadsheets\/d|presentation\/d)\/([A-Za-z0-9_-]{15,})/i);
  if (!match) match = s.match(/[?&]id=([A-Za-z0-9_-]{15,})/i);
  if (!match) throw new Error('UNRECOGNIZED_DRIVE_ID');
  const id = match[1];
  if (id === BYP_ARCHIVE_CONFIG.legacyFolderId ||
      id === BYP_ARCHIVE_CONFIG.rootId) {
    throw new Error('FORBIDDEN_SOURCE_FOLDER');
  }
  return id;
}

function bypArchiveResolve_(job) {
  const id = bypArchiveParseUrl_(job.url);
  const meta = bypArchiveGet_(id);
  if (meta.trashed) throw new Error('SOURCE_TRASHED');
  if (meta.mimeType === 'application/vnd.google-apps.shortcut') {
    throw new Error('SHORTCUT_UNSUPPORTED');
  }
  if (meta.mimeType !== 'application/vnd.google-apps.folder') {
    return [meta];
  }
  const all = bypArchiveListChildren_(id).filter(function(f) {
    return f.mimeType !== 'application/vnd.google-apps.folder' &&
      f.mimeType !== 'application/vnd.google-apps.shortcut';
  });
  if (!all.length) throw new Error('EMPTY_SOURCE_FOLDER');
  const classified = all.map(function(f) {
    return {file: f, category: bypArchiveNameCategory_(f.name)};
  });
  let eligible = classified.filter(function(x) {
    return x.category === job.category;
  }).map(function(x) { return x.file; });
  // Jika tautan folder memang khusus kategori dan isinya tepat satu file,
  // satu file tersebut boleh diambil meski judulnya tidak menyebut kategori.
  if (!job.extra && !eligible.length && all.length === 1 &&
      !classified[0].category) eligible = all;
  // Satu folder kategori dengan berkas v1/v2 yang jelas: simpan semua versi.
  if (!job.extra && !eligible.length && all.length > 1 &&
      classified.every(function(x) { return !x.category; }) &&
      bypArchiveExplicitVersions_(all)) eligible = all;
  if (!eligible.length) {
    throw new Error('NO_UNIQUE_CATEGORY_FILE: ' + job.category);
  }
  if (eligible.length > 1 && !bypArchiveExplicitVersions_(eligible)) {
    throw new Error('AMBIGUOUS_FOLDER: ' + eligible.map(function(f) {
      return f.name;
    }).join(' | ').slice(0, 300));
  }
  return eligible.map(function(f) { return bypArchiveGet_(f.id); });
}

function bypArchiveNameCategory_(name) {
  const n = String(name || '').toLowerCase();
  const matches = [];
  if (/(marketing|strategi pemasaran|evaluasi pemasaran|digital marketing)/.test(n)) {
    matches.push('marketing');
  }
  if (/(catalog|katalog|catalogue)/.test(n)) matches.push('catalog');
  if (/(business|bisnis|proposal|inovasi usaha|ide usaha)/.test(n)) {
    matches.push('business');
  }
  return matches.length === 1 ? matches[0] : '';
}

function bypArchiveExplicitVersions_(files) {
  if (files.some(function(f) {
    return !/(?:\brev(?:isi)?[\s._-]*\d+|\bv[\s._-]*\d+|\bversi[\s._-]*\d+)/i
      .test(String(f.name || ''));
  })) return false;
  const stems = files.map(function(f) {
    return String(f.name).toLowerCase()
      .replace(/(?:rev(?:isi)?|versi|v)[\s._-]*\d+/gi, '')
      .replace(/[^a-z0-9]/g, '');
  });
  return stems.every(function(s) { return s === stems[0]; });
}

/** Exact source identity + byte checksum. Google-native: SHA256 of PDF export in memory. */
function bypArchiveFingerprint_(meta) {
  if (meta.md5Checksum) return 'MD5:' + String(meta.md5Checksum).toLowerCase();
  if (meta.sha256Checksum) return 'SHA256:' + String(meta.sha256Checksum).toLowerCase();
  if (String(meta.mimeType).indexOf('application/vnd.google-apps.') === 0) {
    if (['application/vnd.google-apps.document',
      'application/vnd.google-apps.spreadsheet',
      'application/vnd.google-apps.presentation',
      'application/vnd.google-apps.drawing'].indexOf(meta.mimeType) === -1) {
      throw new Error('NATIVE_CONTENT_HASH_UNAVAILABLE: ' + meta.mimeType);
    }
    let blob;
    try {
      // Endpoint export mengembalikan bytes. Apps Script memakai UrlFetchApp
      // agar tidak menerima respons JSON dari Advanced Drive wrapper.
      const endpoint = 'https://www.googleapis.com/drive/v3/files/' +
        encodeURIComponent(meta.id) + '/export?mimeType=application%2Fpdf';
      const response = UrlFetchApp.fetch(endpoint, {
        headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()},
        muteHttpExceptions: true
      });
      if (response.getResponseCode() !== 200) {
        throw new Error('HTTP ' + response.getResponseCode() + ' saat ekspor hash');
      }
      blob = response.getBlob();
    } catch (error) {
      throw new Error('CONTENT_HASH_EXPORT_FAILED: ' + String(error.message || error));
    }
    return 'EXPORT_PDF_SHA256:' + bypArchiveHash_(blob.getBytes());
  }
  throw new Error('NO_CONTENT_CHECKSUM: ' + meta.id);
}

function bypArchiveHash_(bytes) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)
    .map(function(b) {
      return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
    }).join('');
}

function bypArchiveCopyOne_(team, job, source, existing, allowed) {
  bypArchiveRequireBeforeCutoff_();
  if (source.mimeType === 'application/vnd.google-apps.folder' ||
      source.mimeType === 'application/vnd.google-apps.shortcut') {
    throw new Error('INVALID_SOURCE_TYPE');
  }
  const fingerprint = bypArchiveFingerprint_(source);
  const same = existing.find(function(f) {
    const props = f.appProperties || {};
    const matchesTag = props.bypArchiveTeam === team.id &&
      props.bypArchiveCategory === job.category &&
      props.bypArchiveFingerprint === fingerprint;
    const matchesLegacyHash = bypArchiveNameCategory_(f.name) === job.category &&
      ((f.md5Checksum && source.md5Checksum &&
        f.md5Checksum === source.md5Checksum) ||
      (f.sha256Checksum && source.sha256Checksum &&
        f.sha256Checksum === source.sha256Checksum));
    return matchesTag || matchesLegacyHash;
  });
  if (same) {
    if (bypArchiveStatusRank_(job.status) >= 2 &&
        /(?:^|__)DRAFT(?:__|$)/.test(String(same.name || ''))) {
      const newName = String(same.name).replace('DRAFT__', 'SUBMITTED__');
      bypArchiveCheckPermission_(same, allowed);
      Drive.Files.update({name: newName}, same.id, {fields: 'id,name'});
      same.name = newName;
      return {action: 'renamed', file: same};
    }
    return {action: 'duplicate', file: same};
  }
  // File lama tanpa hash/tag yang mirip tidak boleh ditebak sebagai revisi.
  const tag = fingerprint.replace(/[^a-f0-9]/gi, '').slice(-12);
  const prefix = team.id + '__' + job.category.toUpperCase() + '__';
  const status = bypArchiveStatusRank_(job.status) <= 1 ? 'DRAFT__' : 'SUBMITTED__';
  const extra = job.extra ? 'BERKAS_TAMBAHAN__' : '';
  const expected = job.category === 'business'
    ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    : 'application/pdf';
  const wrongFormat = source.mimeType !== expected;
  const marker = wrongFormat ? (job.category === 'business' ? 'PERLU_DOCX__' : 'PERLU_PDF__') : '';
  const when = Utilities.formatDate(new Date(),
    'Asia/Jakarta', 'yyyyMMdd-HHmmss');
  const cleaned = String(source.name || 'Berkas')
    .replace(/[\/\\\r\n]/g, ' ').slice(0, 90);
  const filename = prefix + status + extra + marker + 'REV-' + when +
    '__' + tag + '__' + cleaned;
  const sameName = existing.some(function(f) { return f.name === filename; });
  if (sameName) throw new Error('SAME_NAME_UNVERIFIED: ' + filename);
  // Validasi folder lagi persis sebelum menulis.
  bypArchiveCheckTeamFolder_(bypArchiveGet_(team.folder), team, allowed);
  bypArchiveRequireBeforeCutoff_();
  const created = Drive.Files.copy({
    name: filename,
    parents: [team.folder],
    appProperties: {
      bypArchiveTeam: team.id,
      bypArchiveCategory: job.category,
      bypArchiveSourceId: source.id,
      bypArchiveFingerprint: fingerprint,
      bypArchiveStatus: job.status,
      bypArchiveExtra: job.extra ? '1' : '0'
    }
  }, source.id, {fields: 'id,name,mimeType,parents,md5Checksum,sha256Checksum,appProperties'});
  if (!created || !created.id) throw new Error('COPY_RETURNED_NO_ID');
  let copy;
  try {
    copy = bypArchiveGet_(created.id);
    if (!copy.parents || copy.parents.indexOf(team.folder) === -1) {
      throw new Error('COPY_WRONG_PARENT');
    }
    if (copy.mimeType !== source.mimeType) throw new Error('COPY_MIME_MISMATCH');
    bypArchiveCheckPermission_(copy, allowed);
    if (source.md5Checksum && copy.md5Checksum !== source.md5Checksum) {
      throw new Error('COPY_MD5_MISMATCH');
    }
    if (source.sha256Checksum && copy.sha256Checksum !== source.sha256Checksum) {
      throw new Error('COPY_SHA256_MISMATCH');
    }
    const rereadSource = bypArchiveGet_(source.id);
    if (bypArchiveFingerprint_(rereadSource) !== fingerprint) {
      throw new Error('SOURCE_CHANGED_DURING_COPY');
    }
    if (!source.md5Checksum && !source.sha256Checksum &&
        bypArchiveFingerprint_(copy) !== fingerprint) {
      throw new Error('COPY_CONTENT_HASH_MISMATCH');
    }
  } catch (error) {
    // Hanya salinan BARU yang dibuat modul ini yang ditrashing agar
    // tidak meninggalkan salinan yang tidak lolos pemeriksaan keamanan.
    try {
      Drive.Files.update({trashed: true}, created.id, {fields: 'id,trashed'});
    } catch (cleanupError) {
      throw new Error(String(error.message || error) +
        '; CLEANUP_FAILED: ' + String(cleanupError.message || cleanupError));
    }
    throw error;
  }
  return {action: 'copied', file: copy};
}

function bypArchiveGet_(id) {
  const meta = Drive.Files.get(id, {
    fields: 'id,name,mimeType,parents,driveId,owners(emailAddress),md5Checksum,' +
      'sha256Checksum,modifiedTime,version,trashed,appProperties',
    supportsAllDrives: true
  });
  if (!meta || meta.id !== id) throw new Error('MISSING_METADATA: ' + id);
  return meta;
}

function bypArchiveListChildren_(folderId) {
  const files = [];
  let pageToken;
  do {
    const args = {
      q: "'" + folderId.replace(/'/g, '') + "' in parents and trashed = false",
      pageSize: 1000,
      fields: 'nextPageToken,files(id,name,mimeType,trashed,parents,' +
        'md5Checksum,sha256Checksum,modifiedTime,appProperties)',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true
    };
    if (pageToken) args.pageToken = pageToken;
    const response = Drive.Files.list(args);
    if (!response || !Array.isArray(response.files)) {
      throw new Error('FOLDER_LIST_METADATA_MISSING: ' + folderId);
    }
    Array.prototype.push.apply(files, response.files);
    pageToken = response.nextPageToken;
  } while (pageToken);
  return files;
}

function bypArchiveAllowedEmails_(ss) {
  const sheet = ss.getSheetByName('AppUsers');
  if (!sheet || sheet.getLastRow() < 2) throw new Error('APPUSERS_MISSING');
  const values = sheet.getDataRange().getValues();
  const header = values.shift().map(function(x) { return String(x).toLowerCase(); });
  const e = header.indexOf('email'), r = header.indexOf('role'), s = header.indexOf('status');
  if (e < 0 || r < 0 || s < 0) throw new Error('APPUSERS_SCHEMA_INVALID');
  const allowed = {};
  allowed[BYP_ARCHIVE_CONFIG.ownerEmail] = true;
  values.forEach(function(row) {
    const email = String(row[e] || '').trim().toLowerCase();
    const role = String(row[r] || '').trim().toLowerCase();
    const status = String(row[s] || '').trim().toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
        status === 'active' &&
        ['super_admin', 'admin', 'admin_panitia', 'juri'].indexOf(role) !== -1) {
      allowed[email] = true;
    }
  });
  return allowed;
}

function bypArchiveCheckTeamFolder_(folder, team, allowed) {
  if (folder.id !== team.folder ||
      folder.mimeType !== 'application/vnd.google-apps.folder' ||
      !Array.isArray(folder.parents) ||
      folder.parents.length !== 1 ||
      folder.parents[0] !== BYP_ARCHIVE_CONFIG.rootId) {
    throw new Error('TEAM_FOLDER_ID_OR_PARENT_MISMATCH: ' + team.id);
  }
  const title = String(folder.name || '').toUpperCase();
  if (title.indexOf(team.name) < 0) {
    throw new Error('TEAM_FOLDER_NAME_MISMATCH: ' + team.id + ' / ' + title);
  }
  bypArchiveCheckPermission_(folder, allowed);
}

function bypArchiveCheckPermission_(meta, allowed) {
  if (!meta || !meta.id || !meta.mimeType) {
    throw new Error('PERMISSION_METADATA_UNAVAILABLE');
  }
  // Fail closed bila ini merupakan Shared Drive: izin tidak cukup dibuktikan
  // dari permission langsung saja.
  if (meta.driveId) throw new Error('SHARED_DRIVE_NOT_SUPPORTED');
  if (Array.isArray(meta.owners) && meta.owners.length) {
    const ownerOk = meta.owners.every(function(o) {
      return allowed[String(o.emailAddress || '').toLowerCase()] === true;
    });
    if (!ownerOk) throw new Error('UNVERIFIED_OWNER: ' + meta.id);
  }
  const permissions = [];
  let next;
  do {
    const args = {
      pageSize: 100,
      fields: 'nextPageToken,permissions(id,type,role,emailAddress,domain,' +
        'allowFileDiscovery,deleted)',
      supportsAllDrives: true
    };
    if (next) args.pageToken = next;
    const page = Drive.Permissions.list(meta.id, args);
    if (!page || !Array.isArray(page.permissions)) {
      throw new Error('PERMISSION_LIST_UNAVAILABLE: ' + meta.id);
    }
    Array.prototype.push.apply(permissions, page.permissions);
    next = page.nextPageToken;
  } while (next);
  if (!permissions.length) {
    throw new Error('PERMISSION_LIST_EMPTY: ' + meta.id);
  }
  permissions.forEach(function(p) {
    if (p.deleted) throw new Error('DELETED_PERMISSION_UNVERIFIED: ' + meta.id);
    if (p.type !== 'user') {
      throw new Error('BROAD_ACCESS_' + String(p.type || 'unknown').toUpperCase() +
        ': ' + meta.id);
    }
    const email = String(p.emailAddress || '').toLowerCase().trim();
    if (!email || !allowed[email]) {
      throw new Error('UNVERIFIED_NAMED_USER: ' + (email || 'NO_EMAIL') +
        ' on ' + meta.id);
    }
  });
  return true;
}

function bypArchiveRequireBeforeCutoff_() {
  if (Date.now() >= Date.parse(BYP_ARCHIVE_CONFIG.cutoff)) {
    throw new Error('ARCHIVE_CUTOFF_REACHED');
  }
}

function bypArchiveHandler_(name) {
  return ['archiveSyncTick', 'archiveSyncDeadlineStop'].indexOf(name) !== -1;
}

function bypArchiveDeleteTriggers_() {
  let removed = 0;
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (bypArchiveHandler_(t.getHandlerFunction())) {
      ScriptApp.deleteTrigger(t);
      removed++;
    }
  });
  return removed;
}

function bypArchiveBlock_(result, team, category, detail) {
  if (result.blocked.length < 80) {
    result.blocked.push({
      team: team, category: category, detail: String(detail).slice(0, 320)
    });
  }
}
