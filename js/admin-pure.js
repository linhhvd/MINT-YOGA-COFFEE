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

  return { stripOneTrailingNewline, isJpegBytes, exifDateFromJpeg, photoYearFor, vietnamYearOf };
});
