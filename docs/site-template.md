# Template site (iOS Safari / Edge / Chrome) — một file mẫu duy nhất

Chốt từ Mint Yoga & Coffee. **Copy / đọc file này** khi làm site khác: (**Quy tắc 0** viewport), (**Quy tắc 2–6** band/pad/case màn/cửa sổ), (0) kiến trúc host/data, (A) overlay / né notch, (B) chạm nút, (C) admin ≈ guest, (D) cửa sổ / popup, (E) menu, (F) cuộn section, (G) tiêu đề.

**Đầu mỗi site mới:** chốt **Quy tắc 0**, rồi **Quy tắc 2–6**, **Phần 0** kiến trúc (và admin lệch Phần C nếu có) trước khi scaffold.

---

# Quy tắc 0. my-safe

**Ưu tiên tuyệt đối:** mọi quy tắc sau **không được vi phạm** Quy tắc 0.

| Thuật ngữ | Nghĩa |
|----------|--------|
| **viewport** | Viewport gốc của trình duyệt. |
| **visual** | Visual viewport của trình duyệt (`window.visualViewport`). |
| **my-safe** | Vùng trang được vẽ, chỉ suy từ **viewport**. **Đứng:** my-safe trùng viewport. **Ngang và có tai thỏ** (`safe-left` hoặc `safe-right` > 0): thụt **cả hai** cạnh ngang theo `env(safe-area-inset-*)`. my-safe không lấy từ visual. |
| **Header neo** | Khi có yêu cầu neo: dính ngay dưới cạnh trên **visual**. |
| **Chat** | Scrim 50% (D0). Ba lớp fixed riêng — không lớp cha nền: header bot + nút đóng dính cạnh trên my-safe; ô nhập dính đáy visual; history kẹp giữa hai cạnh đó. Chỉ theo visual. Bubble 95% (bot trái, khách phải). Thu: phục hồi `scrollTop` rồi đóng, bot bay về một nhịp. |
| **`notch-lr-safe`** | Class trên `html` khi trái hoặc phải > 0 — JS `syncNotchLrSafe()` (Mint). |
| **Nội dung / scrim / overlay** | Chỉ trong my-safe (Quy tắc 1). |
| **Ngoài my-safe** | Nền `html` **#000**; Mint: `.mint-safe-edge` trái/phải khi `.notch-lr-safe`. |
| **Admin (Mint)** | Viền đỏ `html.is-admin-session::before` = **ranh giới my-safe** (cùng inset với body, scrim, header). |

**Phân biệt:** `viewport--portrait` / `viewport--landscape` = **Quy tắc 3** (layout), **không** quyết pad my-safe.

**Checklist Mint:** `viewport-fit=cover` · `syncNotchLrSafe` · pad safe chỉ `notch-lr-safe` · scrim/overlay trong my-safe · **viền admin = my-safe**. Chi tiết **Phần A**.

---

# Quy tắc 2. Band / padding trang

**Ưu tiên:** không vi phạm Quy tắc 0. **Phạm vi:** **shell** trang (header, footer, menu popup, band/section). Pad **bên trong** band → **Quy tắc 4–6**.

| Thuật ngữ | Nghĩa |
|----------|--------|
| **viewport** | Viewport gốc của trình duyệt (Quy tắc 0). Shell sát mép my-safe. |
| **pad = 0** | **Padding ngang = 0** trên shell — sát mép trái/phải viewport. Không `padding-left/right` safe lồng trên con/cháu đã nằm trong viewport. |
| **khoảng cách band (dọc)** | **0** giữa các band liền kề — shell band **không** `padding`/`margin` dọc tạo hở giữa hai `<section>` (nội dung bên trong / `.wrap` / ngoại lệ band có thể vẫn có khoảng thở riêng). |
| **band** | Một `<section>` (một mục nội dung cuộn). Band shell: pad ngang **0**, pad dọc shell **0** (mặc định); **mặc định nền trong suốt** (nhìn xuyên thấy **nền page**). |
| **nền page** | Màu (hoặc ảnh) toàn trang — **không** quy định trong template; ghi trong `PROJECT.md` từng site. |
| **hero band** | Band đầu (vd. `#home`) — **không** có trong menu nav. |

**Ngoại lệ (phải liệt kê trong `PROJECT.md` site):** band có màu/ảnh riêng (vd. hero ảnh, band liên lạc xanh).

**Mint Yoga & Coffee — đã chốt:**
- Nền page: kem (`--bg` / `#f3efe6`).
- Band mặc định: trong suốt (bỏ nền section xen kẽ).
- **Khoảng dọc giữa band:** `0` (các band sát nhau). **Nội dung** cách mép trên/dưới band: `2ch` hẹp, `3ch` TB, `4ch` rộng (`--band-pad-y` trên `.section` và hero).
- Ngoại lệ band: **hero** (`#home`, `section--hero`, ảnh); band **liên lạc** (`#contact`, `section--contact`, `#143833`).

Code tham chiếu trong repo này:

| Phần | File |
|------|------|
| Page kem + band trong suốt | `css/styles.css` (`body`, `.section`) |
| Trang cuộn my-safe + viền admin = ranh giới | `css/styles.css` (`html.notch-lr-safe`, `is-admin-session::before`); `js/main.js` (`syncNotchLrSafe`) |
| Layout 3 case (đứng/ngang) | `css/styles.css` + `js/main.js` (`viewport--portrait` / `--landscape`, `syncPageViewportOrientation`) |
| Pad lớp chứa trong band `1ch` | `css/styles.css` (`--band-inner-pad-x`, `.section > .wrap`…) |
| Overlay + Quy tắc 6 inset | `css/styles.css` (`.photo-overlay`, `.article-overlay`, …); pad ngang khi `html.notch-lr-safe` |
| Đổi class đứng/ngang overlay | `js/main.js` (`placePhotoOverlay`, `placeEssayOverlay`, `placeEventOverlay`) |
| Scrim D0 + menu trong my-safe | `css/styles.css` (`html.notch-lr-safe`); `js/main.js` (`syncNotchLrSafe`, `syncViewportLayers`) |
| Menu hẹp/TB shell pad 0 | `css/styles.css` (`.site-nav`) |
| Ba case màn (media + `matchMedia`) | `css/styles.css` (`499` / `900` / `901px`); `js/main.js` (`BP_*`, `phoneHeader`, `narrowLayout`, `wideLayout`) |
| Cuộn section + giữ khi resize | `js/main.js` (`scrollPageToSection`, spy + `scheduleViewportRefresh`) |
| Tiêu đề tin/bài (max + «Dư N») | `js/admin.js` (`MintBindTitleRemain`), `js/admin-essays.js`; card view: `css/styles.css` (`.article-card__title`) |
| `bindActivate` | `js/pointer-activate.js` |
| Admin list ↔ form sửa trong overlay | `js/admin-edit-in-overlay.js` (`MintAdminEditInOverlay`) |
| Meta viewport | `index.html` (`viewport-fit=cover`) |
| Worker (trang + OAuth + bot + API) | `workers/site/` |

