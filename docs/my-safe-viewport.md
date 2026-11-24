# Template: my-safe-viewport & bố trí overlay full-màn (iOS Safari / Edge / Chrome)

Tài liệu chốt từ thực nghiệm overlay ảnh trên Mint Yoga & Coffee (iPhone, màn đứng + ngang). Dùng làm **template** khi làm site khác cần lớp phủ full màn, né notch, và hiểu dải “lộ nền” trên Edge/Chrome.

Tham chiếu code hiện tại: `js/main.js` (`rawViewportBox`, `measureSafeInsets`, `mySafeViewportBox`, `applyMySafeViewport`), `index.html` (`viewport-fit=cover`).

---

## 1. Mục tiêu bố trí

| Lớp | Việc cần làm |
|-----|----------------|
| **Trang** (`html`/`body`) | Nền trang bình thường; khi overlay mở có thể lộ ra **ngoài** vùng đo được (xem §6). |
| **rawViewport** | Hộp lớn nhất đo được từ API trình duyệt (layout ∪ visual). |
| **Vùng safe (cạnh ngắn)** | Chỗ notch / tai thỏ / Dynamic Island trên **cạnh ngắn** viewport — không đặt nút/chữ quan trọng. |
| **my-safe-viewport** | `rawViewport` trừ safe **chỉ trên cạnh ngắn**. |
| **Overlay** | `position: fixed`, size/position **đúng bằng** my-safe-viewport — phủ kín hộp đó, không panel bọc thêm. |
| **Stage + nút** | Nằm trên overlay. Nút trên **cạnh ngắn** của overlay; stage chiếm phần còn lại, sát **cạnh dài**. |

Không cố phủ pixel nằm **ngoài** rawViewport bằng đoán số (overscan) — dễ lệch, đã thử và bỏ.

---

