# Võ Lâm Lười 1.5.0 — Android + Windows (VPS)

Hai bản dùng chung bảng điều khiển và phần chạy trong game. App chạy game https://volamidle.pages.dev trong nhiều ô (WebView), dùng lại phần chạy trong game của **LuoiSpeed V1.0 (V11.20.1)**, thêm:

- **Chế độ chạy**: *Đầy đủ* (đăng ký nếu cần → đăng nhập → quà → chơi → ủy thác) hoặc *Chỉ đăng ký nhanh* các acc chưa đăng ký, có tick *rồi tạo nhân vật và ủy thác ngay*. Chọn chạy *Tất cả acc* / *chỉ acc chưa đăng ký* / *chỉ acc đã đăng ký*.
- **Đổi IP bằng OpenVPN**: đổi VPN ngay khi bắt đầu, sau đó cứ mỗi N acc (mặc định 3) đổi 1 lần (đổi lúc giữa 2 nhóm); acc nào lỗi (đăng ký / đăng nhập / ô bị đóng) → đổi VPN ngay rồi chạy lại các acc lỗi. Xoay vòng các cấu hình .ovpn đã tick; cấu hình nối không được → thử cái kế.
  - Android: cần app **OpenVPN for Android** (de.blinkt.openvpn). Lần đầu bấm OK cho phép Võ Lâm Lười điều khiển. Thêm tệp .ovpn ngay trong app (kèm tên/mật khẩu VPN nếu tệp cần).
  - Windows VPS: cần **OpenVPN** cho Windows (có OpenVPN GUI). Mở app bằng *Run as administrator* → app tự chạy openvpn.exe (ổn định nhất); không có quyền admin → nhờ OpenVPN GUI. Mỗi lần nối app tự thêm đường riêng cho IP đang Remote Desktop vào → **không bị văng khỏi VPS** khi VPN bật.
- **VPN Gate (Windows + Android)**: nút *⚡ Cài nhanh: tạo acc 3 acc / 1 IP* (Chỉ đăng ký nhanh, nhóm 3, đổi VPN Gate mỗi 3 acc, đổi chưa ra IP mới thì chờ 1 phút thử lại tối đa 5 lần). Android cần app OpenVPN for Android (lần đầu tick "I trust this application" → OK); đã thử thật trên máy ảo Android: 6/6 lần đổi ra IP mới (workflow *Thu VPN Gate Android*). Chọn Kiểu *VPN Gate* — app tự tải danh sách máy chủ miễn phí vpngate.net (như module Mộ Binh), nối OpenVPN trước, lỗi thì L2TP của Windows; mỗi lần đổi phải ra **IP mới chưa dùng trong 24 giờ** (không nối lại máy vừa dùng, bỏ máy ra trùng IP). Đã thử thật trên máy Windows của GitHub: 8/8 lần đổi thành công, 8 IP khác nhau, ngắt xong về IP gốc (workflow *Thu VPN Gate that*).
- **Đổi IP theo nhóm (proxy)**: mỗi nhóm (vd 3 acc) dùng 1 proxy riêng — nhóm 1 → proxy 1, nhóm 2 → proxy 2… Đổi lúc mọi ô đã đóng, kiểm IP xong mới mở nhóm. Proxy chết → tự dùng proxy kế. Hết proxy → dừng hoặc chạy IP thật (tùy chọn).
- **Xoay nhóm như LuoiSpeed**: mỗi nhóm 3–8 acc, chạy 1–180 phút/nhóm → ủy thác → đóng → nhóm kế. Có thể lặp lại từ đầu.
- **Đăng ký nhanh**: acc chưa có thì tự bấm "Đăng Ký" ở màn chào, điền tài khoản + mật khẩu.
- **Tạo nhân vật hệ Hỏa, giới tính Nữ** (đổi được hệ / giới tính trong Cài đặt). Trùng tên → tự thêm 2 chữ cái.
- **Vào phái khi đủ cấp 10**: chọn phái cho từng hệ (Kim: Thiếu Lâm / Thiên Vương, Mộc: Đường Môn / Ngũ Độc, Thủy: Nga My / Thúy Yên, Hỏa: Thiên Nhẫn / Cái Bang, Thổ: Côn Lôn / Võ Đang). Game không nhận phái ưu tiên (sai hệ) → tự thử phái đã chọn của hệ khác.
- **Bảng điểm Tiềm năng**: tỉ lệ Sức · Thân · Sinh · Nội theo khoảng cấp (mẫu Nội công / Ngoại công / Cân bằng / Máu trâu), tự cộng mỗi lần có điểm.
- **Bảng điểm Kỹ năng**: danh sách ưu tiên + cấp tối đa, quét tên kỹ năng từ ô đang chơi. Cộng ngay sau khi vào game và cứ 10 phút một lần trong lúc chơi.
- **Thẻ Giao Dịch trước khi đổi KNB**: kiểm thẻ còn hạn; chưa có thì mua (200 KNB khóa) và bấm Dùng trong túi, rồi mới đổi vạn → KNB thường. Không bật được thẻ (dưới cấp 100, thiếu KNB khóa…) → giữ vạn hoặc vẫn đổi ra KNB khóa (tùy chọn). Nhớ giờ mua thẻ từng acc, không mua lại trong 23 giờ.
- **Nhận quà / đổi KNB, mở Hồng Bao / Đại Hồng Bao** (lệnh `daily` / `hbAll` của bản PC), **ủy thác** cuối nhóm.
- Mỗi acc 1 hồ sơ WebView riêng (như `persist:acc_…` của bản PC), mật khẩu mã hóa bằng Android Keystore.
- Chạy nền bằng thông báo thường trực, giữ CPU + Wi-Fi.

