# Auro POS v1.0.5 alpha

App bán hàng cài được trên Android và iOS (PWA). Bản thử, chỉ nối với bản sao Google Sheet "v1.0.5 alpha", không nối với bản đang bán hàng.

- `config.js`: địa chỉ web app của script bản thử.
- `sw.js`: tăng `VERSION` mỗi lần đổi giao diện, để máy đã cài nhận bản mới.
- `apps-script/alpha.js`: cổng kết nối, thay cho `doGet` cũ trong `Mã.gs` của bản sao. `build.js` ghép hai phần.

Không đưa dữ liệu bán hàng, mã PIN hay Script Properties vào repo này.
