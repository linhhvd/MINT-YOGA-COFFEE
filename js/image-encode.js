/**
 * Nén canvas: WebP nếu trình duyệt encode được, không thì JPEG.
 * Safari (Mac, iPhone, iPad) không encode WebP — toBlob trả PNG nặng gấp 5–10 lần.
 */
(function () {
  const TIMEOUT_MS = 90000;

  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(value);
      };
      const timer = window.setTimeout(() => finish(null), TIMEOUT_MS);
      try {
        canvas.toBlob((b) => finish(b), type, quality);
      } catch (error) {
        finish(null);
      }
    });
  }

  /** JPEG không có alpha: lót trắng để vùng trong suốt không thành đen. */
  function flattenOnWhite(canvas) {
    const flat = document.createElement("canvas");
    flat.width = canvas.width;
    flat.height = canvas.height;
    const ctx = flat.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, flat.width, flat.height);
    ctx.drawImage(canvas, 0, 0);
    return flat;
  }

  /** @returns {Promise<{ bytes: Uint8Array, type: string }>} */
  async function encodeCanvas(canvas, quality) {
    const q = Number.isFinite(quality) ? quality : 0.82;
    const webp = await canvasToBlob(canvas, "image/webp", q);
    if (webp && webp.type === "image/webp" && webp.size > 0) {
      return { bytes: new Uint8Array(await webp.arrayBuffer()), type: "image/webp" };
    }
    const flat = flattenOnWhite(canvas);
    const jpeg = await canvasToBlob(flat, "image/jpeg", q);
    flat.width = 0;
    flat.height = 0;
    if (jpeg && jpeg.size > 0) {
      return { bytes: new Uint8Array(await jpeg.arrayBuffer()), type: jpeg.type || "image/jpeg" };
    }
    throw new Error("Trình duyệt không nén được ảnh — thử ảnh nhỏ hơn hoặc JPG.");
  }

  function skipGifSubBlocks(bytes, index) {
    let i = index;
    while (i < bytes.length) {
      const size = bytes[i];
      i += 1;
      if (!size) return i;
      i += size;
    }
    return i;
  }

  /** Số khung GIF. 0 nếu không phải GIF. Dừng sớm khi đã thấy khung thứ hai. */
  function gifFrameCount(bytes) {
    if (!bytes || bytes.length < 13) return 0;
    const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5]);
    if (sig !== "GIF87a" && sig !== "GIF89a") return 0;
    let i = 6;
    const packed = bytes[i + 4];
    i += 7;
    if (packed & 0x80) i += 3 * (1 << ((packed & 7) + 1));
    let frames = 0;
    while (i < bytes.length) {
      const mark = bytes[i];
      if (mark === 0x3b) break;
      if (mark === 0x21) {
        i += 2;
        i = skipGifSubBlocks(bytes, i);
        continue;
      }
      if (mark !== 0x2c) break;
      frames += 1;
      if (frames > 1) return frames;
      if (i + 10 > bytes.length) break;
      const imagePacked = bytes[i + 9];
      i += 10;
      if (imagePacked & 0x80) i += 3 * (1 << ((imagePacked & 7) + 1));
      i += 1;
      i = skipGifSubBlocks(bytes, i);
    }
    return frames;
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Không đọc được ảnh"));
      };
      img.src = url;
    });
  }

  function extForRasterType(type) {
    if (type === "image/jpeg") return ".jpg";
    if (type === "image/gif") return ".gif";
    return ".webp";
  }

  /**
   * Ảnh tĩnh → WebP (Safari: JPEG), cạnh dài ≤ maxEdge.
   * keepAnimatedGif: GIF nhiều khung giữ nguyên byte nếu cạnh dài ≤ maxEdge, vượt thì lỗi gif-too-big.
   */
  async function prepareRaster(file, maxEdge, options) {
    const keepAnimatedGif = Boolean(options && options.keepAnimatedGif);
    const quality = options && Number.isFinite(options.quality) ? options.quality : 0.82;
    const edge = Number(maxEdge) || 0;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (keepAnimatedGif && gifFrameCount(bytes) > 1) {
      const img = await loadImageFromFile(file);
      const long = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
      if (edge && long > edge) {
        const error = new Error(
          `GIF động «${file.name || "ảnh"}» cạnh dài ${long}px, tối đa ${edge}px.`
        );
        error.code = "gif-too-big";
        throw error;
      }
      return { bytes, type: "image/gif", ext: ".gif" };
    }
    const img = await loadImageFromFile(file);
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    const scale = edge ? Math.min(1, edge / Math.max(w0, h0)) : 1;
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    const encoded = await encodeCanvas(canvas, quality);
    canvas.width = 0;
    canvas.height = 0;
    return { bytes: encoded.bytes, type: encoded.type, ext: extForRasterType(encoded.type) };
  }

  window.MintImageEncode = { encodeCanvas, gifFrameCount, prepareRaster };
})();