## 2. Điều kiện bắt buộc

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```

Không có `viewport-fit=cover` thì `env(safe-area-inset-*)` thường ≈ 0; layout không “tràn” vào vùng notch đúng nghĩa.

CSS biến (tiện cho header/footer/band thường):

```css
:root {
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-right: env(safe-area-inset-right, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
  --safe-left: env(safe-area-inset-left, 0px);
}
```

---

## 3. Định nghĩa các hộp

### 3.1 Layout viewport

Ước lượng bề ngang/dọc “layout”:

- `max(window.innerWidth, document.documentElement.clientWidth)`
- `max(window.innerHeight, document.documentElement.clientHeight)`

Thường gắn với thanh địa chỉ, chrome trình duyệt, và hệ tọa độ `position: fixed` cơ bản.

### 3.2 Visual viewport (`window.visualViewport`)

Vùng đang **nhìn thấy** (zoom, thanh URL co/giãn, bàn phím…):

- Góc: `(offsetLeft, offsetTop)`
- Size: `(width, height)`
- Cạnh phải/dưới visual: `offsetLeft + width`, `offsetTop + height`

### 3.3 rawViewport = layout ∪ visual

Hộp bao gồm cả hai (union mọi cạnh), gốc thường `(0,0)` mở rộng tới mép xa nhất:

```
left   = min(0, visual.offsetLeft)
top    = min(0, visual.offsetTop)
right  = max(layoutW, visual.offsetLeft + visual.width)
bottom = max(layoutH, visual.offsetTop + visual.height)
```

Đây là **mép ngoài cùng mà JS đo được**. Overlay/backdrop không nên giả định có gì chắc chắn **ngoài** hộp này.

### 3.4 `env(safe-area-inset-*)`

Inset hệ thống (CSS). Gồm:

| Thành phần | Ý nghĩa |
|------------|---------|
| Notch / Dynamic Island / tai thỏ | Thường trên **cạnh ngắn** (đứng: trên; ngang: trái hoặc phải). |
| Home indicator (vạch Home) | Có thể báo `safe-bottom` **kể cả khi ngang** — lúc đó đáy là **cạnh dài**, không phải notch. |

**Không đồng nhất “safe = notch”.** Safe là mọi vùng hệ thống bảo vệ; notch chỉ là một phần.

Đo sang px (probe ẩn):

```js
// padding-*: env(safe-area-inset-*, 0px) → getComputedStyle → parseFloat
```

### 3.5 Cạnh ngắn vs cạnh dài

Hướng cửa sổ (so `visualViewport` hoặc `innerWidth`/`innerHeight`):

| Hướng | Cạnh ngắn | Cạnh dài |
|-------|-----------|---------|
| **Đứng** (cao > rộng) | Trên + dưới | Trái + phải |
| **Ngang** (rộng ≥ cao) | Trái + phải | Trên + dưới |

---

## 4. Công thức my-safe-viewport (chốt)

```
my-safe-viewport = vùng visual (client) − safe(cạnh ngắn thôi)
cạnh dài: inset = 0
```

**Hit vs vẽ (Edge/Chrome iOS):** `position:fixed` có thể bám **layout** trong khi ngón tay/`clientX` bám **visual** → nút nhìn một chỗ, vùng nhận tap chỗ khác (nhất là ngang). Cách xử lý: đo gốc `fixed;left:0;top:0` bằng `getBoundingClientRect()`, đặt overlay/backdrop trong tọa độ fixed sao cho khớp hộp visual client (0,0)→(vv.width, vv.height), rồi trừ safe cạnh ngắn. Safari thường gốc ≈ (0,0) sẵn — không lệch.

### Đứng

- Trừ `safe.top`, `safe.bottom`
- **Không** trừ `safe.left`, `safe.right`

### Ngang

- Trừ `safe.left`, `safe.right` (notch hai bên)
- **Không** trừ `safe.top`, `safe.bottom`  
  → không tạo “dải trống” đáy vì home indicator khi ngang

### Áp overlay

```
position: fixed
top/left = mySafe.top / mySafe.left
width/height = mySafe.width / mySafe.height
padding/margin/inset thừa = 0
```

Gán đúng số từ cùng một phép tính cạnh (tránh `floor(left) + ceil(width)` lệch mép). Resize / `visualViewport` resize·scroll → tính lại.

### Bên trong overlay

- Grid/flex: nút trên cạnh ngắn; stage `minmax(0,1fr)` phần còn lại.
- Stage sát cạnh dài của overlay (không chừa safe cạnh dài lần nữa).

---

## 5. Sơ đồ lớp (màn ngang, có notch)

```
|← rawViewport (đo được) →|  [? ngoài đo ?]
+----+------+--------+------+----+..........
|safe| nav  | stage  | nav  |safe|  cam?   |
| L  |      | (ảnh)  |      | R  | (Edge/  |
|tím*| xanh | lục*   | xanh |tím*| Chrome) |
+----+------+--------+------+----+..........
         ↑ my-safe-viewport (= overlay)

* màu DEBUG từng dùng để check; production bỏ.
```

Đứng: safe T/B thay vì L/R; cùng nguyên tắc.

---

## 6. Dải cam (lộ nền trang) — Edge / Chrome vs Safari

### 6.1 Nó là gì?

Khi overlay mở, nếu `html`/`body` (hoặc nền trang) **còn nhìn thấy** một dải sát mép màn (thường đáy, màn ngang), đó là pixel **không nằm trong** rawViewport đã đặt overlay/backdrop lên.

DEBUG từng tô `html`/`body` màu cam (`#f59e0b`) khi overlay mở → dải đó hiện cam.

### 6.2 Hành vi theo trình duyệt (iOS, quan sát thực tế)

| Trình duyệt | Trong rawViewport | Ngoài rawViewport (dải cam) |
|-------------|-------------------|-----------------------------|
| **Safari** | Đo khớp vùng vẽ tới mép hữu ích; trừ safe cạnh ngắn đúng chỗ notch. | **Không** (hoặc không thấy) dải cam đáy kiểu Edge/Chrome. |
| **Edge** | rawViewport ngắn hơn mép màn một đoạn. | **Có** dải cam ngoài hộp đo (thường đáy ngang). |
| **Chrome** | Cùng họ Chromium/iOS — **cũng lộ cam** giống Edge. | **Có**, cùng bản chất: ngoài vùng API đo được. |

Số đo một máy (minh họa, không phải hằng số mọi máy): dải cam ~20px CSS; tím safe cạnh ngắn ngang (notch) ~47px CSS.

### 6.3 Vì sao không “fix cam cho sạch”?

- Không có API chuẩn trả về “mép pixel vật lý màn hình” ngoài layout ∪ visual.
- Vá bằng **overscan** (cố ý vẽ to hơn rawViewport vài px / kéo `bottom` âm): đã thử → loạn layout, lệch không ổn định theo máy/hướng → **bỏ**.
- Kết luận vận hành: **chấp nhận** dải cam trên Edge/Chrome; ưu tiên overlay **đúng** my-safe-viewport. Safari không bị thì không cần nhánh riêng.

### 6.4 Không nhầm cam với tím

| Màu DEBUG | Ý nghĩa |
|-----------|---------|
| **Tím** | Trong rawViewport, ngoài overlay = vùng safe cạnh ngắn (backdrop). **Hết** khi chỉ trừ cạnh ngắn (không trừ `safe-bottom` lúc ngang). |
| **Cam** | Ngoài rawViewport = nền trang. Edge/Chrome; Safari thường không. **Không vá.** |
| **Xanh** | Overlay = my-safe-viewport. |
| **Lục** | Stage. |
| **Hồng** | Nút. |

Bệnh từng gặp: trừ safe **4 cạnh** → tím đáy ngang (home indicator). Thuốc: chỉ trừ cạnh ngắn (§4).

---

## 7. Checklist khi dựng site mới

1. `viewport-fit=cover` trên meta viewport.
2. Viết `rawViewportBox()` = layout ∪ visual (như §3.3).
3. Đo `env(safe-*)` bằng probe (như §3.4).
4. `mySafeViewportBox()` chỉ trừ cạnh ngắn theo đứng/ngang (§4).
5. Overlay `fixed` phủ **đúng** hộp đó; gắn dưới `documentElement` nếu body bị `top` âm khi khóa scroll.
6. Nút cạnh ngắn; stage cạnh dài / phần còn lại.
7. `resize` + `visualViewport` `resize`/`scroll` → `place` lại.
8. Test: Safari đứng/ngang; Edge đứng/ngang; Chrome đứng/ngang.
9. Kỳ vọng: Safari sạch trong vùng đo; Edge/Chrome có thể còn dải nền ngoài viewport → **bỏ qua**.
10. Đừng overscan / đệm px đoán để “nuốt” cam.

---

## 8. Việc không làm (đã loại)

| Việc | Lý do |
|------|--------|
| Trừ safe cả 4 cạnh cho overlay full-màn | Tím đáy ngang (home indicator), không phải notch. |
| Overscan đáy/phải phủ cam | Loạn, không ổn định. |
| Coi cam = thanh scrollbar | Sai — đã bác bằng check màu. |
| Coi cam = `safe-bottom` khi ngang + short-edge | Sai — short-edge không trừ đáy; cam vẫn ngoài rawViewport. |
| `max(1.5rem, env(...))` bắt buộc khi debug | Chỉ để **nhìn** dải tím; production dùng `env` thật. |

---

## 9. Pseudo-code gọn (copy sang project khác)

```js
function rawViewportBox() {
  const layoutW = Math.max(window.innerWidth || 0, document.documentElement.clientWidth || 0);
  const layoutH = Math.max(window.innerHeight || 0, document.documentElement.clientHeight || 0);
  const vv = window.visualViewport;
  let left = 0, top = 0, right = layoutW, bottom = layoutH;
  if (vv && vv.width > 0 && vv.height > 0) {
    left = Math.min(left, vv.offsetLeft || 0);
    top = Math.min(top, vv.offsetTop || 0);
    right = Math.max(right, (vv.offsetLeft || 0) + vv.width);
    bottom = Math.max(bottom, (vv.offsetTop || 0) + vv.height);
  }
  return { left, top, right, bottom };
}

function measureSafeInsets() { /* probe env(safe-area-inset-*) → px */ }

function isPortrait() {
  const vv = window.visualViewport;
  const w = vv?.width ?? window.innerWidth;
  const h = vv?.height ?? window.innerHeight;
  return h > w;
}

function mySafeViewportBox() {
  const raw = rawViewportBox();
  const safe = measureSafeInsets();
  const portrait = isPortrait();
  const t = portrait ? safe.top : 0;
  const b = portrait ? safe.bottom : 0;
  const l = portrait ? 0 : safe.left;
  const r = portrait ? 0 : safe.right;
  const left = raw.left + l;
  const top = raw.top + t;
  const right = raw.right - r;
  const bottom = raw.bottom - b;
  return {
    left, top, right, bottom,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
    raw, safe,
  };
}

function applyMySafeViewport(el) {
  const box = mySafeViewportBox();
  el.style.position = "fixed";
  el.style.inset = "auto";
  el.style.margin = "0";
  el.style.padding = "0";
  el.style.top = `${box.top}px`;
  el.style.left = `${box.left}px`;
  el.style.width = `${box.width}px`;
  el.style.height = `${box.height}px`;
  return box;
}
```

---

## 10. Tóm tắt một câu

**Overlay = đúng my-safe-viewport (rawViewport trừ safe cạnh ngắn); Safari thường kín trong vùng đo; Edge/Chrome có thể lộ nền ngoài vùng đo — không có công thức an toàn để nuốt dải đó, chấp nhận và không overscan.**
