# Template: my-safe-viewport & bố trí overlay full-màn (iOS Safari / Edge / Chrome)

Tài liệu chốt từ thực nghiệm overlay ảnh trên Mint Yoga & Coffee (iPhone, màn đứng + ngang). Dùng làm **template** khi làm site khác cần lớp phủ full màn, né notch, và hiểu dải “lộ nền” trên Edge/Chrome.

Tham chiếu code hiện tại: overlay ảnh = CSS `inset:0` + pad safe cạnh ngắn (class portrait/landscape); `js/main.js` chỉ đổi class / clear inline; `index.html` (`viewport-fit=cover`).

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

## 4. Công thức my-safe-viewport (chốt) + cách áp dụng

```
my-safe-viewport ≈ fixed full viewport − padding env(safe) chỉ cạnh ngắn
cạnh dài: padding = 0
```

### Đứng / ngang

| Hướng | Padding |
|-------|---------|
| **Đứng** | `padding-top/bottom: env(safe-*)`; trái/phải = 0 |
| **Ngang** | `padding-left/right: env(safe-*)`; trên/dưới = 0 |

### Áp overlay — cách **chung** (bắt buộc cho UI chạm)

```css
.overlay {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  height: 100dvh;
  box-sizing: border-box;
  /* đứng */
  padding: var(--safe-top) 0 var(--safe-bottom) 0;
}
.overlay.is-landscape {
  padding: 0 var(--safe-right) 0 var(--safe-left);
}
```

- **Không** gán `top` / `left` / `width` / `height` bằng JS px.
- Lý do: trên iOS, Safari / Chrome / Edge xử lý `position:fixed` vs visualViewport **khác nhau**. Đổi tọa độ trong JS (kể cả “hiệu chỉnh” bằng probe) dễ khớp một trình duyệt và **lệch trình duyệt kia** — đúng bệnh nút X (vẽ một chỗ, hit chỗ khác; Chrome ≠ Edge).
- Để trình duyệt tự bố trí `fixed; inset:0`: **vẽ và hit cùng một hệ** trong từng engine → cách duy nhất ổn định chung.
- Gap nền ngoài vùng đo (Edge/Chrome) vẫn có thể còn — chấp nhận (§6).

### Việc đã thử và bỏ (đừng làm lại)

| Cách | Kết quả |
|------|---------|
| JS `top/left/width/height` từ layout ∪ visual | Lệch hit |
| Hiệu chỉnh gốc `fixed(0,0)` → visual client | Vẫn lệch; Chrome và Edge lệch **khác độ** |
| Nền nút xám mờ | Không hết lệch hệ tọa độ |

### Bên trong overlay

- Grid/flex: nút trên cạnh ngắn; stage `minmax(0,1fr)` phần còn lại.
- Stage sát cạnh dài của **content box** (sau pad safe).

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
2. Overlay tương tác: `position:fixed; inset:0; height:100dvh` + **padding** `env(safe)` cạnh ngắn (§4) — **không** JS px size.
3. Gắn overlay dưới `documentElement` nếu body `position:fixed` + `top` âm khi khóa scroll.
4. Nút cạnh ngắn; stage cạnh dài / phần còn lại.
5. Đổi class đứng/ngang khi xoay (để đổi pad); không cần gán lại tọa độ.
6. Test: Safari / Edge / Chrome × đứng / ngang — nút góc (X) chạm một lần.
7. Edge/Chrome có thể còn dải nền ngoài viewport → **bỏ qua**.
8. Đừng overscan; đừng “hiệu chỉnh” fixed bằng probe/`visualViewport` offset cho UI chạm.

---

## 8. Việc không làm (đã loại)

| Việc | Lý do |
|------|--------|
| Trừ safe cả 4 cạnh cho overlay full-màn | Tím đáy ngang (home indicator), không phải notch. |
| Overscan đáy/phải phủ cam | Loạn, không ổn định. |
| JS gán `top/left/width/height` (kể cả hiệu chỉnh visual) | Lệch hit/vẽ; Chrome ≠ Edge. |
| Chỉ lắng `click` đóng nút + `touchmove` preventDefault toàn overlay | Chromium nuốt click khi tay rung (ngang). **Template kích hoạt:** `docs/pointer-activate.md` (`bindActivate` / `pointerup`). |
| Coi cam = thanh scrollbar | Sai — đã bác bằng check màu. |
| Coi cam = `safe-bottom` khi ngang + short-edge | Sai — short-edge không trừ đáy; cam vẫn ngoài vùng đo. |
| `max(1.5rem, env(...))` bắt buộc khi debug | Chỉ để **nhìn** dải tím; production dùng `env` thật. |

---

## 9. Mẫu CSS + JS tối thiểu (copy sang project khác)

```css
:root {
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-right: env(safe-area-inset-right, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
  --safe-left: env(safe-area-inset-left, 0px);
}
.overlay {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  height: 100dvh;
  box-sizing: border-box;
  margin: 0;
}
.overlay--portrait { padding: var(--safe-top) 0 var(--safe-bottom) 0; }
.overlay--landscape { padding: 0 var(--safe-right) 0 var(--safe-left); }
```

```js
function isPortrait() {
  const vv = window.visualViewport;
  const w = vv?.width ?? window.innerWidth;
  const h = vv?.height ?? window.innerHeight;
  return h > w;
}
function placeOverlay(el) {
  // Chỉ đổi class — không gán top/left/width/height.
  el.classList.toggle("overlay--portrait", isPortrait());
  el.classList.toggle("overlay--landscape", !isPortrait());
}
```

---

## 10. Tóm tắt một câu

**Overlay chạm được = `fixed; inset:0` + pad `env(safe)` cạnh ngắn (CSS); đừng quy đổi tọa độ fixed bằng JS. Safari thường kín; Edge/Chrome có thể lộ nền ngoài vùng đo — chấp nhận, không overscan. Nút trên overlay: `docs/pointer-activate.md`.**
