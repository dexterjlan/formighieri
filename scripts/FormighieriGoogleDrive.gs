/**
 * Google Drive API — upload pela conta formighieri.notificacoes.
 *
 * O navegador não lê a resposta do Web App (CORS/redirect). O FGP envia POST
 * opaco (igual e-mail/calendário) e espera o Apps Script gravar em DriveFile.
 *
 * Ações:
 * - drive_upload  — arquivo até 8 MB (um POST, DriveApp.createFile)
 * - drive_start   — abre sessão resumível (Drive API) para arquivos maiores
 * - drive_chunk   — fatia da Drive API (PUT Content-Range)
 *
 * Cole no projeto "Notificacoes" e republicar: Nova versão, Executar como: Eu.
 *
 * Pasta prod: FGP / {pedido} / {projeto} / {detalhamento|revisao|requisicao}
 * Descritivo:  FGP / {pedido} / descritivo (por pedido, sem pasta de projeto)
 * Pasta dev:  FGP-DEV / ...
 * Detalhamento: PDF/ZIP/RAR. Descritivo: só PDF. Requisição, revisão, vistoria: imagem.
 * Coleta/abastecimento expedição: imagem em FGP / Rotas / {id rota} / Parada N (sem pasta de pedido).
 */

var FGP_DRIVE_ROOT_FOLDER_NAME = 'FGP';
var FGP_DRIVE_ROOT_FOLDER_NAME_DEV = 'FGP-DEV';
var FGP_DRIVE_MAX_FILE_BYTES = 100 * 1024 * 1024;
var FGP_DRIVE_DIRECT_MAX_BYTES = 8 * 1024 * 1024;
var FGP_DRIVE_UPLOAD_CACHE_TTL = 3600;

var FGP_DRIVE_FOLDER_KIND = {
  detailing: 'detalhamento',
  revision: 'revisao',
  request: 'requisicao',
  descriptive: 'descritivo',
  thirdparty: 'terceiros',
  model3d: '3d',
  implementationlist: 'Listas',
  assistancequote: 'orcamento',
  externalassemblyinspection: 'vistoria',
  externalassemblyinspectionresponse: 'vistoria',
  expeditionpickup: 'coleta',
  expeditionfueling: 'abastecimento',
  projectappliance: 'eletros'
};

function handleDrivePostRequest_(body) {
  if (!body || body.secret !== getNotificationScriptSecret_()) {
    return jsonResponse_({ ok: false, error: 'Unauthorized' });
  }

  var action = String(body.action || '');
  if (action === 'drive_upload') {
    return jsonResponse_(uploadDriveFileSimple_(body));
  }
  if (action === 'drive_start') {
    return jsonResponse_(startDriveResumable_(body));
  }
  if (action === 'drive_chunk') {
    return jsonResponse_(uploadDriveChunk_(body));
  }
  if (action === 'drive_delete') {
    return jsonResponse_(deleteDriveFile_(body));
  }
  return jsonResponse_({ ok: false, error: 'Ação Drive inválida' });
}

function handleDriveGetRequest_(e) {
  var params = (e && e.parameter) || {};
  var action = String(params.action || '');
  if (action === 'drive_model') {
    return streamDriveModelBlob_(params);
  }
  return jsonResponse_({ ok: false, error: 'Use POST drive_upload / drive_start / drive_chunk.' });
}

/**
 * GET ?action=drive_model&secret=...&driveFileId=...
 * Stream GLB/GLTF para o model-viewer (evita CORS / página HTML do Drive).
 */
