# Template: kích hoạt UI bằng `pointerup` (không dựa `click` cho touch)

Chốt từ Mint Yoga & Coffee: nút X overlay ảnh trên Edge/Chrome iOS (màn ngang) — `insideHit YES` nhưng đóng ngẫu nhiên vì **`click` bị nuốt**. Dùng làm **template** khi làm site khác.

Helper trong repo: `js/pointer-activate.js` → `bindActivate(el, handler, options?)`.

---

## 1. Bệnh

| Điều kiện | Hệ quả |
|-----------|--------|
| Lắng **chỉ** `click` để kích hoạt nút | OK trên desktop / Safari thường |
| Có `touchmove` + `preventDefault()` (khóa scroll overlay, kéo, …) | Chromium (Edge/Chrome trên iOS) **hủy** synthetic `click` nếu tay rung nhẹ giữa down→up |
| Cầm ngang, tay ôm cạnh nút | Rung nhiều hơn → lúc được lúc không; đứng / grip khác → gần như luôn OK |

**Không phải** lệch hit/vẽ: `elementFromPoint` vẫn là nút; chấm debug khớp tâm X.

Safari thường vẫn sinh `click` → dễ tưởng “chỉ Edge/Chrome lỗi hit”.

---

## 2. Thuốc

1. **Kích hoạt chính = `pointerup`** trên phần tử (nhả ngón / nhả chuột trái).
2. **Giữ `click` chỉ cho bàn phím** (Enter/Space) và `el.click()` programmatic — **không** chạy handler hai lần sau một tap.
3. Nếu có `touchmove` + `preventDefault` trên cha: **bỏ qua** khi target là nút (`closest` nút đóng / nav).

Không dùng `pointerdown` để kích hoạt chính (đóng nhầm khi rê tay ra).

---

## 3. Helper mẫu (`bindActivate`)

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
      event.preventDefault(); // tránh double (đặc biệt <a>)
      return;
    }
    if (opts.shouldHandle && !opts.shouldHandle(event)) return;
    if (opts.preventDefault) event.preventDefault();
    handler(event);
  });
}
```

### Options

| Option | Khi dùng |
|--------|----------|
| `shouldHandle(event)` | Ủy quyền / lọc (vd. chỉ khi `closest('[data-close]')`) — **không** arm flag nếu false |
| `preventDefault: true` | Link tự xử lý (`#`, OAuth, scheme…) |

### Hành vi mong muốn

| Cử chỉ | Kết quả |
|--------|---------|
| Nhấn nút → nhả trên nút | Chạy handler (pointerup) |
| Nhấn nút → rê ra ngoài → nhả | Không chạy (pointerup không còn trên el) |
| Enter / Space trên `<button>` | Chạy qua nhánh `click` |
| `el.click()` trong code | Chạy qua nhánh `click` |
| Chuột phải | Bỏ qua |

---

## 4. Quy tắc toàn site

- Mọi **nút / hit-area / toggle UI** do JS điều khiển → `bindActivate`, **không** `addEventListener('click', …)` đơn độc.
- Link thuần không JS (vd. Zalo `https://…`) → để native, không bọc nếu không cần.
- `change` / `submit` / `input` / drag-drop → giữ sự kiện riêng (không đổi thành pointerup).
- Overlay có `touchmove` preventDefault → loại trừ nút trong listener đó.

---

## 5. Checklist copy sang project khác

1. Thêm `pointer-activate.js` (hoặc copy hàm trên).
2. Load **trước** các script UI.
3. Đổi mọi `click` kích hoạt UI → `bindActivate`.
4. Kiểm tra: không double-fire (đặc biệt bước slide ±1).
5. Kiểm tra bàn phím + `el.click()` programmatic.
6. Touch + `preventDefault` trên cha: thử nút góc (ngang, tay ôm cạnh).

---

## 6. Liên quan

- Safe-area / overlay full-màn: `docs/my-safe-viewport.md` (cùng stack iOS Edge/Chrome).
- Code site này: `js/pointer-activate.js`, gọi từ `main.js` / `bot.js` / `admin.js`.