## Build
Đẩy mã lên GitHub → tab **Actions** → lần chạy mới nhất có 2 gói:
- **VoLamLuoi-apk** → giải nén → cài `app-release.apk` (Android).
- **VoLamLuoi-windows** → `VoLamLuoi-Windows-1.4.0-x64.zip` (giải nén, chạy `VoLamLuoi.exe`) hoặc bản `.exe` chạy ngay không cần giải nén. Esc trong ô game = về bảng điều khiển, F12 = công cụ soi.

## Build APK

### Cách 1 — GitHub (không cần cài gì)
1. Tạo repo mới trên GitHub, đẩy toàn bộ thư mục này lên.
2. Tab **Actions** → "Build APK" tự chạy (hoặc bấm *Run workflow*).
3. Xong (~5 phút) → mở lần chạy → tải **VoLamLuoi-apk** → giải nén → cài `app-release.apk` lên điện thoại.

### Cách 2 — Android Studio
1. Mở thư mục này bằng Android Studio (Ladybug trở lên), chờ Gradle tải xong.
2. *Build › Build APK(s)*. APK ở `app/build/outputs/apk/`.

Nếu sửa `core/` hoặc `tools/addon/`, chạy `node tools/bundle.js` để gói lại `app/src/main/assets/game/vll-game.js` (Cách 1 tự làm bước này).

Khóa ký `app/vll.jks` (mật khẩu `vllandroid`) cố định → bản build sau cài đè lên bản trước, không mất danh sách acc. Đây là app tự cài, không đưa lên CH Play.

## Cấu trúc
| Phần | Tệp |
|---|---|
| Phần chạy trong game (gốc LuoiSpeed) | `core/*.js` |
| Đăng ký nhanh, tạo nhân vật, Soi | `tools/addon/10-dangky-taonv.js` |
| Thay `require('electron')` bằng cầu nối Android | `tools/electron-shim.js`, `tools/bundle.js` |
| Bảng điều khiển + bộ xoay nhóm | `app/src/main/assets/ui/` (`engine.js` = điều phối) |
| Android (Java) | `app/src/main/java/vn/hungle/vll/` (`OpenVpnMan.java` = điều khiển OpenVPN for Android qua AIDL) |
| Windows (Electron) | `windows/` (`main.js`, `vpn-win.js` = OpenVPN Windows, `vpngate.js` = VPN Gate); CI chép `ui/` + `vll-game.js` vào khi build |

## Giới hạn
- Cần **Android 8+** và **Android System WebView / Chrome bản mới** (có hồ sơ nhiều tài khoản). Máy cũ báo cảnh báo ở đầu app.
- Mỗi ô là một trình duyệt: 4 ô cần máy ~6 GB RAM, 8 ô cần ~8–12 GB. Thiếu RAM Android sẽ đóng ô (nhật ký ghi "ô game bị Android đóng").
- Tắt tối ưu pin cho app. Tắt màn hình lâu một số máy vẫn hạn chế vẽ game — bật "Giữ màn hình sáng" nếu cần.
- **Màn Đăng Ký và Tạo nhân vật được dò theo chữ trên nút** (chưa đối chiếu giao diện thật). Không thấy nút → lưu **bản Soi** → Nhật ký › *Gửi bản Soi* để chỉnh lại cho đúng.
- Proxy: **HTTP / SOCKS5** (áp cho cả app). Mọi proxy SOCKS5 (có hoặc không user:pass) đi qua cổng nội bộ 127.0.0.1 của app, nút Kiểm tra đi cùng đường với ô game và báo rõ lỗi (sai user:pass, proxy đòi mật khẩu, proxy chết…). Kiểu *Tự nhận*: dòng không ghi `http://` / `socks5://` thì app tự thử SOCKS5, không phải thì HTTP.
- OpenVPN đổi IP cho **cả máy**: các ô đang mở mất kết nối một lúc khi đổi → app chỉ đổi giữa 2 nhóm (mọi ô đã đóng).
- Chưa có: Bảng tổng đầy đủ, lịch Boss HK / Dã Tẩu / Tháp như bản PC, Discord, bản vá `.vlp`, module `.vlm`.

## Kiểm thử (trên máy làm việc, game giả lập)
- `python3 tools/test/test-game.py` — phần chạy trong game: đăng ký, đăng nhập, tạo nhân vật Hỏa/Nữ, chọn nhân vật, Soi.
- `node tools/test/test-engine.js` — bộ xoay nhóm.
- `python3 tools/test/test-ui.py` — bảng điều khiển trên khung điện thoại.
- `node windows/test/test-win.js` — bản Windows (OpenVPN + main.js với Electron giả).
- `python3 tools/test/test-game-v4.py` — Thiếu Lâm: tự cộng kỹ năng theo phái, tự chọn chiêu chính, tự tổ đội 8 acc.
- `node windows/test/test-relay.js` · `sh tools/test/java-relay/run.sh` — cổng SOCKS5 nội bộ (Windows / Android) với proxy giả có / không mật khẩu, tự nhận kiểu proxy.
