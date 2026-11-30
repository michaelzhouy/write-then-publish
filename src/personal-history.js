// The previous personal edition kept original images in its own IndexedDB.
// Keep both the original store and the previous localStorage keys available for recovery.
async function openLegacyImages() {
  const name = "writeThenPublishImages.v1";
  if (indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === name)) return null;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readLegacyImage(db, reference) {
  if (isLegacySiteImage(reference)) {
    const cached = await globalThis.caches?.match(new URL(reference, document.baseURI));
    if (!cached?.ok) return null;
    const blob = await cached.blob();
    return blob.type.startsWith("image/") ? readFileAsDataURL(blob) : null;
  }
  if (!reference.startsWith("idb:")) return null;
  if (!db?.objectStoreNames.contains("images")) return null;
  return new Promise((resolve, reject) => {
    const request = db.transaction("images").objectStore("images").get(reference.slice(4));
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

function isLegacySiteImage(src) {
  return typeof src === "string" && /^recovered\/assets\/[\w.-]+$/.test(src);
}

async function mergePersonalHistory(archive, readOriginal) {
  const key = scopedStorageKey(PROJECTS_STORAGE_KEY, "local");
  const merge = async () => {
    const existing = JSON.parse(localStorage.getItem(key) || '{"projects": []}');
    const byId = new Map(existing.projects.map(project => [project.id, project]));
    let added = 0;
    let missing = 0;
    for (const source of archive.projects) {
      if (!/^project_[a-zA-Z0-9_-]+$/.test(source.id) || typeof source.data?.content !== "string") {
        throw new Error("历史包中有无法识别的草稿。");
      }
      const previous = byId.get(source.id);
      const project = structuredClone(previous || source);
      const data = project.data;
      if (data.avatar?.startsWith("idb:") || data.legacyAvatar) {
        const ref = data.legacyAvatar || data.avatar;
        const avatar = await readOriginal(ref);
        data.avatar = avatar || "assets/profile-avatar.jpg";
        if (avatar) delete data.legacyAvatar;
        else data.legacyAvatar = ref;
      }
      for (const [id, image] of Object.entries(data.images || {})) {
        if (!image || typeof image !== "object") continue;
        if (!image.src && image.srcKey && !image.legacyAsset) {
          if (await readImageSource(image.srcKey)) continue;
          image.src = source.data.images?.[id]?.src || "";
          delete image.srcKey;
        }
        const legacy = image.src?.startsWith("idb:") || isLegacySiteImage(image.src);
        const ref = image.legacyAsset || (legacy && image.src);
        const src = ref ? await readOriginal(ref) : image.src;
        if (!src && ref) {
          image.src = "";
          delete image.srcKey;
          image.legacyAsset = ref;
          missing++;
        } else if (typeof src === "string" && src.startsWith("data:image/")) {
          const srcKey = imageSourceKey(project.id, id);
          await writeImageSource(srcKey, src);
          image.srcKey = srcKey;
          image.src = "";
          delete image.legacyAsset;
        }
      }
      if (!previous) added++;
      byId.set(project.id, project);
    }
    const projects = [...byId.values()].sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
    const activeId = byId.has(existing.activeId) ? existing.activeId :
      byId.has(archive.activeId) ? archive.activeId : projects[0]?.id;
    localStorage.setItem(key, JSON.stringify({ activeId, projects }));
    return { added, missing, total: projects.length };
  };
  return navigator.locks ? navigator.locks.request(key + ".import", merge) : merge();
}

async function migratePersonalHistory() {
  const marker = "writeThenPublishPersonalHistoryMigrated.v2";
  if (localStorage.getItem(marker)) return;
  let source = JSON.parse(localStorage.getItem(PROJECTS_STORAGE_KEY) || "null");
  if (!source) {
    const draft = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (draft?.content != null) {
      const project = { ...createProject(draft), id: "project_legacy_current", data: draft };
      source = { activeId: project.id, projects: [project] };
    }
  }
  if (source?.projects?.length) {
    const db = await openLegacyImages();
    try { await mergePersonalHistory(source, ref => readLegacyImage(db, ref)); }
    finally { db?.close(); }
  }
  localStorage.setItem(marker, "1");
}

async function inspectPersonalHistory(zip) {
  const archive = JSON.parse(await zip.file("personal-history.json").async("string"));
  if (archive.format !== "write-then-publish-personal-history" || archive.version !== 1
      || !Array.isArray(archive.projects) || !archive.projects.length || archive.projects.length > 200
      || !archive.media || typeof archive.media !== "object") throw new Error("历史备份格式无效。");
  for (const info of Object.values(archive.media)) {
    if (!/^media\/[a-f0-9]{64}$/.test(info.path) || !/^image\/[\w.+-]+$/.test(info.type)
        || !Number.isSafeInteger(info.size) || info.size < 1 || !zip.file(info.path)) throw new Error("历史包缺少素材。");
  }
  const readOriginal = async ref => {
    const info = archive.media[ref];
    if (!info) return null;
    const bytes = await zip.file(info.path).async("uint8array");
    if (bytes.length !== info.size) throw new Error("备份中的图片不完整。");
    return readFileAsDataURL(new Blob([bytes], { type: info.type }));
  };
  return { history: archive, readOriginal };
}