---

# Quy tắc 3. Ba case màn hình (hẹp / trung bình / rộng)

**Ưu tiên:** không vi phạm Quy tắc 0. Đo **bề ngang my-safe**, không theo kích thước physical màn nếu khác my-safe.

| Case | Bề ngang viewport | Gợi ý (Mint) |
|------|-------------------|--------------|
| **Hẹp** | **≤ 499px** | Phone dọc hẹp |
| **Trung bình (TB)** | **500px – 900px** | Phone rộng / tablet nhỏ |
| **Rộng** | **≥ 901px** | Tablet ngang, laptop |

**Giống nhau trên cả 3 case (Mint):**

| Thành phần | Chuẩn |
|------------|--------|
| **Header / footer** | Logo, slogan, kích thước **cùng cỡ** mọi case. Header trong suốt đầu trang; slogan dock giữ như hiện tại. |
| **Menu** | **Hẹp + TB:** nút Menu → panel (Phần E). **Rộng:** một hàng chữ, không panel. Mục menu: **1 dòng** + `…` nếu dài. |
| **Chrome trang** | Quy tắc 2 (pad shell, band trong suốt…) — **không** đổi theo case trừ khi site ghi ngoại lệ. |

**Khác theo case:** chỉ **layout bên trong** từng band/section (lưới, cột, bảng lịch, v.v.). Chi tiết layout Mint → `.cursor/rules/responsive.mdc` + `PROJECT.md` (không nhét hết vào template).

**Khi chỉnh UI:** user **không** nói rõ hẹp / TB / rộng → **hỏi lại** trước khi sửa.

**Kiểm tra (Mint):** `499px` (hẹp), `650px` / `768px` / `820px` (TB), `901px` và `1280px` (rộng). Trang **không** kéo ngang.

**Triển khai (Mint — giữ mốc này):**

| Công cụ | Mốc |
|---------|-----|
| CSS | `(max-width: 499px)` hẹp; `(max-width: 900px)` hẹp+TB chung (menu…); `(min-width: 500px) and (max-width: 900px)` chỉ TB; `(min-width: 901px)` rộng |
| JS | `BP_NARROW_MAX_PX` 499 (`narrowLayout`); `BP_TB_MAX_PX` 900 (`phoneHeader`); `BP_WIDE_MIN_PX` 901 (`wideLayout`) |
| Popup cửa sổ | Cỡ panel: **Quy tắc 6**; scrim / `scrollTop`: **Quy tắc 1** + Phần D |

Site khác có thể đổi số px — ghi rõ trong `PROJECT.md`; template mặc định theo bảng trên (chốt từ Mint Yoga).

---

# Quy tắc 4. Pad của `.wrap` (lớp chứa trong band)

**Ưu tiên:** không vi phạm Quy tắc 0–3. **Phạm vi:** **chỉ** lớp bọc chuẩn **`.wrap`** trong band — `.section > .wrap`, `.section--hero > .wrap`, `.hero > .wrap`, `.section--contact > .wrap`. **Không** gồm shell header/footer/menu (Quy tắc 2). Con trong `.wrap` → **Quy tắc 5**.

| Cạnh | Chuẩn |
|------|--------|
| **Trái / phải** | **`1ch`** (`padding-left` / `padding-right`) |
| **Trên / dưới** | **`0`** |

**Một band — một `.wrap` mang `1ch`.** Không cộng `1ch` lồng trên con/cháu.

**Mint Yoga & Coffee — triển khai:**

| Band | Selector | File |
|------|----------|------|
| Section + hero + liên lạc | `.section > .wrap`, `.section--hero > .wrap`, `.hero > .wrap`, `.section--contact > .wrap` | `css/styles.css` |
| Biến | `--band-inner-pad-x: 1ch` | `:root` |

Header/footer vẫn dùng `.wrap` riêng (không thuộc Quy tắc 4 band — lề `rem` theo site).

---

# Quy tắc 5. Pad và layout — con trực tiếp của `.wrap`

**Ưu tiên:** không vi phạm Quy tắc 0–4. **Phạm vi:** mọi **con trực tiếp** của `.wrap` trong band (vd. `*__head`, `#…-admin`, `schedule__board`, `#notices-root`, layout block…). **Không** gồm **cháu** trở xuống (card, `.admin-bar`, rail, ô cuộn con — pad theo `PROJECT.md` / UI section).

## Layout (mặc định)

| Hướng | Chuẩn |
|-------|--------|
| **Ngang** | Full **bề ngang ô nội dung** của `.wrap` (đã lùi `1ch` ở Quy tắc 4). Không pad thêm `1ch` với mép trong `.wrap`. |
| **Dọc** | `.wrap` không pad dọc. **Không** `gap` chung giữa các con. Hai khối liền nhau **khít** nếu không margin/pad/border riêng; **có khe** nếu từng con tự đặt. |

## Pad (mặc định)

| Cạnh (tới mép trong `.wrap`) | Chuẩn |
|------------------------------|--------|
| Trái / phải / trên / dưới | **`0`** trên con — trừ **ngoại lệ** ghi trong `PROJECT.md`. |

**Ngoại lệ thường gặp (Mint — liệt kê trong `PROJECT.md`):**

| Con | Ghi chú |
|-----|---------|
| `*__head` | Thường `margin-bottom` (không pad mép wrap). |
| `#…-admin` | **Mount** admin; dù rỗng vẫn là con `.wrap` → Quy tắc 5. Mount thường **không** pad; `#intro-admin` có `margin-bottom` riêng. |
| **Nút** trong band (`btn`, `icon-btn`, …) | Pad/ cỡ theo UI — không đổi Quy tắc 4. |

**Cháu của `.wrap`** (vd. `.admin-bar` trong `#…-admin`): **không** thuộc Quy tắc 5. Chrome admin → Phần C + `PROJECT.md` (Mint: viền đỏ `2px`, **pad trong `0`**, một nút đỏ canh phải `Admin-<login>`; guest `display:none`).

**Mint — mount admin:** `#intro-admin`, `#photo-admin`, `#schedule-admin`, `#notices-admin`, `#articles-admin`.

---

# Quy tắc 6. Cửa sổ / overlay mẫu — cỡ panel và chrome trong

