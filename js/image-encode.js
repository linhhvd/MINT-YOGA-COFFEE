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

  window.MintImageEncode = { encodeCanvas };
})();
