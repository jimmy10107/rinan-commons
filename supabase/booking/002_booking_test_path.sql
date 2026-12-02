-- 2026-12-02：場地預約系統先以測試版部署在 https://www.rinancommons.com/booking/test/（不公開、不收錄）。
-- site_url 改為「預約頁面網址」，Edge Function rinan-booking 用它組 Gmail 信件裡的審核、後台、查詢連結。
-- 正式上架、頁面搬回 /booking/ 時執行：
--   update rinan_booking.config set value = '"https://www.rinancommons.com/booking"' where key = 'site_url';
update rinan_booking.config
   set value = '"https://www.rinancommons.com/booking/test"',
       note  = '預約頁面網址（信件連結的基底；測試版 /booking/test，正式上架改 /booking）'
 where key = 'site_url';