**Ưu tiên:** không vi phạm Quy tắc 0–5. **Phạm vi:** **cửa sổ / popup / window** dùng shell chung (admin, guest theo khung D…) — sau **Quy tắc 1** (scrim + nhớ `scrollTop` + panel). **Không** gồm: menu hẹp/TB (Phần E), modal **busy** admin, popup site ghi ngoại lệ trong `PROJECT.md`.

**Scrim** (Quy tắc 1) phủ đủ my-safe. **panel kem** (`--paper`) là khối nằm **bên trong** my-safe, **thụt đều** so với **bốn mép** my-safe như bảng dưới (không “full sát” my-safe).

## Cỡ panel (bên ngoài — khoảng hở tới my-safe)

Đo theo **Quy tắc 3** (bề ngang my-safe):

| Case | Bề ngang viewport | Thụt mỗi cạnh (trên / phải / dưới / trái) so với my-safe |
|------|-------------------|----------------------------------------------------------|
| **Hẹp + TB** | ≤ 900px | **`1ch`** |
| **Rộng** | ≥ 901px | **`2ch`** |

**Triển khai gợi ý:** `position: fixed`; `top/right/bottom/left` (hoặc `inset`) = `1ch` hoặc `2ch` **trong** lớp đã pad safe cạnh ngắn (Phần A); **không** gán `width`/`height` bằng JS px. Panel **căn không bắt buộc** — mặc định ô còn lại sau inset (thường gần full ô, có viền scrim quanh).

**Biến CSS (mẫu):**

| Biến | Hẹp+TB | Rộng |
|------|--------|------|
| `--window-inset` | `1ch` | `2ch` |

Site có thể map `--window-inset` theo `min-width: 901px` cùng mốc Quy tắc 3.

## Chrome trong panel (mẫu chung — tham chiếu form quản lý Mint)

**Nguồn sự thật UI (Mint, chỉ đọc khi scaffold site khác):** shell `admin-overlay` + BEM `admin-overlay__*` / `admin__btn` trong `css/styles.css`. Quy tắc 6 **không** bắt đổi code Mint cho đến khi site chủ động migrate.

| Vùng | Chuẩn |
|------|--------|
| **Shell panel** | `display: flex; flex-direction: column`; nền `--paper`; `overscroll-behavior: contain` trên shell; vùng cuộn chỉ ở **body**. |
| **Pad nội dung** | `--window-pad: 1ch` (`:root`). |
| **Header** `…__chrome` | Pad **`1ch`** trên / trái / dưới; **phải** `calc(1ch + 2.75rem)` chừa nút **X** tròn góc trên phải; `border-bottom` nhạt; title + dòng «who» (nếu có). |
| **Body** `…__body` | `flex: 1; min-height: 0; overflow: auto`; pad **`1ch`** cả bốn cạnh; form/list con **không** pad ngang thêm (lề = body). |
| **Footer** `…__foot` | Pad **`1ch`**; `border-top` nhạt; nút chữ canh giữa; gap `clamp(2ch, 0.5rem, 7ch)`; `flex-wrap` khi hẹp. Màu nút: **Thêm… / Lưu** → `--teal`; **Sửa…** → `--clay`; **Xóa… / Hủy** → `--rose`; disable → xám mờ. **Không** nút «Đóng» chữ nếu đã có X. |
| **Nút khối (form)** | Vuông; cạnh = chiều cao nút footer; nền xám; icon theo Phần D1. |
| **Nút X** | Tròn, góc trên phải panel; focus khi mở; Escape / dirty → Phần D1 + `MintWindowStack`. |

Các cửa sổ guest (xem bài / ảnh) **cỡ panel** theo bảng inset trên; **ngoại lệ** bố cục trong (stage ảnh không pad, header bài viết…) → Phần D2 + `PROJECT.md`.

**Mint Yoga & Coffee — triển khai cỡ:** `--window-inset` (`1ch` / `2ch` tại `901px`); `.admin-overlay`, `.article-overlay`, `.photo-overlay` — `top/right/bottom/left` + safe cạnh ngắn qua class portrait/landscape (`css/styles.css`). Pad trong: `--window-pad` + `admin-overlay__*`.

---

## Đặt tên DOM (Mint — English)

| Thuật ngữ | Chuẩn |
|-----------|--------|
| **Nhãn UI** | Tiếng Việt (menu, `h2`, `aria-label`) — không đổi theo refactor class. |
| **`id` / `class`** | ASCII tiếng Anh, `kebab-case`; BEM `block__element--modifier`. |
| **Block BEM** | Trùng **`id` band** (`#intro` → `intro__layout`, `intro__letter-panel`, …). |
| **`main`** | `#main-content` (skip link); không dùng làm mục menu. |
| **Band `id`** | `#home` (`section--hero`), `#intro`, `#schedule`, `#notices`, `#articles`, `#contact` (`section--contact`). |
| **Lớp chứa band** | Mỗi band **một** `.wrap` (Quy tắc 4); con trong wrap (Quy tắc 5). |
| **Cửa sổ mẫu** | Cỡ + chrome trong: **Quy tắc 6**; scrim / `scrollTop`: **Quy tắc 1** + Phần D. |
| **Admin shell chung** | `admin-overlay`, `admin__btn`, `admin-busy` — dùng mọi popup admin. |
| **Admin mount** | `#intro-admin`, `#photo-admin`, `#schedule-admin`, `#notices-admin`, `#articles-admin`. |
| **Ảnh hoạt động** | `photo-rail`, `photo-card`, `photo-overlay` (không `activity`). |
| **API / KV storage** | Tiếng Anh trên CF (`/api/photo`, `essays/`, `news/`) — **không** đổi theo đổi `id` band. |

Cây band tham chiếu: `PROJECT.md` module map / agent; phần A–G template **chuẩn hoá sau** (vẫn mô tả hành vi, có thể còn tên cũ trong ví dụ).

---

# Phần 0 — Kiến trúc code / host / data (chọn từ đầu)

Cursor/agent code trên **repo Git** (thường GitHub). Cloudflare **không** có repo Git — CF chỉ host/deploy + kho data/runtime. Nguồn code luôn ở GitHub (hoặc git tương đương).

## 0.1 Quy tắc chọn

| Tình huống | Code | Host | Data (nội dung, media, Lưu/sửa/upload) |
|------------|------|------|----------------------------------------|
| Trang **nhẹ**, ít/không tương tác data (ít Lưu/sửa/upload) | GitHub | GitHub Pages | GitHub (file trong repo + commit) — **đủ** |
| Trang **nặng** hoặc **tương tác data nhiều** (Lưu/sửa/upload, ảnh/video lớn dần) | GitHub | Cloudflare Pages | Cloudflare (KV/D1 cho text/JSON; **R2** cho ảnh/video) |