function streamDriveModelBlob_(params) {
  if (String(params.secret || '') !== getNotificationScriptSecret_()) {
    return jsonResponse_({ ok: false, error: 'Unauthorized' });
  }
  var driveFileId = String(params.driveFileId || '').trim();
  if (!driveFileId) {
    return jsonResponse_({ ok: false, error: 'driveFileId obrigatório' });
  }
  try {
    var file = DriveApp.getFileById(driveFileId);
    var blob = file.getBlob();
    var lower = String(file.getName() || '').toLowerCase();
    if (/\.glb$/.test(lower)) {
      blob = blob.setContentType('model/gltf-binary');
    } else if (/\.gltf$/.test(lower)) {
      blob = blob.setContentType('model/gltf+json');
    }
    return blob;
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function isImageDriveFolderKind_(folderKind) {
  return folderKind === 'request'
    || folderKind === 'revision'
    || folderKind === 'externalassemblyinspection'
    || folderKind === 'externalassemblyinspectionresponse'
    || folderKind === 'expeditionpickup'
    || folderKind === 'expeditionfueling';
}

function isExpeditionRouteDriveFolderKind_(folderKind) {
  var kind = normalizeDriveFolderKind_(folderKind);
  return kind === 'expeditionpickup' || kind === 'expeditionfueling';
}

function maxDriveUploadBytesForFolderKind_(folderKind) {
  if (folderKind === 'request') return 10 * 1024 * 1024;
  if (folderKind === 'revision'
    || folderKind === 'externalassemblyinspection'
    || folderKind === 'externalassemblyinspectionresponse'
    || folderKind === 'expeditionpickup'
    || folderKind === 'expeditionfueling') {
    return 2 * 1024 * 1024;
  }
  return FGP_DRIVE_MAX_FILE_BYTES;
}

function isOrderLevelDriveFolderKind_(folderKind) {
  return normalizeDriveFolderKind_(folderKind) === 'descriptive';
}

function isAllowedDriveUploadFileName_(fileName, folderKind) {
  var lower = String(fileName || '').toLowerCase();
  var kind = normalizeDriveFolderKind_(folderKind);
  if (kind === 'descriptive') {
    return /\.pdf$/.test(lower);
  }
  if (isExpeditionRouteDriveFolderKind_(kind) || isImageDriveFolderKind_(kind)) {
    return /\.(jpe?g|png|webp|gif|heic|heif)$/.test(lower);
  }
  if (kind === 'model3d') {
    return /\.(glb|gltf)$/.test(lower);
  }
  if (kind === 'thirdparty') {
    return /\.pdf$/.test(lower);
  }
  return /\.pdf$/.test(lower) || /\.zip$/.test(lower) || /\.rar$/.test(lower);
}

function mimeTypeForDriveUpload_(fileName, mimeType) {
  var lower = String(fileName || '').toLowerCase();
  if (/\.pdf$/.test(lower)) return 'application/pdf';
  if (/\.zip$/.test(lower)) return 'application/zip';
  if (/\.rar$/.test(lower)) return 'application/vnd.rar';
  if (/\.png$/.test(lower)) return 'image/png';
  if (/\.webp$/.test(lower)) return 'image/webp';
  if (/\.gif$/.test(lower)) return 'image/gif';
  if (/\.heic$/.test(lower)) return 'image/heic';
  if (/\.heif$/.test(lower)) return 'image/heif';
  if (/\.jpe?g$/.test(lower)) return 'image/jpeg';
  if (/\.glb$/.test(lower)) return 'model/gltf-binary';
  if (/\.gltf$/.test(lower)) return 'model/gltf+json';
  return String(mimeType || 'application/octet-stream');
}

function sanitizeDriveFolderName_(name) {
  var value = String(name || '').trim() || 'sem-nome';
  value = value.replace(/[\\/:*?"<>|]/g, '-');
  value = value.replace(/\s+/g, ' ');
  if (value.length > 120) value = value.substring(0, 120);
  return value;
}

function normalizeDriveFolderKind_(folderKind) {
  var kind = String(folderKind || 'detailing').trim().toLowerCase();
  if (kind === 'expeditionfueling' || kind === 'expeditionpickup') return kind;
  if (FGP_DRIVE_FOLDER_KIND[kind]) return kind;
  return 'detailing';
}

function folderKindToFolderName_(folderKind) {
  var kind = normalizeDriveFolderKind_(folderKind);
  return FGP_DRIVE_FOLDER_KIND[kind] || kind;
}

function getOrCreateChildFolder_(parent, name) {
  var folderName = sanitizeDriveFolderName_(name);
  var iterator = parent.getFoldersByName(folderName);
  if (iterator.hasNext()) return iterator.next();
  return parent.createFolder(folderName);
}

function getDriveRootFolderName_(environment) {
  var env = String(environment || 'prod').toLowerCase();
  return env === 'dev' ? FGP_DRIVE_ROOT_FOLDER_NAME_DEV : FGP_DRIVE_ROOT_FOLDER_NAME;
}

function getOrCreateDriveRootFolder_(environment) {
  var rootName = getDriveRootFolderName_(environment);
  var iterator = DriveApp.getRootFolder().getFoldersByName(rootName);
  if (iterator.hasNext()) return iterator.next();
  return DriveApp.getRootFolder().createFolder(rootName);
}

function getDriveFolder_(folderKind, orderCode, projectName, environment) {
  var kind = normalizeDriveFolderKind_(folderKind);
  var root = getOrCreateDriveRootFolder_(environment);
  if (isExpeditionRouteDriveFolderKind_(kind)) {
    var rotasFolder = getOrCreateChildFolder_(root, 'Rotas');
    var routeFolder = getOrCreateChildFolder_(rotasFolder, sanitizeDriveFolderName_(orderCode || 'rota'));
    return getOrCreateChildFolder_(routeFolder, sanitizeDriveFolderName_(projectName || 'Parada'));
  }
  var orderFolder = getOrCreateChildFolder_(root, orderCode);
  if (isOrderLevelDriveFolderKind_(kind)) {
    return getOrCreateChildFolder_(orderFolder, folderKindToFolderName_(kind));
  }
  var projectFolder = getOrCreateChildFolder_(orderFolder, projectName);
  return getOrCreateChildFolder_(projectFolder, folderKindToFolderName_(kind));
}

function buildDrivePath_(folderKind, orderCode, projectName, environment) {
  var kind = normalizeDriveFolderKind_(folderKind);
  var parts = [
    getDriveRootFolderName_(environment),
    sanitizeDriveFolderName_(orderCode)
  ];
  if (isExpeditionRouteDriveFolderKind_(kind)) {
    parts = [
      getDriveRootFolderName_(environment),
      'Rotas',
      sanitizeDriveFolderName_(orderCode || 'rota'),
      sanitizeDriveFolderName_(projectName || 'Parada')
    ];
    return parts.join(' / ');
  }
  if (!isOrderLevelDriveFolderKind_(kind)) {
    parts.push(sanitizeDriveFolderName_(projectName));
  }
  parts.push(folderKindToFolderName_(kind));
  return parts.join(' / ');
}

function getResponseHeader_(response, name) {
  var headers = response.getHeaders();
  var want = String(name).toLowerCase();
  for (var key in headers) {
    if (String(key).toLowerCase() === want) {
      var value = headers[key];
      if (Object.prototype.toString.call(value) === '[object Array]') {
        return value.length ? String(value[0]) : '';
      }
      return String(value || '');
    }
  }
  return '';
}

function supabaseDriveHeaders_(config, extra) {
  var headers = {
    apikey: config.key,
    Authorization: 'Bearer ' + config.key,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal'
  };
  if (extra) {
    for (var key in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, key)) headers[key] = extra[key];
    }
  }
  return headers;
}

function getDriveSupabaseConfig_(body) {
  if (typeof getSupabaseConfig_ !== 'function') return null;
  return getSupabaseConfig_(body && body.environment);
}

function patchDriveFileRow_(config, driveFileRowId, payload) {
  if (!config || !driveFileRowId) return;
  var response = UrlFetchApp.fetch(
    config.url + '/rest/v1/DriveFile?id=eq.' + encodeURIComponent(String(driveFileRowId)),
    {
      method: 'patch',
      headers: supabaseDriveHeaders_(config),
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    }
  );
  var status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw new Error('Supabase PATCH DriveFile HTTP ' + status + ': ' + (response.getContentText() || ''));
  }
}

function patchDriveFileError_(config, driveFileRowId, err) {
  try {
    patchDriveFileRow_(config, driveFileRowId, {
      ingestStatus: 'error',
      ingestError: String(err).substring(0, 500),
      updatedAt: new Date().toISOString()
    });
  } catch (ignored) {}
}

function patchDriveFileReady_(config, driveFileRowId, driveFileId, folderId, folderPath) {
  patchDriveFileRow_(config, driveFileRowId, {
    driveFileId: String(driveFileId),
    driveFolderId: String(folderId || ''),
    url: 'https://drive.google.com/uc?export=download&id=' + driveFileId + '&confirm=t',
    folderPath: folderPath || null,
    ingestStatus: 'ready',
    ingestError: null,
    updatedAt: new Date().toISOString()
  });
}

function driveUploadCacheKey_(uploadId) {
  return 'fgp-drive-up-' + String(uploadId || '');
}

function putDriveUploadSession_(uploadId, data) {
  CacheService.getScriptCache().put(
    driveUploadCacheKey_(uploadId),
    JSON.stringify(data),
    FGP_DRIVE_UPLOAD_CACHE_TTL
  );
}

function getDriveUploadSession_(uploadId) {
  var raw = CacheService.getScriptCache().get(driveUploadCacheKey_(uploadId));
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

function removeDriveUploadSession_(uploadId) {
  CacheService.getScriptCache().remove(driveUploadCacheKey_(uploadId));
}

function startDriveResumableUpload_(token, folderId, fileName, mimeType, fileSize) {
  var response = UrlFetchApp.fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true',
    {
      method: 'post',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(fileSize)
      },
      payload: JSON.stringify({
        name: fileName,
        parents: [folderId]
      }),
      muteHttpExceptions: true
    }
  );
  var status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw new Error('Drive session HTTP ' + status + ': ' + (response.getContentText() || ''));
  }
  var location = getResponseHeader_(response, 'Location');
  if (!location) throw new Error('Drive não devolveu a URL de upload resumível');
  return location;
}

