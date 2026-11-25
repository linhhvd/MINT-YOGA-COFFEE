# Mint Yoga & Coffee

Trang giới thiệu phòng tập yoga tại Tân Phú, TP.HCM. Thay site Google Sites tại mintyogacoffee.com bằng trang tĩnh, rồi xuất bản qua GitHub Pages và trỏ tên miền sẵn có.

## Stack

- HTML, CSS, JavaScript thuần. Không framework, không bước build.
- Một trang `index.html`, các mục menu cũ là các section.
- **Backend mỏng:** một Cloudflare Worker `mint-oauth-exchange` — `POST /exchange` (OAuth admin) + `GET /bot` (Mint Bot → Gemini; secret `GEMINI_API_KEY_1/2`). Không dùng Google Apps Script nữa (`bot/Code.gs` chỉ tham chiếu).
- **Admin:** Pages + file trong repo; GitHub OAuth (owner) + Worker `/exchange`. Menu: **Login** / **Logout**. Đã login → viền đỏ 2px. (1) **Quản lý ảnh**; (2) **Quản lý thông báo**; (3) **Quản lý lịch học**. Chi tiết overlay như trước. Cấu hình: `js/admin-config.js`; callback `admin-oauth.html`.

## Chạy / xem

```powershell
python -m http.server 5500
```

Mở http://127.0.0.1:5500/

## Module map

- `docs/site-template.md` — **template duy nhất** (vùng màn / my-safe-viewport + `pointerup` / `bindActivate`); helper `js/pointer-activate.js`. Overlay ảnh + admin gallery cùng quy luật size/scroll.
- `index.html` — toàn bộ nội dung
- `css/styles.css` — giao diện
- `js/main.js` — menu, lịch đọc từ `data/lịch học/lịch học.csv`
- `js/bot.js` — Mint bot UI; gọi Worker `GET /bot`. Lịch client đọc `data/lịch học/lịch học.csv`.
- `data/lịch học/lịch học.csv` — bảng lịch học trên trang và cho Mint bot (admin sửa qua overlay)
- `data/prompt min bot.txt` — prompt và thông tin phòng tập (Worker đọc từ Pages khi trả lời)
- `workers/github-oauth-exchange/` — Worker: `/exchange` + `/bot` (`gemini-3.1-flash-lite`, BÂY GIỜ VN, xoay 2 key secret). README deploy + `wrangler secret`.
- `bot/Code.gs` — DEPRECATED (tham chiếu); không deploy Apps Script.
- `img/logo-white.png` — logo trắng trên header khi đầu trang. `img/logo-teal.png` — logo `#0D9488` khi header cuộn/thu gọn và ở footer. `img/logo-mint.png` giữ trong repo.
- `img/mint-bot.png` — robot xanh lá mint, lá có cuống ở trên đầu, lắc sau mỗi lần chớp mắt, nền trong suốt, nút giữa mục liên lạc
- `img/favicon.png` — icon tab

## Quyết định