“Nặng” ở đây = **media/data lớn + hay ghi**, không chỉ nhiều section UI.

## 0.2 Hệ quả cần nhớ khi bàn

- **Data trên GitHub (file + commit):** mỗi Lưu = commit → chờ deploy/CDN → Save chậm; host GH hay CF đều vậy nếu data vẫn là file repo.
- **Data trên CF (Worker ghi KV/D1/R2):** Lưu không cần commit → thường thấy nhanh; trang public đọc từ CF.
- **Host CF:** mỗi `push` GitHub → CF **tự** deploy bản public (dev không push tay lần hai lên CF).
- **Ảnh/video nhiều:** đừng nhét KV; dùng **R2**. Repo GitHub không phải kho media lớn.
- **Agent sửa data giúp (ngoài admin UI):** data-in-repo → sửa file + commit được; data-only-CF → cần cổng ghi (secret/`wrangler`/API/sync), không còn “mở file trong repo”.

## 0.3 Checklist đầu dự án

1. Ước media (ảnh/video) và tần suất Lưu/sửa/upload  
2. Chọn hàng trong bảng 0.1 — ghi rõ vào `PROJECT.md` của site đó  
3. Nếu chọn CF data: phác Worker API + chỗ auth admin trước khi làm UI quản lý  
4. Domain / DNS trỏ host đã chọn  

**Mint (đang làm):** code GH + data CF (KV/R2) + host CF Pages — chi tiết `docs/cf-data-plan.md`.  

---

# Phần A — Vùng màn hình & overlay (my-safe-viewport)

**Thuật ngữ:** **viewport** là viewport gốc của trình duyệt. **visual** là visual viewport của trình duyệt. **my-safe** chỉ suy từ viewport (Quy tắc 0). Phần A là **cách làm** (CSS/JS); quy tắc gốc nằm ở Quy tắc 0.

## A1. Mục tiêu bố trí

| Lớp | Việc cần làm |
|-----|----------------|
| **Trang** | UI/scrim trong **my-safe** (A4). |
| **Notch cạnh trái/phải** | Thụt **cả hai** cạnh ngang theo `env(safe-area-inset-*)`; ngoài = đen (`html`, `.mint-safe-edge`). |
| **Đứng / không tai thỏ ngang** | my-safe trùng viewport trình duyệt; không pad safe. |
| **Overlay / scrim** | Khớp my-safe — không tràn (Quy tắc 0, Quy tắc 1). |
| **Admin (Mint)** | Viền đỏ 2px = **đúng mép my-safe** (guest không có viền). |

## A2. Điều kiện bắt buộc

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```

```css
:root {
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-right: env(safe-area-inset-right, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
  --safe-left: env(safe-area-inset-left, 0px);
}
```

## A3. Định nghĩa các hộp

### Layout viewport

- `max(window.innerWidth, document.documentElement.clientWidth)`
- `max(window.innerHeight, document.documentElement.clientHeight)`

### Visual viewport (`window.visualViewport`)

- Góc `(offsetLeft, offsetTop)`, size `(width, height)`

### rawViewport = layout ∪ visual

```
left   = min(0, visual.offsetLeft)
top    = min(0, visual.offsetTop)
right  = max(layoutW, visual.offsetLeft + visual.width)
bottom = max(layoutH, visual.offsetTop + visual.height)
```

### `env(safe-area-inset-*)`

| Thành phần | Ý nghĩa |
|------------|---------|
| Notch / Dynamic Island | Thường **cạnh ngắn** (đứng: trên; ngang: trái hoặc phải). |
| Home indicator | Có thể báo `safe-bottom` **kể cả khi ngang** (= **cạnh dài**). |

**Safe ≠ chỉ notch.** Đo px: probe `padding` + `getComputedStyle` → `parseFloat`.

**Ghi chú:** `safe-top` / `safe-bottom` có thể > 0 khi đứng; Quy tắc 0 Mint **không** dùng để pad my-safe (chỉ trái/phải khi notch ngang).

## A4. Công thức my-safe-viewport (chốt)

```
Đứng: my-safe = viewport trình duyệt
Ngang và có tai thỏ: thụt hai bên theo env(safe-area-inset-left/right)
my-safe không lấy từ visual
Header khi neo: ngay dưới cạnh trên visual
Chat là overlay, scrim 50% như cửa sổ khác, không khóa cuộn. Band xanh không đổi cao và không fixed. Header cố định, cạnh trên dính cạnh trên my-safe, gồm bot và nút đóng. Ô nhập cố định, cạnh dưới dính đáy visual, cao theo nội dung, tối thiểu một dòng. History kẹp giữa cạnh dưới header và cạnh trên ô nhập; bubble rộng 95% (bot trái, khách phải). Vị trí chỉ đổi khi visual đổi, không có ngưỡng px. Không dải đệm. Thu: phục hồi scrollTop, rồi đóng overlay, bot bay về một nhịp.
```

| Điều kiện | Padding |
|-----------|---------|
| **Ngang, có tai thỏ** | Trái = `env(safe-left)`, phải = `env(safe-right)`; trên/dưới = 0 |
| **Đứng, hoặc không tai thỏ ngang** | Không pad safe; my-safe trùng viewport trình duyệt |

### Áp overlay (Mint) — CSS `fixed`, không JS px

```css
.admin-overlay,
.photo-overlay {
  position: fixed;
  top: var(--window-inset);
  right: var(--window-inset);
  bottom: var(--window-inset);
  left: var(--window-inset);
}
html.notch-lr-safe .admin-overlay,
html.notch-lr-safe .photo-overlay {
  left: calc(var(--safe-left) + var(--window-inset));
  right: calc(var(--safe-right) + var(--window-inset));
}
```

- Scrim `.mint-d0-scrim`: `inset: 0`; `html.notch-lr-safe` → chỉ `left`/`right` safe.
- **Không** gán kích thước overlay bằng JS px (vẽ ≠ hit giữa engine).

### Đã thử và bỏ

| Cách | Kết quả |
|------|---------|
| JS `top/left/width/height` từ layout ∪ visual | Lệch hit |
| Hiệu chỉnh gốc fixed → visual client | Vẫn lệch; Chrome ≠ Edge |
| Nền nút xám mờ | Không hết lệch hệ tọa độ |

## A5. Sơ đồ (màn ngang, có notch)

```
|← rawViewport (đo được) →|  [? ngoài đo ?]
+----+------+--------+------+----+..........
|safe| nav  | stage  | nav  |safe|  cam?   |
| L  |      | (ảnh)  |      | R  | (Edge/  |
|tím*| xanh | lục*   | xanh |tím*| Chrome) |
+----+------+--------+------+----+..........
         ↑ my-safe-viewport (= overlay)
```

## A6. Dải cam (lộ nền trang) — Edge / Chrome vs Safari

DEBUG từng tô `html`/`body` cam khi overlay mở → dải sát mép (thường đáy ngang) = pixel **ngoài** rawViewport.

| Trình duyệt | Ngoài rawViewport (dải cam) |
|-------------|-----------------------------|
| **Safari** | Thường **không** |
| **Edge / Chrome** (iOS) | **Có** — ngoài vùng API đo được |

Không fix cam bằng overscan (đã loạn). Chấp nhận; overlay đúng my-safe-viewport là đủ.

| Màu DEBUG | Ý nghĩa |
|-----------|---------|
| **Tím** | Safe cạnh ngắn trong rawViewport (hết khi chỉ trừ cạnh ngắn). |
| **Cam** | Ngoài rawViewport — **không vá**. |
| **Xanh** | Overlay = my-safe-viewport. |

Bệnh: trừ safe **4 cạnh** → tím đáy ngang (home indicator). Thuốc: chỉ cạnh ngắn.

## A7. Checklist overlay (Mint)

1. `viewport-fit=cover` + `--safe-*` trên `:root`
2. `syncNotchLrSafe` sau load / resize / xoay / admin login
3. Overlay/scrim `fixed` trong my-safe; pad ngang chỉ khi `notch-lr-safe`
4. **Không** JS px size overlay
5. Login admin: viền đỏ trùng mép my-safe
6. Test đứng (không pad) và ngang có notch (pad trái/phải)

---

# Phần B — Kích hoạt UI (`pointerup` / `bindActivate`)

## B1. Bệnh

| Điều kiện | Hệ quả |
|-----------|--------|
| Chỉ lắng `click` | OK desktop / Safari thường |
| `touchmove` + `preventDefault` trên cha | Chromium iOS **hủy** `click` nếu tay rung giữa down→up |
| Cầm ngang, tay ôm cạnh nút | Lúc được lúc không |

**Không phải** lệch hit: `elementFromPoint` vẫn là nút. Safari vẫn hay sinh `click` → dễ tưởng chỉ Edge/Chrome lệch hit.

## B2. Thuốc

1. Kích hoạt chính = **`pointerup`** (nhả).
2. Giữ **`click` chỉ bàn phím** (Enter/Space) và `el.click()` — chống double-fire.
3. `touchmove`+`preventDefault` trên cha: **bỏ qua** khi target là nút.
4. **Không** kích hoạt chính bằng `pointerdown`.

## B3. Helper `bindActivate`

```js
function bindActivate(el, handler, options) {
  if (!el || typeof handler !== "function") return;
  const opts = options || {};
  let fromPointer = false;
  let clearTimer = 0;

  const arm = () => {
    fromPointer = true;
    window.clearTimeout(clearTimer);
    clearTimer = window.setTimeout(() => {
      fromPointer = false;
    }, 400);
  };

  el.addEventListener("pointerup", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (opts.shouldHandle && !opts.shouldHandle(event)) return;
    arm();
    if (opts.preventDefault) event.preventDefault();
    handler(event);
  });

  el.addEventListener("click", (event) => {
    if (fromPointer) {
      fromPointer = false;
      window.clearTimeout(clearTimer);
      event.preventDefault();
      return;
    }
    if (opts.shouldHandle && !opts.shouldHandle(event)) return;
    if (opts.preventDefault) event.preventDefault();
    handler(event);
  });
}
```

| Option | Khi dùng |
|--------|----------|
| `shouldHandle(event)` | Ủy quyền / lọc — **không** arm nếu false |
| `preventDefault: true` | Link tự xử lý (`#`, OAuth, scheme…) |
| `suppressClickThrough: true` | Sau **đóng overlay** từ pointer — chặn `click` tổng hợp rơi xuống trang (`suppressSyntheticClickThrough`, 500ms capture) |