function uploadDriveResumableChunk_(token, sessionUri, bytes, start, total) {
  var end = start + bytes.length - 1;
  var response = UrlFetchApp.fetch(sessionUri, {
    method: 'put',
    contentType: 'application/octet-stream',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Range': 'bytes ' + start + '-' + end + '/' + total
    },
    payload: Utilities.newBlob(bytes),
    muteHttpExceptions: true
  });
  var status = response.getResponseCode();
  if (status === 200 || status === 201) {
    try {
      return JSON.parse(response.getContentText() || '{}');
    } catch (err) {
      return {};
    }
  }
  if (status === 308) return null;
  throw new Error('Drive chunk HTTP ' + status + ': ' + (response.getContentText() || ''));
}

function trashDriveFilesByNameExcept_(folder, fileName, keepDriveFileId) {
  var existing = folder.getFilesByName(fileName);
  var keepId = String(keepDriveFileId || '');
  while (existing.hasNext()) {
    try {
      var file = existing.next();
      if (String(file.getId()) !== keepId) file.setTrashed(true);
    } catch (err) {}
  }
}

function trashDriveFilesByName_(folder, fileName) {
  trashDriveFilesByNameExcept_(folder, fileName, '');
}

function applyDriveFileSharing_(driveFileId) {
  try {
    DriveApp.getFileById(driveFileId).setSharing(
      DriveApp.Access.ANYONE_WITH_LINK,
      DriveApp.Permission.VIEW
    );
  } catch (err) {}
}