- **Đồng bộ toàn trang:** UI/hành vi tương tự → dùng cùng quy luật (pad, overlay, nút, band, scroll…). Agent **hỏi user trước** khi làm nếu phát hiện pattern đã có / có thể reuse (xem `.cursor/rules/consistency.mdc`).
- **Admin = guest (parity):** UI/action giống nhau trừ danh sách “admin có thêm”. Hiện: (1) viền trang đỏ 2px; (2) **Quản lý ảnh**; (3) **Quản lý thông báo**; (4) **Quản lý lịch học**. User chỉnh **không** nói “chỉ admin” → áp dụng chung. Viền đỏ **không** đè overlay/nút chung (z dưới `--overlay-shell-z`). Rule: `.cursor/rules/admin-guest-parity.mdc`.
- **Màu CSS:** biến trong `:root` — `--rose` (đỏ đậm: viền admin, nút nguy hiểm/Quản lý ảnh), `--rose-muted` (đỏ mờ: Login/Logout, chữ lỗi), `--rose-soft` (nền đỏ nhạt nếu cần). Teal/clay/ink giữ `--teal` / `--clay` / `--ink`. Login → `Login`; đã login → `Logout (user)`.
- Không bịa bài viết. Chỉ đưa chữ đã đọc được trên site cũ. Ba bài dạng ảnh (Drishti, lời tri ân, liên kết cơ thể) chưa đưa lên trang.
- Body thông báo / bài viết / popup: Markdown GFM + DOMPurify. Đậm `**…**`, nghiêng `*…*`, list `- …`, blockquote `> …`. Màu: `{xanh}…{/xanh}` / `{do}` / `{cam}` / `{tim}` / `{mo}`. Cheatsheet: `data/bài viết/0 sample.txt` và `data/thông báo/0 sample.txt`.
- **Thông báo:** một file `data/thông báo.json` — mảng **mới→cũ**; mỗi phần tử `{ id, title, date:"d/m/y", body, expires?, color? }` (`color` = `G`|`P`|`O` cho popup sự kiện; có `expires` không màu → popup thông báo kem). UI card/popup giữ như trước. Hiện 3 tin mới nhất; tin cũ chưa vào cửa sổ cho đến khi nhấn. Tin thứ 4+ luôn chữ xám (title/body, đóng/mở, mọi màn). Chữ “Xem thông báo cũ hơn…” / “Thu gọn…” **ngoài** band, sát dưới (như bài viết). Hẹp: một cột; tối đa 1 card mở. Load: 3 card (mới nhất mở + 2 đóng), band cao theo nội dung. Xem cũ: đóng hết card đang hiện, hiện thêm mọi tin cũ (đóng); cao band = cao trước xem cũ + 3.5 card đóng (thừa cuộn); cuộn trang tới `#thong-bao` và cuộn band tới tin thứ 3 (trong 3 tin đầu). Thu gọn: về đúng trạng thái load + cuộn trang tới `#thong-bao`. Mọi card mở body tối đa 15 dòng. TB+rộng: hai cột — lead trái luôn mở, cao theo nội dung đủ chứa (tối thiểu ≈ 4.5 card đóng; **không** phụ thuộc số card phải; nội dung ngắn hơn min thì title+body canh giữa dọc) + nhãn “Mới nhất”; cửa sổ phải (card thu nhỏ) cao **bám theo** lead; body card mở tối đa ≈ 10 dòng; nhấn xem cũ nhét/lấy card (giữ scroll), cột phải cuộn; cùng lúc một card phải mở. Mọi case: trước “Xem thông báo cũ hơn…” / “Thu gọn…” đóng card đang mở (hẹp mọi card; TB+rộng chỉ cột phải). Lead **không** viền mint. `#thong-bao` padding-bottom = ½ section (2.25rem), như bài viết.
- Bài viết: `_list.csv` `title;ngày;file;file;…` (txt/jpg/png/gif/webp/mp4, không giới hạn), nạp dòng cuối → đầu, fetch song song. Card: ảnh đầu (webp/jpg…) + text đầu (cắt); chỉ mp4 → thumb logo xám; cao 22rem; có media thì ngang ảnh/text **65/35** (trên/dưới), đứng **50/50** (trái/phải), ảnh `cover` (crop một chiều); phẳng — nền trong suốt, chỉ viền trên, không bo góc; TB+rộng cột không ngăn (chỉ khoảng thở). Overlay hẹp: file theo thứ tự CSV; TB+rộng: trái txt, phải ảnh/video; khoảng hở đứng giữa các phần trong mỗi cột đều nhau (`gap`). Thiếu file: `<not found>` / `<img not found>` / `<mp4 not found>`. Lưới 1/2/3 cột; hở đứng giữa card = 0, hở ngang giữ. Band cao = số hàng đang hiện + ⅕ card (trần 3 hàng + ⅕); chữ “Xem thêm bài viết…” / “Thu gọn…” ngoài band, sát dưới — chỉ hiện khi có hàng 4+; `#bai-viet` padding-bottom = ½ section (2.25rem); chưa nhấn thì card dư chưa vào band; nhấn nhét vào (giữ scroll → lộ ~⅕ card mới, user tự cuộn tiếp) / nhấn nữa lấy ra; band > 3 hàng thì cuộn.
- Lịch học lấy từ `data/lịch học/lịch học.csv`. Chỉ Ms. Thủy Tiên. Không ghi Yoga 1 hay Yoga 2. Mint bot chỉ dùng `data/prompt min bot.txt` và CSV lịch, không đọc Google Sheet. Hẹp + trung bình: xếp từng ngày. Rộng: bảng tuần như hiện tại.
- Giao diện **ba** case: hẹp ≤390px (iPhone thường dọc), trung bình 391–1023px, rộng ≥1024px (iPad thường ngang / laptop). Header/footer: logo–slogan–kích thước giống nhau; menu hẹp+TB = nút (panel fixed dưới header; đóng bằng X header / tap scrim / khi mở bất kỳ popup·overlay), hẹp 2 cột (trái: Về chúng tôi / Lịch / Thông báo; phải: còn lại); TB mở = 1 cột; rộng = hàng chữ **2 cột** như hẹp (không nút Menu). Khi chỉnh UI chưa nói rõ 3 case → hỏi lại. `viewport-fit=cover` + `env(safe-area-inset-*)` trên từng header/footer/band — nền safe-area **cùng màu** band đó; chữ/scroll né notch. Cuộn tới section (mọi màn): đỉnh band sát header trắng, không lộ phần trước; `#lien-lac` cuộn cuối trang. Root `html` font-size 115% — chữ toàn trang ≈ +15% so với mặc định trình duyệt.
- Nền section xen kẽ mọi màn hình: Về chúng tôi `#e7e1d4` → Lịch `#f3efe6` → Thông báo `#e7e1d4` → Bài viết `#f3efe6`; Liên lạc `#143833`.
- Popup từ `_list.csv` khi còn `;ngày hết hạn` và còn hạn (sau 5s, tối đa 3 mới nhất): không `;màu` → kicker “Thông báo”, nền kem như card tin; có `;G|P|O` → kicker “Sự kiện”, xanh mint (gradient mint đậm) / tím / cam (gradient về đen) + chiếu sáng. Scrim `rgba(16,28,26,0.25)` (mờ hơn ảnh). Chỉ đóng bằng nút X. Hẹp giữ cỡ chữ; TB+rộng ≈ 1.4×. Cascade: đáy ngang, card trên thấp hơn (bước 0.5rem). Kicker “Thông báo/Sự kiện” luôn góc trên trái; chỉ title/date/body căn giữa dọc khi không tràn. Card tin + popup hiện “Ngày đăng d/m/y” (nghiêng, nhỏ); không hiện ngày hết hạn. File thiếu: `<not found>` / `<img not found>` (nghiêng, nhỏ, mờ).
- Về chúng tôi: thư cô Thủy Tiên, video, rồi card ảnh hoạt động. Hẹp+TB một cột; rộng hai cột (trái thư; phải video + card ảnh). Video/ảnh cao cố định rem (+¼). Hẹp: thư 30rem, cuộn trong panel; band = thư+video+rail. TB+rộng: thư (và band) **cao đủ nội dung**, không cắt/cuộn trong ô thư (rộng: video 17.5rem, ảnh 20rem). Chân dung `data/Cô Thủy Tiên.jpg` góc phải trên thư, chữ wrap trái/dưới (mọi màn). Ảnh/video theo năm trong `data/ảnh hoạt động/{năm}/` (jpg/png/gif/webp/mp4; admin upload `0001.webp`…; không để trong `img/`). Root `_list.txt` = folder năm (mới→cũ); mỗi năm có `_list.txt` media. Mỗi năm một card (phẳng: nền trong suốt, chỉ viền trên, không bo góc). Overlay ảnh: `fixed; inset:0` + pad `env(safe)` **chỉ cạnh ngắn** (CSS class đứng/ngang) — không JS px size (tránh lệch hit Chrome≠Edge). Nền `--paper`; backdrop `--bg-deep`. Gap nền ngoài đo được chấp nhận. Chi tiết: `docs/site-template.md`. tên năm góc trái trên (như badge card). Hẹp+TB: rail cao theo số năm, trần 3 card (hẹp 4 thumb; TB 6); cuộn khi > 3 năm. **Rộng:** cột media cao = ô thư (đáy ngang nhau); rail max = phần còn lại dưới video (không trần 3 card), thừa cuộn (6 thumb). Hở đứng giữa card = 0; hết mép trình duyệt tự nối trang (không JS scroll-chain). Thumb random đổi 15s chỉ card đang trong viewport, URL không cache-bust (video trên card = logo xám mờ nhỏ + nút play, không frame video); bấm card mở overlay năm đó (ảnh/mp4/webp; đứng/ngang theo cao/rộng cửa sổ; popup không logo — CSS slide như trước khi thử logo popup). Overlay: timeline đủ, DOM lazy đang xem ±3; một ảnh giữa ô (không lộ ảnh lân cận); cũ hơn ngang=phải / đứng=dưới; contain fit cạnh lớn, pad mỏng; mũi tên mới hơn mint đậm, cũ hơn xám mờ (ẩn khi hết đầu/cuối hướng); đứng vuốt dọc / ngang vuốt ngang, kéo theo tay; hết năm ô chữ năm, vuốt thêm sang năm (list mới→cũ; bỏ qua năm không mở). Lỗi list (đồng bộ `<>` như tin/bài): không list năm → không card, rail cao 0; năm không folder → card `<folder not found>` không mở; list file rỗng → `<empty>` không mở; có tên file → thumb/popup file OK hoặc `<tên.ext not found>`.
- Mục liên lạc: nút tròn hai bên (3 trái + 3 phải, mọi màn), Mint bot ở giữa, không vòng tròn, chớp mắt định kỳ. Icon nút = CSS `background-image` (không `<img>`). Tel: native + synthetic `<a>.click()`. Zalo: `https://zalo.me/…` native. Messenger iOS: `fb-messenger://user-thread/{pageId}` (không fallback `m.me` — tránh kẹt Safari); desktop giữ `m.me`. Footer có link số. Test trên https://linhhvd.github.io/MINT-YOGA-COFFEE/ (`mintyogacoffee.com` vẫn Google Sites). Đỉnh robot ngang đỉnh nút điện thoại. Ô “Chat với Mint Bot” nằm ngay dưới, hở thêm vài pixel, bề ngang vừa chữ, bấm được như robot. Band thu: cao giống nhau mọi màn (`calc(20.45rem * 0.75)`); nút/bot/khoảng cách cùng cỡ mọi màn (không thu hẹp); cụm bot + chữ Chat căn giữa dọc ô xanh. Band nở: từ dưới lên, đỉnh gần sát chân header trắng (cao = visualViewport − đáy header), mọi màn; nút tròn ẩn; ô chat trong band, lề trái/phải = ½ lề trên/dưới. Robot thu nhỏ vào góc chat. Góc trên phải ô chat có nút tròn dấu trừ. Bấm ra ngoài thì thu. Khi nở trang cuộn để đáy band sát đáy viewport; đóng thì chat thu trước, band thấp dần, cuộn về chỗ cũ. Địa chỉ và Chị Thủy Tiên ở footer.

## Xuất bản

- Bản mới: https://linhhvd.github.io/MINT-YOGA-COFFEE/ (Pages, nhánh `main`).
- Đã gỡ custom domain và xóa `CNAME` để `github.io` không chuyển sang Google Sites.
- `mintyogacoffee.com` vẫn là Google Sites. DNS GoDaddy giữ nguyên cho đến khi chuyển site.
- Khi chuyển tên miền: thêm lại `CNAME` với `mintyogacoffee.com`, gắn custom domain trên Pages, rồi sửa DNS.