| Cử chỉ | Kết quả |
|--------|---------|
| Nhấn → nhả trên nút | Handler (pointerup) |
| Nhấn → rê ra → nhả | Không chạy |
| Enter / Space / `el.click()` | Nhánh `click` |
| Chuột phải | Bỏ qua |

## B4. Quy tắc toàn site

- Nút / hit-area / toggle do JS → `bindActivate`, không `click` đơn độc.
- Link native không JS (vd. Zalo) → để native.
- Checkbox / `change` / `submit` / `input` / drag-drop → **không** ép pointerup (native + `change`).
- Overlay `touchmove` preventDefault → loại trừ nút.

## B5. Checklist pointer

1. Copy / load `pointer-activate.js` trước script UI
2. Đổi mọi `click` kích hoạt UI → `bindActivate`
3. Không double-fire (slide ±1)
4. Bàn phím + `el.click()` vẫn chạy
5. Touch + preventDefault trên cha: thử nút góc ngang

---

# Phần C — Admin / guest parity

**Mặc định:** UI và hành vi **giống nhau** khi đã login admin và khi là guest (cùng overlay, nút X, scroll, size, màu…).

**Admin chỉ được thêm:**
1. Viền trang đỏ (nhận biết phiên admin), và  
2. **Các mục quản lý được liệt kê cụ thể riêng** cho từng site (trong `PROJECT.md` / rule parity của repo đó) — template **không** gắn tên nút Quản lý cố định.

Login / Logout chỉ vào/ra phiên — không làm lệch UI trang/guest.

**Khi chỉnh UI:** user không nói “chỉ admin” → áp dụng **chung**. Chỉ lệch khi user nói rõ hoặc khi **bổ sung vào danh sách** mục quản lý của site.

**Cấm:** đổi kiểu nút X / overlay / scroll… chỉ vì đang login; chrome admin (vd. viền đỏ) đè lên UI chung.

---

# Phần D — Cửa sổ (window / popup)

**Thuật ngữ:** *popup* = *cửa sổ* = *window*. Trong docs ưu tiên **cửa sổ**; nói “popup” / “window” cùng nghĩa. *Overlay* thường theo quy trình dưới (trừ khi site ghi ngoại lệ).

## Quy tắc 1. Overlay và scrim

*(Tên cũ trong docs: D0 / Overlay-scrim-lock — cùng cụm mở/đóng.)*

**Phạm vi:** scrim, chặn click/tap, và `scrollTop` khi mở/đóng overlay · popup · cửa sổ. **Không** quy định kích thước panel (**cỡ + pad trong** = **Quy tắc 6**).

**Quẹt và lăn chuột:** để mặc định. Không `preventDefault` trên `touchmove` / `wheel` để chặn xuyên. Không `overflow: hidden` trên trang khi mở overlay.