function formatDriveHistoryStamp_(date) {
  var d = date || new Date();
  var pad = function(n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear()
    + pad(d.getMonth() + 1)
    + pad(d.getDate())
    + '-'
    + pad(d.getHours())
    + pad(d.getMinutes())
    + pad(d.getSeconds());
}

function buildArchivedDriveFileName_(originalName) {
  var name = String(originalName || 'arquivo').trim() || 'arquivo';
  var dot = name.lastIndexOf('.');
  var base = dot > 0 ? name.substring(0, dot) : name;
  var ext = dot > 0 ? name.substring(dot) : '';
  var suffix = '__historico__' + formatDriveHistoryStamp_(new Date());
  var maxBase = Math.max(1, 240 - suffix.length - ext.length);
  if (base.length > maxBase) base = base.substring(0, maxBase);
  return base + suffix + ext;
}

function ensureUniqueDriveFileNameInFolder_(folder, desiredName, excludeFileId) {
  var name = String(desiredName || 'arquivo');
  var attempt = 0;
  var exclude = String(excludeFileId || '');
  while (attempt < 50) {
    var iter = folder.getFilesByName(name);
    var conflict = false;
    while (iter.hasNext()) {
      var f = iter.next();
      if (String(f.getId()) !== exclude) {
        conflict = true;
        break;
      }
    }
    if (!conflict) return name;
    attempt++;
    var dot = name.lastIndexOf('.');
    if (dot > 0) {
      name = name.substring(0, dot) + '__' + attempt + name.substring(dot);
    } else {
      name = name + '__' + attempt;
    }
  }
  return desiredName + '__' + Utilities.getUuid();
}

/** Renomeia a versão anterior (não envia à lixeira) para manter histórico na mesma pasta. */
function archivePreviousDriveFile_(previousDriveFileId, keepDriveFileId) {
  var previousId = String(previousDriveFileId || '').trim();
  var keepId = String(keepDriveFileId || '').trim();
  if (!previousId || (keepId && previousId === keepId)) return;
  try {
    var file = DriveApp.getFileById(previousId);
    var archivedName = buildArchivedDriveFileName_(file.getName());
    var parents = file.getParents();
    if (parents.hasNext()) {
      var folder = parents.next();
      archivedName = ensureUniqueDriveFileNameInFolder_(folder, archivedName, previousId);
    }
    file.setName(archivedName);
    applyDriveFileSharing_(previousId);
  } catch (err) {}
}

function deleteDriveFile_(body) {
  if (!body || body.secret !== getNotificationScriptSecret_()) {
    return { ok: false, error: 'Unauthorized' };
  }
  var driveFileId = String(body.driveFileId || '').trim();
  if (!driveFileId) return { ok: false, error: 'driveFileId ausente' };
  try {
    DriveApp.getFileById(driveFileId).setTrashed(true);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function resolveDriveUploadContext_(body) {
  var fileName = String(body.fileName || '').replace(/[\\/:*?"<>|]/g, '-').trim();
  var orderCode = String(body.orderCode || '').trim();
  var fileSize = Number(body.fileSizeBytes || 0);
  var folderKind = normalizeDriveFolderKind_(body.folderKind);
  var isRoutePhoto = isExpeditionRouteDriveFolderKind_(folderKind);
  var projectName = '';
  if (isRoutePhoto) {
    orderCode = String(body.expeditionRouteId || body.routeId || body.orderCode || '').trim();
    if (!orderCode) throw new Error('ID da rota é obrigatório');
    projectName = String(body.expeditionStopLabel || body.projectName || '').trim();
    if (!projectName) throw new Error('Parada é obrigatória');
  } else {
    if (!orderCode) throw new Error('Pedido é obrigatório');
    projectName = String(body.projectName || '').trim();
  }
  if (!fileName || !isAllowedDriveUploadFileName_(fileName, folderKind)) {
    throw new Error(folderKind === 'descriptive'
      ? 'Envie apenas PDF'
      : (folderKind === 'model3d'
        ? 'Envie apenas GLB ou GLTF'
        : (isExpeditionRouteDriveFolderKind_(folderKind) || isImageDriveFolderKind_(folderKind)
          ? 'Envie apenas uma imagem (JPEG, PNG, WebP, GIF ou HEIC)'
          : 'Envie apenas PDF, ZIP ou RAR')));
  }
  var maxBytes = maxDriveUploadBytesForFolderKind_(folderKind);
  if (fileSize <= 0 || fileSize > maxBytes) {
    throw new Error(folderKind === 'request'
      ? 'A imagem deve ter no máximo 10 MB'
      : (folderKind === 'revision'
        || folderKind === 'externalassemblyinspection'
        || folderKind === 'externalassemblyinspectionresponse'
        || folderKind === 'expeditionpickup'
        || folderKind === 'expeditionfueling'
        ? 'A imagem deve ter no máximo 2 MB'
        : 'Arquivo passa de 100 MB ou está vazio'));
  }
  if (!isOrderLevelDriveFolderKind_(folderKind) && !isRoutePhoto && !projectName) {
    throw new Error('Nome do projeto é obrigatório');
  }
  return {
    folderKind: folderKind,
    orderCode: orderCode,
    projectName: projectName,
    fileName: fileName,
    fileSize: fileSize,
    mimeType: mimeTypeForDriveUpload_(fileName, body.mimeType),
    driveFileRowId: Number(body.driveFileRowId || 0),
    previousDriveFileId: String(body.previousDriveFileId || '').trim(),
    environment: String(body.environment || 'prod').toLowerCase()
  };
}

function uploadDriveFileSimple_(body) {
  var config = getDriveSupabaseConfig_(body);
  var driveFileRowId = Number(body.driveFileRowId || 0);
  try {
    var ctx = resolveDriveUploadContext_(body);
    if (!ctx.driveFileRowId) throw new Error('driveFileRowId ausente');
    if (!config) throw new Error('Supabase não configurado no Apps Script (SUPABASE_URL_DEV/PROD).');

    var contentBase64 = String(body.contentBase64 || '').replace(/^data:[^;]+;base64,/, '');
    if (!contentBase64) throw new Error('Arquivo inválido');

    var bytes = Utilities.base64Decode(contentBase64);
    if (bytes.length > FGP_DRIVE_DIRECT_MAX_BYTES) {
      throw new Error('Arquivo grande demais para envio direto');
    }

    var folder = getDriveFolder_(ctx.folderKind, ctx.orderCode, ctx.projectName, ctx.environment);
    var folderPath = buildDrivePath_(ctx.folderKind, ctx.orderCode, ctx.projectName, ctx.environment);
    trashDriveFilesByNameExcept_(folder, ctx.fileName, ctx.previousDriveFileId);

    var blob = Utilities.newBlob(bytes, ctx.mimeType, ctx.fileName);
    var file = folder.createFile(blob);
    var driveFileId = String(file.getId());
    applyDriveFileSharing_(driveFileId);
    archivePreviousDriveFile_(ctx.previousDriveFileId, driveFileId);
    patchDriveFileReady_(config, ctx.driveFileRowId, driveFileId, folder.getId(), folderPath);
    return { ok: true, driveFileId: driveFileId, path: folderPath };
  } catch (err) {
    patchDriveFileError_(config, driveFileRowId, err);
    return { ok: false, error: String(err) };
  }
}

function startDriveResumable_(body) {
  var config = getDriveSupabaseConfig_(body);
  var driveFileRowId = Number(body.driveFileRowId || 0);
  try {
    var ctx = resolveDriveUploadContext_(body);
    if (!ctx.driveFileRowId) throw new Error('driveFileRowId ausente');
    if (!config) throw new Error('Supabase não configurado no Apps Script (SUPABASE_URL_DEV/PROD).');

    var uploadId = String(body.uploadId || '').trim();
    if (!uploadId) throw new Error('uploadId ausente');

    var folder = getDriveFolder_(ctx.folderKind, ctx.orderCode, ctx.projectName, ctx.environment);
    trashDriveFilesByNameExcept_(folder, ctx.fileName, ctx.previousDriveFileId);

    var token = ScriptApp.getOAuthToken();
    var sessionUri = startDriveResumableUpload_(
      token,
      String(folder.getId()),
      ctx.fileName,
      ctx.mimeType,
      ctx.fileSize
    );

    putDriveUploadSession_(uploadId, {
      sessionUri: sessionUri,
      folderId: String(folder.getId()),
      folderPath: buildDrivePath_(ctx.folderKind, ctx.orderCode, ctx.projectName, ctx.environment),
      fileName: ctx.fileName,
      mimeType: ctx.mimeType,
      fileSize: ctx.fileSize,
      driveFileRowId: ctx.driveFileRowId,
      previousDriveFileId: ctx.previousDriveFileId,
      offset: 0
    });

    patchDriveFileRow_(config, ctx.driveFileRowId, {
      ingestStatus: 'pending',
      ingestError: 'session:ready',
      folderPath: buildDrivePath_(ctx.folderKind, ctx.orderCode, ctx.projectName, ctx.environment),
      driveFolderId: String(folder.getId()),
      updatedAt: new Date().toISOString()
    });

    return { ok: true, uploadId: uploadId };
  } catch (err) {
    patchDriveFileError_(config, driveFileRowId, err);
    return { ok: false, error: String(err) };
  }
}

function uploadDriveChunk_(body) {
  var config = getDriveSupabaseConfig_(body);
  var uploadId = String(body.uploadId || '');
  var session = getDriveUploadSession_(uploadId);
  var driveFileRowId = session && session.driveFileRowId
    ? session.driveFileRowId
    : Number(body.driveFileRowId || 0);

  try {
    if (!session) throw new Error('Sessão de upload expirada. Envie o arquivo de novo.');
    if (!config) throw new Error('Supabase não configurado no Apps Script (SUPABASE_URL_DEV/PROD).');

    var start = Number(body.start || 0);
    if (start !== Number(session.offset || 0)) {
      throw new Error('Chunk fora de ordem (esperado ' + session.offset + ')');
    }

    var contentBase64 = String(body.contentBase64 || '').replace(/^data:[^;]+;base64,/, '');
    if (!contentBase64) throw new Error('Chunk vazio');

    var bytes = Utilities.base64Decode(contentBase64);
    var token = ScriptApp.getOAuthToken();
    var created = uploadDriveResumableChunk_(
      token,
      session.sessionUri,
      bytes,
      start,
      session.fileSize
    );

    session.offset = start + bytes.length;
    if (created && created.id) {
      var driveFileId = String(created.id);
      applyDriveFileSharing_(driveFileId);
      archivePreviousDriveFile_(session.previousDriveFileId, driveFileId);
      trashDriveFilesByNameExcept_(
        DriveApp.getFolderById(session.folderId),
        session.fileName,
        driveFileId
      );
      removeDriveUploadSession_(uploadId);
      patchDriveFileReady_(config, session.driveFileRowId, driveFileId, session.folderId, session.folderPath);
      return { ok: true, done: true, driveFileId: driveFileId };
    }

    if (session.offset >= session.fileSize) {
      throw new Error('Drive não devolveu o id do arquivo');
    }

    putDriveUploadSession_(uploadId, session);
    patchDriveFileRow_(config, session.driveFileRowId, {
      ingestStatus: 'pending',
      ingestError: 'uploading:' + session.offset,
      updatedAt: new Date().toISOString()
    });
    return { ok: true, done: false, offset: session.offset };
  } catch (err) {
    patchDriveFileError_(config, driveFileRowId, err);
    return { ok: false, error: String(err) };
  }
}

/**
 * Teste no editor: Executar → testarDriveDetalhamento.
 */
function testarDriveDetalhamento() {
  var folder = getDriveFolder_('detailing', 'TESTE-PEDIDO', 'Projeto Teste', 'dev');
  Logger.log(folder.getUrl());
  return folder.getUrl();
}
