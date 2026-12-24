/**
 * Hàm thuần cho admin (không DOM, không mạng) — dùng chung trình duyệt và test Node.
 * Trình duyệt: window.MintAdminPure. Node: require("./js/admin-pure.js").
 * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, sửa lỗi loại 1)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module && module.exports) module.exports = api;
  if (root) root.MintAdminPure = api;
})(typeof window !== "undefined" ? window : null, function () {
  /**
   * Khối chữ bài viết: file lưu luôn kết thúc bằng một "\n" (Lưu tự thêm).
   * Lúc nạp vào ô sửa bỏ đúng một "\n" cuối để Lưu lại không dài thêm dòng trống.
   */
  function stripOneTrailingNewline(text) {
    const s = String(text ?? "");
    if (s.endsWith("\r\n")) return s.slice(0, -2);
    if (s.endsWith("\n")) return s.slice(0, -1);
    return s;
  }

  /** JPEG theo byte đầu FF D8 FF (không tin đuôi file). */
  function isJpegBytes(bytes) {
    const b = toBytes(bytes);
    return Boolean(b && b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff);
  }

  function toBytes(input) {
    if (!input) return null;
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    return null;
  }

  /**
   * Ngày chụp trong EXIF của JPEG: DateTimeOriginal (0x9003), không có thì
   * DateTimeDigitized (0x9004), rồi DateTime IFD0 (0x0132).
   * Trả { year, month, day } hoặc null. Không bao giờ ném lỗi (EXIF hỏng → null).
   */
  function exifDateFromJpeg(input) {
    try {
      const b = toBytes(input);
      if (!isJpegBytes(b)) return null;
      const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
      const len = b.length;
      let offset = 2;
      while (offset + 4 <= len) {
        if (b[offset] !== 0xff) return null;
        const marker = b[offset + 1];
        if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
          offset += 2;
          continue;
        }
        if (marker === 0xda || marker === 0xd9) return null;
        const size = view.getUint16(offset + 2);
        if (size < 2) return null;
        if (marker === 0xe1) {
          const found = exifDateInApp1(view, offset + 4, Math.min(len, offset + 2 + size));
          if (found) return found;
        }
        offset += 2 + size;
      }
      return null;
    } catch (error) {
      return null;
    }
  }

  function exifDateInApp1(view, start, end) {
    if (start + 14 > end) return null;
    const sig = String.fromCharCode(view.getUint8(start), view.getUint8(start + 1), view.getUint8(start + 2), view.getUint8(start + 3));
    if (sig !== "Exif") return null;
    const tiff = start + 6;
    const order = view.getUint16(tiff);
    if (order !== 0x4949 && order !== 0x4d4d) return null;
    const little = order === 0x4949;
    const inRange = (o, n) => o >= tiff && o + n <= end;
    const u16 = (o) => (inRange(o, 2) ? view.getUint16(o, little) : null);
    const u32 = (o) => (inRange(o, 4) ? view.getUint32(o, little) : null);
    const readIfd = (rel) => {
      const tags = new Map();
      if (rel == null) return tags;
      const at = tiff + rel;
      const count = u16(at);
      if (count == null || count > 1000) return tags;
      for (let i = 0; i < count; i += 1) {
        const e = at + 2 + i * 12;
        const tag = u16(e);
        if (tag == null) break;
        tags.set(tag, { type: u16(e + 2), count: u32(e + 4), value: u32(e + 8) });
      }
      return tags;
    };
    const asDate = (entry) => {
      if (!entry || entry.type !== 2 || !entry.count || entry.count < 11 || entry.value == null) return null;
      const at = tiff + entry.value;
      if (!inRange(at, 10)) return null;
      let s = "";
      for (let c = 0; c < 10; c += 1) s += String.fromCharCode(view.getUint8(at + c));
      const m = s.match(/^(\d{4}):(\d{2}):(\d{2})$/);
      if (!m) return null;
      const year = Number(m[1]);
      const month = Number(m[2]);
      const day = Number(m[3]);
      if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
      return { year, month, day };
    };
    const ifd0 = readIfd(u32(tiff + 4));
    const exifPtr = ifd0.get(0x8769);
    const exif = exifPtr ? readIfd(exifPtr.value) : new Map();
    return asDate(exif.get(0x9003)) || asDate(exif.get(0x9004)) || asDate(ifd0.get(0x0132));
  }

  /** Năm (giờ Việt Nam, UTC+7, không đổi giờ mùa hè) của một mốc ms. */
  function vietnamYearOf(ms) {
    return new Date(Number(ms) + 7 * 3600 * 1000).getUTCFullYear();
  }

  /**
   * Năm xếp ảnh/video hoạt động:
   * 1. JPEG (nhận theo byte, không theo đuôi) có ngày EXIF hợp lệ → năm EXIF.
   * 2. Không có thì năm của file.lastModified (giờ VN) nếu 2000..năm nay.
   * 3. Còn lại → năm nay.
   * Năm ngoài khoảng 1990..năm nay (đồng hồ máy ảnh sai) thì bỏ qua bước đó.
   */
  function photoYearFor({ bytes, lastModified, nowYear }) {
    const now = Number(nowYear) || vietnamYearOf(Date.now());
    const exif = exifDateFromJpeg(bytes);
    if (exif && exif.year >= 1990 && exif.year <= now) return String(exif.year);
    const lm = Number(lastModified);
    if (Number.isFinite(lm) && lm > 0) {
      const y = vietnamYearOf(lm);
      if (y >= 2000 && y <= now) return String(y);
    }
    return String(now);
  }


  /**
   * Ngày giờ VN (GMT+7) từ ISO: "DD/MM/YYYY". Sai định dạng → "".
   * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, bảo trì chạy tay)
   */
  function formatVnDate(iso) {
    const ms = Date.parse(String(iso || ""));
    if (!Number.isFinite(ms)) return "";
    const d = new Date(ms + 7 * 60 * 60 * 1000);
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    return dd + "/" + mm + "/" + d.getUTCFullYear();
  }

  function essayLabel(row) {
    const title = String((row && row.title) || "").trim();
    return "Bài viết " + row.id + (title ? " \u201c" + title + "\u201d" : "");
  }

  /**
   * Tóm tắt kết quả bảo trì (JSON của POST /api/maintenance/run): chỉ theo loại, mỗi loại một dòng ngắn,
   * không ghi mã/tên bài, tên file, năm hay số lượng.
   * Thứ tự: đã xoá → đã phục hồi vào Nháp → đã sửa/đồng bộ → cảnh báo.
   * opts.discarded: đã bỏ bản nháp trước khi bảo trì.
   * Trả về [{ text, tone }] — tone: "ok" | "info" | "fix" | "warn".
   * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026, tóm tắt bảo trì theo loại)
   */
  /**
   * Dòng kết quả Danger zone: Backup hoặc Reset, mỗi mục một dòng. Không dùng dấu ngoặc.
   * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Danger zone)
   */
  const RESET_LABELS = {
    home: "Home",
    intro: "Lời giới thiệu",
    photos: "Ảnh hoạt động",
    news: "Thông báo",
    schedule: "Lịch học",
    essays: "Bài viết",
    bot: "Mint bot",
  };

  function vnTimeText(iso) {
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return "";
    const d = new Date(t + 7 * 60 * 60 * 1000);
    const p = (n) => String(n).padStart(2, "0");
    return p(d.getUTCDate()) + "/" + p(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes());
  }

  function mode3Name(o, r) {
    const m = (o && o.mode) || (r && r.mode);
    return m === "backup" ? "Backup" : m === "restore" ? "Restore" : "Reset";
  }

  function dangerSummaryLines(result, opts) {
    const r = result || {};
    const o = opts || {};
    const backup = o.mode === "backup" || r.mode === "backup";
    const restore = o.mode === "restore" || r.mode === "restore";
    const out = [];
    const label = (id) => RESET_LABELS[id] || String(id);
    /* Restore: mỗi mục một dòng. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Restore) */
    if (r.done && r.last && restore) {
      const results = r.last.results || {};
      for (const id of r.last.sections || []) {
        const row = results[id] || {};
        if (row.ok) {
          const c = row.counts || {};
          out.push({
            text: label(id) + ": đã ghi đè bằng bản Xuất bản lúc " + ((row.publishedAt && vnTimeText(row.publishedAt)) || "không rõ") + ", " + (Number(c.r2) || 0) + " file R2, " + (Number(c.kv) || 0) + " giá trị KV",
            tone: "ok",
          });
        } else {
          out.push({ text: label(id) + ": chưa có bản sao lưu đầy đủ, không Restore", tone: "warn" });
        }
      }
      return out;
    }
    /* Mục Khách đang trống: Worker bỏ qua, không còn mục nào thì 409 section_empty. */
    if (String(r.error || "") === "section_empty") {
      out.push({ text: mode3Name(o, r) + " không chạy vì mục đã chọn đang trống.", tone: "warn" });
      return out;
    }
    if (restore && String(r.error || "") === "no_backup") {
      out.push({ text: "Mục đã chọn chưa có bản sao lưu đầy đủ, không Restore.", tone: "warn" });
      return out;
    }
    if (r.done && r.last && backup) {
      const results = r.last.results || {};
      for (const id of r.last.sections || []) {
        const row = results[id] || {};
        if (row.ok) {
          const c = row.counts || {};
          out.push({ text: label(id) + ": đã sao lưu lúc " + vnTimeText(row.at) + ", " + (Number(c.r2) || 0) + " file R2, " + (Number(c.kv) || 0) + " giá trị KV", tone: "ok" });
        } else if (row.skipped) {
          out.push({ text: label(id) + ": chưa sao lưu vì mục trước lỗi, bản cũ giữ nguyên", tone: "info" });
        } else {
          out.push({ text: label(id) + ": sao lưu lỗi, bản cũ giữ nguyên", tone: "warn" });
        }
      }
      return out;
    }
    if (r.done && r.last) {
      const last = r.last;
      const counts = (last.counts && last.counts.deleted) || {};
      for (const id of last.sections || []) {
        const n = Number(counts[id]) || 0;
        let text = label(id) + ": đã xóa sạch Nháp và Khách, " + n + " khóa";
        if (id === "photos") text += ", bộ đếm ảnh về 1";
        if (id === "essays") text += ", danh sách bài trống, bộ đếm về 1";
        out.push({ text, tone: "ok" });
      }
      return out;
    }
    const name = backup ? "Backup" : restore ? "Restore" : "Reset";
    const code = String(r.error || "");
    if (o.status === 403) out.push({ text: "Chỉ admin full quyền được dùng Danger zone.", tone: "warn" });
    else if (o.status === 404 || o.status === 405) out.push({ text: "Worker chưa có Danger zone, cần merge vào main.", tone: "warn" });
    else if (code === "reset_running") out.push({ text: "Đang có lần Backup, Restore hoặc Reset khác chưa xong. Mở lại Danger zone để chạy tiếp.", tone: "warn" });
    else {
      out.push({ text: name + " dừng giữa chừng, lỗi " + (code || o.status || "mạng") + ".", tone: "warn" });
      out.push({ text: "Mở lại Danger zone để chạy tiếp. Trong lúc đó trang không nhận lệnh ghi khác.", tone: "info" });
    }
    return out;
  }

  function maintenanceSummaryLines(report, opts) {
    const out = [];
    const r = report || {};
    const essays = r.essays || {};
    const photos = r.photos || {};
    const list = (value) => (Array.isArray(value) ? value : []);
    if (opts && opts.discarded) out.push({ text: "Đã bỏ bản nháp", tone: "info" });
    let findings = 0;
    const add = (cond, text, tone) => {
      if (!cond) return;
      findings += 1;
      out.push({ text: text, tone: tone || "fix" });
    };
    /* Đã xoá thẳng trên bản Khách. */
    add(list(essays.leftoverMeta).length > 0, "Đã xóa file bài viết thừa");
    /* Ảnh photo_NNNNNNN trên Khách không có trong list năm: xóa, không đưa lại vào Nháp. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026) */
    const delRows = list(photos.deleted).filter((row) => row && list(row.names).length);
    const delCount = delRows.reduce((n, row) => n + list(row.names).length, 0);
    add(
      delCount > 0,
      "Đã xóa " + delCount + " ảnh hoạt động không có trong danh sách năm " + delRows.map((row) => row.year).join(", ") + ", khách vốn không thấy các ảnh này"
    );
    /* Phục hồi vào Nháp. */
    add(list(photos.restored).length > 0, "Đã phục hồi ảnh hoạt động vào Nháp");
    add(list(essays.restored).length > 0, "Đã phục hồi bài viết vào Nháp");
    /* Sửa thẳng trên bản Khách. */
    add(Boolean(essays.indexFixed && essays.indexFixed.nextId), "Đã sửa số bài kế tiếp");
    /* Bộ đếm thiếu → tạo lại; thấp/hỏng → sửa. Bài ẩn không còn trên Khách → dọn. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    add(list(r.counters).some((row) => row && row.created), "Đã tạo lại bộ đếm");
    add(list(r.counters).some((row) => row && !row.created), "Đã sửa bộ đếm tên file");
    add(list(essays.hiddenPruned).length > 0, "Đã dọn danh sách bài ẩn");
    add(list(essays.synced).length + list(photos.synced).length > 0, "Đã đồng bộ R2/KV");
    /* Cảnh báo. */
    add(list(essays.notFound).length > 0, "Có file bài viết bị mất", "warn");
    const photoNotFound = list(photos.notFound).filter(
      (row) => !list(photos.restored).some((fix) => fix.year === row.year && list(fix.dropped).length)
    );
    add(photoNotFound.length > 0, "Có ảnh hoạt động bị mất", "warn");
    const noListYears = list(photos.keptNoList).filter((row) => row && list(row.names).length).map((row) => row.year);
    add(noListYears.length > 0, "Năm " + noListYears.join(", ") + " có ảnh nhưng mất danh sách, chưa xóa ảnh nào", "warn");
    add(list(photos.keptDraft).length > 0, "Có ảnh ngoài danh sách Khách nhưng Nháp còn dùng, chưa xóa", "warn");
    /* File lạ trong thư mục bài: mỗi thư mục một dòng rose. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    const oddRows = list(essays.invalidFiles)
      .filter((row) => row && row.id != null && list(row.names).length)
      .slice()
      .sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
    const oddLine = (folder, names) => {
      const all = list(names).map(String);
      const shown = all.length > 10 ? all.slice(0, 10).join(", ") + ", … tổng " + all.length + " file" : all.join(", ");
      findings += 1;
      out.push({ text: "Phát hiện file lạ trong " + folder + ": " + shown, tone: "warn" });
    };
    for (const row of oddRows) oddLine("essays/" + row.id + "/", row.names);
    /* File lạ trong thư mục ảnh hoạt động, sau dòng bài viết. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    const oddYears = list(photos.invalidFiles)
      .filter((row) => row && row.year != null && list(row.names).length)
      .slice()
      .sort((a, b) => Number(a.year) - Number(b.year));
    for (const row of oddYears) oddLine("activity/" + row.year + "/", row.names);
    add(Boolean(essays.indexBroken), "Danh sách bài viết hỏng, chưa phục hồi", "warn");
    if (!findings) out.push({ text: "Không có lỗi", tone: "ok" });
    return out;
  }



  /*
   * Lưu bài chỉ ghi phần đổi + bộ đếm chung (14/12/2026).
   * Khối mới trong form mang tên tạm "__moi-<n>.<đuôi>"; lúc Lưu mới xin số ở Worker
   * (POST /api/counters/reserve) và đổi sang tên thật: text_0000017.txt, pic_0000042.webp.
   * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, bộ đếm chung)
   */
  const TEMP_PART = /^__moi-\d+\.[a-z0-9]+$/i;

  function isTempPartName(name) {
    return TEMP_PART.test(String(name || ""));
  }

  function tempPartName(seq, ext) {
    const e = String(ext || ".txt");
    return "__moi-" + Number(seq) + (e.startsWith(".") ? e : "." + e);
  }

  function extOf(name) {
    const m = String(name || "").match(/(\.[a-z0-9]+)$/i);
    return m ? m[1].toLowerCase() : "";
  }

  /** Số tên tạm cần xin theo loại: { "essay-text": n, "essay-image": n }. */
  function tempPartCounts(parts) {
    const out = { "essay-text": 0, "essay-image": 0 };
    for (const name of parts || []) {
      if (!isTempPartName(name)) continue;
      if (/\.txt$/i.test(name)) out["essay-text"] += 1;
      else out["essay-image"] += 1;
    }
    return out;
  }

  /**
   * Đổi tên tạm sang tên theo bộ đếm. stems: { "essay-text": ["text_0000017", ...], "essay-image": ["pic_0000042", ...] }.
   * Trả { tạm: thật }. Thiếu stem → ném lỗi (không đoán tên).
   */
  function counterNameMap(parts, stems) {
    const pools = { "essay-text": [...((stems && stems["essay-text"]) || [])], "essay-image": [...((stems && stems["essay-image"]) || [])] };
    const map = {};
    for (const name of parts || []) {
      if (!isTempPartName(name)) continue;
      const kind = /\.txt$/i.test(name) ? "essay-text" : "essay-image";
      const stem = pools[kind].shift();
      if (!stem) throw new Error("Thiếu số bộ đếm cho " + kind);
      map[name] = stem + extOf(name);
    }
    return map;
  }

  /** Áp bảng đổi tên vào parts / texts / loadedTexts / pendingImages (không đổi thứ tự). */
  function applyPartRenames(draft, map) {
    const rename = (name) => (Object.prototype.hasOwnProperty.call(map, name) ? map[name] : name);
    const moveKeys = (obj) => {
      const out = {};
      for (const [key, value] of Object.entries(obj || {})) out[rename(key)] = value;
      return out;
    };
    return {
      ...draft,
      parts: (draft.parts || []).map(rename),
      texts: moveKeys(draft.texts),
      loadedTexts: moveKeys(draft.loadedTexts),
      pendingImages: moveKeys(draft.pendingImages),
    };
  }

  /**
   * Việc cần ghi khi Lưu bài: chỉ khối chữ khác lúc nạp (khối mới luôn ghi), ảnh mới chèn;
   * removed = khối có lúc mở mà nay bỏ (xoá sau khi meta đã lưu). Meta luôn ghi lại.
   */
  function essaySavePlan(draft) {
    const d = draft || {};
    const parts = d.parts || [];
    const texts = d.texts || {};
    const loaded = d.loadedTexts || {};
    const pending = d.pendingImages || {};
    const writeTexts = parts.filter(
      (name) =>
        /\.txt$/i.test(name) &&
        (!Object.prototype.hasOwnProperty.call(loaded, name) || String(texts[name] ?? "") !== String(loaded[name] ?? ""))
    );
    const writeImages = parts.filter((name) => !/\.txt$/i.test(name) && Boolean(pending[name]));
    const removed = (d.baselineParts || []).filter((name) => !parts.includes(name));
    return { writeTexts, writeImages, removed };
  }

  /**
   * Tóm tắt sau Xuất bản: danh sách đánh số các mục đã xuất bản / lỗi.
   * results: [{ label, state }] theo thứ tự xuất bản; state: "ok" | "failed" | "pending".
   * Không còn câu gợi ý Bảo trì và «Lần bảo trì gần nhất».
   * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026)
   */
  function publishSummaryLines(results) {
    const rows = Array.isArray(results) ? results : [];
    const out = [];
    for (const row of rows) {
      if (!row) continue;
      const label = String(row.label || row.id || "").trim();
      if (!label) continue;
      if (row.state === "failed") out.push({ text: "Thay đổi ở " + label + " chưa xuất bản được, có lỗi.", tone: "warn" });
      else if (row.state === "pending") out.push({ text: "Thay đổi ở " + label + " chưa được xuất bản.", tone: "info" });
      else if (row.state === "noop") out.push({ text: "Mục " + label + " không còn nháp — không chép thêm.", tone: "info" });
      else out.push({ text: "Thay đổi ở " + label + " đã được xuất bản", tone: "ok" });
    }
    if (!out.length) out.push({ text: "Không có mục nào được xuất bản.", tone: "info" });
    return out;
  }

  /* Dòng kích thước viewport cho admin. Chế độ theo Quy tắc 3: hẹp <= 499, TB 500 đến 900, rộng >= 901, chỉ theo bề ngang.
     (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
  function viewportBadgeText(width, height) {
    const w = Math.round(Number(width) || 0);
    const h = Math.round(Number(height) || 0);
    const mode = w <= 499 ? "Hẹp" : w <= 900 ? "TB" : "Rộng";
    return w + " \u00d7 " + h + " (" + mode + ")";
  }

  /*
   * Nút mắt ẩn/hiện bài viết. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026)
   * info: { ids: [id ẩn], published: [id có trên bản Khách] | null } từ GET /api/essays/hidden.
   * Bài chưa xuất bản (chỉ có ở Nháp) → "locked": luôn hiện, không bấm được.
   */
  function essayEyeState(id, info) {
    const pad = (value) => String(value ?? "").trim().padStart(3, "0");
    const key = pad(id);
    const published = info && Array.isArray(info.published) ? info.published.map(pad) : null;
    if (!published || !published.includes(key)) {
      return { state: "locked", hidden: false, label: "Bài chưa xuất bản", listLabel: "Chưa xuất bản" };
    }
    const hidden = Array.isArray(info.ids) && info.ids.map(pad).includes(key);
    return hidden
      ? { state: "hidden", hidden: true, label: "Bài đang ẩn, bấm để hiện", listLabel: "Đang ẩn với khách" }
      : { state: "shown", hidden: false, label: "Bài đang hiện, bấm để ẩn", listLabel: "Đang hiện với khách" };
  }

  /** SVG mắt mở hoặc mắt gạch chéo, 16x16, nét theo currentColor. */
  function essayEyeSvg(hidden) {
    const eye =
      '<path d="M1.5 8 C3.4 4.6 5.6 3.2 8 3.2 C10.4 3.2 12.6 4.6 14.5 8 C12.6 11.4 10.4 12.8 8 12.8 C5.6 12.8 3.4 11.4 1.5 8 Z"></path>' +
      '<circle cx="8" cy="8" r="2.1"></circle>';
    const slash = hidden ? '<path d="M2.6 2.6 L13.4 13.4"></path>' : "";
    return (
      '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">' +
      eye +
      slash +
      "</svg>"
    );
  }

  /** Dòng kết quả sau Ẩn / Hiện bài viết. hide: true = vừa ẩn. result: JSON trả về hoặc { error }. */
  function essayHideResultLines(hide, result) {
    const r = result || {};
    if (r.ok) return [{ text: hide ? "Đã ẩn bài viết" : "Đã hiện bài viết", tone: "ok" }];
    if (r.error === "not_published") return [{ text: "Bài chưa xuất bản", tone: "warn" }];
    return [{ text: hide ? "Chưa ẩn được bài viết, có lỗi." : "Chưa hiện được bài viết, có lỗi.", tone: "warn" }];
  }

  return {
    essayEyeState,
    essayEyeSvg,
    essayHideResultLines,
    isTempPartName,
    tempPartName,
    tempPartCounts,
    counterNameMap,
    applyPartRenames,
    essaySavePlan,
    stripOneTrailingNewline,
    isJpegBytes,
    exifDateFromJpeg,
    photoYearFor,
    vietnamYearOf,
    formatVnDate,
    maintenanceSummaryLines,
    resetSummaryLines: dangerSummaryLines,
    dangerSummaryLines,
    publishSummaryLines,
    viewportBadgeText,
  };
});