**Mở overlay cha** (chưa có cụm nào):

1. **Scrim 50%** — `rgba(16, 28, 26, 0.5)` che viewport (Quy tắc 0). Scrim chặn click và tap xuyên.
2. **Panel** trên scrim. Panel chặn click và tap xuyên.
3. **Nhớ `scrollTop`.** Không khóa cuộn.

**Đóng overlay cha** (cụm cuối): phục hồi `scrollTop` đã nhớ **trước**, rồi gỡ panel và scrim.

**Overlay con** (đã có cụm cha): scrim 50% + panel, cùng chặn click/tap. Không nhớ và không phục hồi `scrollTop`. Đóng con chỉ gỡ cụm con. `scrollTop` trang chỉ do cha giữ.

**Busy** (`data-admin-busy`): không phải cửa sổ. Lớp phủ kín, nền chính là scrim 50%, card ở giữa, chặn click và tap. Không khóa cuộn, không nhớ `scrollTop`. Lưu hoặc Xóa **thành công:** tải lại section dưới busy → phục hồi `scrollTop` của cha → đóng overlay cha → tắt busy. **Thất bại:** chỉ tắt busy; cha và `scrollTop` giữ nguyên. Bảo trì (menu Bảo trì, không còn chạy lúc login) không có cha: kết thúc bằng tóm tắt ngay trong card busy + nút Đóng, Đóng thì tắt busy, không nhảy `scrollTop`. _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_

**Menu hẹp/TB:** không phải cửa sổ. Scrim trong suốt, chặn tap. Không nhớ `scrollTop`. Chi tiết Phần E.

**JS:** `js/d0-cluster.js` (`MintD0Cluster`) mở/đóng cụm. `js/page-scroll-lock.js` (`MintPageScrollLock`) chỉ nhớ và phục hồi `scrollTop` của cha. Menu dùng `[data-nav-scrim]` / `.site-nav-scrim`. Không dùng `box-shadow` thay scrim.

## D1. Mặc định (trừ khi site ghi ngoại lệ)

| Mục | Chuẩn |
|-----|--------|
| **Scroll** | Không khóa cuộn. Cha nhớ `scrollTop`, đóng thì phục hồi trước khi gỡ scrim. Con và busy không nhớ. Quẹt và lăn để mặc định. **Quy tắc 1 ≠ cỡ panel** (cỡ ở **Quy tắc 6**). |
| **Scrim** | Mặc định `rgba(16, 28, 26, 0.5)` — 50%, **trong viewport** (Quy tắc 0). **Ngoại lệ:** menu hẹp/TB = trong suốt. |
| **Nền cửa sổ** | `--paper: #fffcf7` (kem). |
| **Cỡ panel** | **Quy tắc 6** — hẹp+TB: inset **`1ch`** mỗi cạnh my-safe; rộng: **`2ch`**. |
| **Padding nội dung / header / footer** | **Quy tắc 6** — `--window-pad: 1ch`; chrome `admin-overlay__*` (mẫu Mint). |
| **X close** | Nút tròn góc **trên phải**; mở cửa sổ → **focus** X (Enter đóng nếu còn focus). |
| **Escape** | Luôn đóng cửa sổ đỉnh. Nếu nội dung **dirty** (text đổi / block thêm·xóa·đổi thứ tự…) → `confirm` native trước khi đóng (X hoặc Escape). |
| **Cascade** | Nhiều cửa sổ chồng: như stack tin — cái trên nhận focus; đóng → focus chuyển xuống lớp dưới. |
| **Footer** | Nút chữ nhật + chữ; canh giữa. **Thêm…** / **Lưu** → xanh `--teal`; **Sửa…** → da cam `--clay`; **Xóa…** / **Hủy** → đỏ `--rose`; **disable** → xám mờ. Gap `clamp(2ch, 0.5rem, 7ch)`; hẹp quá → `flex-wrap` 2 hàng. **Không** nút «Đóng» chữ nếu đã có X. |
| **Nút khối (form)** | Vuông; **cạnh = chiều cao** nút chữ nhật footer; nền xám; icon: mũi tên đen, thùng rác đỏ. |
| **Header** (ngoài X) | Cao = đường kính nút X; hình tròn / chữ nhật / icon / chữ — theo mô tả từng cửa sổ. |

**Dirty:** bất kỳ thay đổi form/nội dung chưa Lưu so với lúc mở (hoặc baseline sau Lưu).

### D1.1 — Admin: một overlay, list rồi form sửa (mẫu chung)

**Một cụm Quy tắc 1** (một `MintWindowStack` id, một `MintD0Cluster` id) — **không** mở overlay thứ hai cho form sửa. Trong panel: **list** ↔ **form sửa** (đổi body + foot).

**Đóng bằng X / Escape / Hủy = luôn quay về “bước trước”, không nhảy thẳng ra trang** (trừ khi đã ở bước cuối):

| Đang ở | Sau khi đóng (confirm OK nếu dirty) |
|--------|-------------------------------------|
| **Form sửa** (trong overlay quản lý) | **List** trong cùng overlay — *không* gỡ `MintWindowStack` / `MintD0Cluster` |
| **List** (overlay quản lý) | Đóng overlay → trang (section đã mở từ đó; xem `PROJECT.md`) |
| **Nhiều overlay chồng** (ít dùng admin) | Đóng lớp đỉnh → còn lớp dưới — **Quy tắc 1** + `MintWindowStack` cascade |

Kỹ thuật form→list: `onClose` handler trả **`false`** sau khi `onBackToList()` — `MintWindowStack` **không** `remove` entry; `pushAdminWindow` phải **truyền** `return` đó.

| Hành động | Đang **list** | Đang **sửa** |
|-----------|---------------|----------------|
| **X / Escape** | Đóng overlay quản lý (`onClose` không trả `false`) | Dirty → `confirm` native; Cancel → ở lại form; OK → **về list**, `onClose` trả **`false`** (giữ stack) |
| **Hủy** (foot form) | — | Cùng confirm dirty như trên; OK → về list |
| **Lưu** | — | Validate → busy → commit (site); xong về list hoặc đóng (ghi trong `PROJECT.md`) |

**JS (Mint — tái dùng khi thêm quản lý mới có form sửa):**

| Việc | API |
|------|-----|
| Thoát form / Hủy | `MintAdminEditInOverlay.leaveAdminSubform`, `requestCancelAdminSubform` |
| `onClose` stack khi X/Escape | `MintAdminEditInOverlay.onAdminManageOverlayClose` |
| Đăng ký stack | `MintAdmin.pushAdminWindow` (truyền **`return`** từ `onClose` — không bọc mất `false`) |
| Dirty + confirm | `MintWindowStack` + `isDirty` chỉ **khi đang sửa** |

**Mẫu trong repo:** quản lý **thông báo** (`js/admin.js`), **bài viết** (`js/admin-essays.js`). Copy `*EditInOverlayOpts()` + `exit*ToList()` + wiring `pushAdminWindow`.

## D2. Ngoại lệ phải liệt kê (từng site)

Mọi lệch cỡ / màu / scrim / không Escape… ghi trong `PROJECT.md` site đó.

**Mint Yoga & Coffee — đã chốt ngoại lệ:**
- **Popup thông báo / sự kiện** lúc vào trang: **giữ cỡ + màu như hiện tại** (không áp Quy tắc 6 inset / không ép `--paper` nếu panel đã có màu sự kiện).
- **Guest xem ảnh / xem bài viết:** scrim + `--paper` + pad chrome theo **Quy tắc 6** (khi migrate cỡ); **code hiện tại** vẫn full my-safe / 90% rộng — xem bảng «chưa migrate» trong Quy tắc 6. **Giữ:** không hàng nút footer; xem ảnh — nút duyệt ←→ và **không pad trong ảnh** (stage). Xem bài: header cố định, lưới 2 cột — trái title luôn cao 2 dòng, cùng họ chữ và cỡ với title popup thông báo; phải hàng nút A tròn (cùng đường kính X) và X, dưới là ngày đăng canh phải. 2 cột text|ảnh **không** đường ngăn; TB+rộng khe giữa cột = `--window-pad` (`1ch`).
- **Admin overlay:** pad trong đã khớp Quy tắc 6; **inset cỡ panel** chưa — migrate sau.

## D3. Checklist cửa sổ

1. **Quy tắc 1:** scrim 50% + panel chặn click/tap; cha nhớ `scrollTop` và phục hồi trước khi đóng; con không nhớ; không chặn quẹt/lăn  
2. Cỡ panel (**Quy tắc 6**): hẹp+TB inset `1ch`; rộng inset `2ch` (trừ ngoại lệ `PROJECT.md`)  
3. Nền `#fffcf7` (`--paper`) trừ ngoại lệ  
4. Header / body / footer + pad `1ch` (**Quy tắc 6**, mẫu `admin-overlay__*`)  
5. X phải + focus lúc mở; Escape (+ confirm nếu dirty)  
6. Cascade focus đúng lớp đỉnh  
7. Footer (nếu có): Thêm/Lưu xanh, Sửa cam, Xóa/Hủy đỏ, disable xám; nút khối vuông bằng cao footer; không nút Đóng trùng X  

**JS (Quy tắc 1):** `MintD0Cluster` — xem mục Quy tắc 1 ở trên. **JS stack:** `js/window-stack.js` (`MintWindowStack`) — Escape / dirty / focus X. **`scrollTop` cha:** `js/page-scroll-lock.js` (`MintPageScrollLock`).

**Không phải cửa sổ:** modal **busy** admin (`data-admin-busy`) — progress, scrim 50% của chính lớp đó; không áp checklist popup; Escape vẫn bị chặn khi busy chạy. Lưu/Xóa thành công theo Quy tắc 1. **Menu hẹp/TB** — Phần E (panel dưới header, không khung 90%/`--paper`/X góc cửa sổ).

---

# Phần E — Menu (nav)

Menu **không** phải cửa sổ Phần D. Ba case màn (xem `.cursor/rules/responsive.mdc`).

## E1. Hẹp + TB (≤900px)

| Mục | Chuẩn |
|-----|--------|
| **Mở** | Nút **Menu** trên header → panel; nút thành **X** khi mở. |
| **Panel** | `--nav-panel-top` = đáy header đang hiện (JS); sát mép dưới header (đầu trang cao lớn / cuộn thu gọn); full ngang; `--menu-teal-glass` 70%; chữ trắng; Login đỏ; nút Menu cùng glass. |
| **Scrim** | **Dưới đáy panel** (`--nav-scrim-top` JS); trong suốt, chặn tap; tap → đóng (không cuộn). |
| **Cuộn** | Không nhớ `scrollTop`. Scrim chặn tap/click xuyên. Quẹt và lăn để mặc định. |
| **Lưới** | **2 cột bằng nhau**, mỗi cột **3 mục** (trái: Về chúng tôi/Thông điệp · Lịch học · Thông báo; phải: Bài viết · Liên lạc · Login); mỗi mục **một dòng**. |
| **Chữ** | `white-space: nowrap`; dài hơn ô → `text-overflow: ellipsis` (`…`). `li` / `a`: `min-width: 0` / `max-width: 100%`. |
| **Đóng** | X / tap scrim / tap ngoài panel → đóng, không cuộn. Tap **logo/slogan** hoặc **nền header trắng** (menu đang mở) → đóng + `#home`. Tap mục → đóng + `scrollPageToSection`. Login/Logout → đóng + auth (+ logout: reload, `#home`). |

**Pad shell:** Quy tắc 2 — khung panel sát mép viewport (`left`/`right` 0). **Pad trong panel (Mint):** trái **`2.75ch`**, cạnh khác **`1.75ch`**; `column-gap` **1.75ch**; `row-gap` **1.5rem** giữa mục; chữ không pad thêm.

## E2. Rộng (≥901px)

| Mục | Chuẩn |
|-----|--------|
| **Kiểu** | **Một hàng chữ** trên header — **không** nút Menu, không panel/scrim. |
| **Thứ tự** | Trái → phải: Về chúng tôi/Thông điệp · Lịch học · Thông báo · Bài viết · Liên lạc · Login/Logout. Hẹp+TB vẫn lưới E1 (không đổi theo hàng này). |
| **Chữ** | `nowrap` + `ellipsis` nếu dài; hàng không wrap. |

## E3. Checklist menu

1. Hẹp/TB: nút Menu ↔ X; panel dưới header; 2 cột  
2. Mọi case: mục 1 dòng; dài → `…`  
3. Pad trong panel: trái **`2.75ch`**, cạnh khác **`1.75ch`**; shell vẫn full ngang (Quy tắc 2)  
4. `notch-lr-safe`: panel/header đã inset my-safe (Quy tắc 0)  
5. Mở → scrim chặn tap (trang vẫn cuộn); đóng đủ đường (X / scrim / link / overlay khác)  
6. Rộng: hàng chữ, không panel  

---

# Phần F — Cuộn tới section (trang)

Cuộn mục trang dùng helper chung (`scrollPageToSection` trong Mint: `js/main.js`).

## F1. Vị trí chuẩn

| Mục | Chuẩn |
|-----|--------|
| **Section thường** | Đỉnh band sát **mép dưới header** (`scroll-padding-top` = cao header; `scrollIntoView` `block: "start"`). |
| **Đầu trang** | `home` / logo → `scrollY = 0`. |
| **Liên lạc** (cuối) | Cuộn **cuối trang** (không chỉ đỉnh band). |
| **Đóng cửa sổ / overlay** | Quay về **section đã mở từ đó** (không nhảy chỗ khác). Chi tiết site: `PROJECT.md` / `.cursor/rules/consistency.mdc`. |

## F2. Resize / xoay — giữ section đang xem

Khi layout đổi theo bề ngang (3 case) hoặc xoay máy, cao section đổi → vị trí `scrollY` cũ **lệch** mục đang xem. Bắt buộc neo lại:

| Mục | Chuẩn |
|-----|--------|
| **Nhớ** | Spy section dưới mép header khi cuộn / khi menu gọi `scrollPageToSection`. |
| **Khi nào neo** | Đổi **bề ngang** (≥ vài px) hoặc `orientationchange`. |
| **Cách neo** | Sau refresh layout: `scrollPageToSection(id, "auto")` (có thể 2 lần: ngay + sau khi orientation/URL bar ổn). |
| **Không neo** | Chỉ đổi **cao** (thanh URL, bàn phím `visualViewport`). |
| **Popup mở** | Scroll đang lock → **bỏ qua** (không cuộn trang dưới). |

## F3. Checklist

1. Menu / hash / đóng overlay → `scrollPageToSection` (đỉnh sát header; liên lạc = cuối)  
2. Spy nhớ section đang xem khi cuộn  
3. Đổi bề ngang / xoay → neo lại cùng section (`auto`)  
4. Đổi cao alone / đang lock → không neo  

---

# Phần G — Tiêu đề (tin / bài)

Áp dụng ô **Tiêu đề** khi admin thêm/sửa **thông báo** và **bài viết**. View card bài: quy tắc hiển thị riêng (G2).

## G1. Nhập admin (form)

| Mục | Chuẩn |
|-----|--------|
| **Mốc** | Tối đa **90** ký tự (kể cả khoảng trắng). |
| **Ô nhập** | **Không** `maxlength` — gõ vượt được. |
| **Gợi ý lố** | Dòng «Dư **N** ký tự»: **N** = số ký tự **lố** so với 90. |
| **Chưa lố** | N = 0 → **ẩn** dòng. |
| **Đã lố** | N > 0 → hiện dòng **đỏ**; **Lưu** bị chặn (`alert` / không ghi). |

Mint: `MintBindTitleRemain` (`js/admin.js`); tin + bài cùng quy luật.

## G2. View (card bài viết)

Tiêu đề trên card: **luôn 2 dòng** cao (ngắn vẫn chừa chỗ); dài hơn → cắt `…` (`line-clamp: 2`, `min-height` 2×line-height).

## G3. Checklist

1. Form tiêu đề tin/bài: không `maxlength`; mốc 90  
2. «Dư N» = lố; ẩn khi N=0; đỏ khi N>0  
3. Lưu khi lố → chặn  
4. Card bài: title ≤ 2 dòng + `…`  

---

# Việc không làm (đã loại)

| Việc | Lý do |
|------|--------|
| Trừ safe cả 4 cạnh overlay full-màn | Tím đáy ngang (home indicator). |
| Overscan phủ cam | Loạn, không ổn định. |
| JS gán size/position fixed (kể cả visual offset) | Lệch hit; Chrome ≠ Edge. |
| Chỉ `click` + `touchmove` preventDefault | Chromium nuốt click khi tay rung. |
| Coi cam = scrollbar / `safe-bottom` ngang + short-edge | Sai. |
| Kích hoạt chính bằng `pointerdown` | Đóng nhầm khi rê tay. |

---

# Tóm tắt

**Kiến trúc:** nhẹ + ít ghi data → GH code/host/data; nặng hoặc hay Lưu/upload (ảnh/video) → GH code, CF host + data. Bàn Phần 0 từ đầu.

**Admin:** guest ≈ admin; chỉ thêm viền đỏ + các mục quản lý liệt kê riêng từng site.

**Quy tắc 0. my-safe:** viewport là viewport gốc trình duyệt; visual là visual viewport trình duyệt; my-safe chỉ suy từ viewport; nội dung + scrim/overlay chỉ trong my-safe; quy tắc sau không vi phạm.

**Quy tắc 2. Band / pad trang:** header · footer · menu popup · band = pad ngang 0; **khoảng cách dọc giữa band = 0**; band trong suốt; nền page theo site; hero không menu. Chi tiết trên.

**Quy tắc 3. Ba case màn:** hẹp ≤499 · TB 500–900 · rộng ≥901 (viewport); header/footer cùng cỡ; menu hẹp+TB vs rộng; layout trong trang theo case. Chi tiết trên + `responsive.mdc`.

**Quy tắc 4. Pad `.wrap`:** `0` trên/dưới · `1ch` trái/phải. **Quy tắc 5. Con `.wrap`:** pad mép wrap `0` + layout khít; ngoại lệ/`PROJECT.md`. Cháu không thuộc 5. **Quy tắc 6. Cửa sổ mẫu:** inset my-safe hẹp+TB `1ch` / rộng `2ch`; chrome trong như `admin-overlay__*`.

**Overlay / viewport:** `fixed` + pad `env(safe)` **cạnh ngắn** (CSS); không JS px size. Chi tiết Phần A.

**Quy tắc 1. Overlay và scrim:** cha = scrim 50% + panel chặn click/tap + nhớ `scrollTop`; đóng cha = phục hồi `scrollTop` rồi gỡ. Con và busy không nhớ `scrollTop`. Không chặn quẹt/lăn. Menu = scrim trong suốt. Chi tiết Phần D.

**Menu:** hẹp/TB = panel dưới header + 2 cột + scrim trong suốt (chặn tap, không nhớ `scrollTop`); rộng = hàng chữ. Mục 1 dòng + `…` nếu dài. Shell pad ngang 0 (Quy tắc 2). **Không** áp checklist cửa sổ D. Chi tiết Phần E.

**Cuộn section:** đỉnh sát header (`scrollPageToSection`); liên lạc = cuối trang. **Resize/xoay** (đổi bề ngang): neo lại section đang xem. Đổi cao alone / popup đang mở → không. Chi tiết Phần F.

**Tiêu đề tin/bài:** mốc 90; ô không `maxlength`; «Dư N» = ký tự lố (ẩn nếu N=0; đỏ nếu N>0); Lưu lố → chặn. Card bài: title ≤ 2 dòng + `…`. Chi tiết Phần G.

**Nút:** `bindActivate` (`pointerup` + `click` bàn phím). Checkbox/`change` giữ native.
