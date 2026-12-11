-- 2026-12-11：場地預約系統正式上架，頁面從 /booking/test/ 搬到 https://www.rinancommons.com/booking/。
-- Edge Function rinan-booking 用 site_url 組 Gmail 信件裡的審核、後台、查詢連結；之後寄出的信都指向 /booking。
-- 已經寄出的舊信（/booking/test/review?t=…）由網站 next.config.ts 轉址到 /booking/review?t=…，仍然可以用。
-- 退回測試路徑時執行：
--   update rinan_booking.config set value = '"https://www.rinancommons.com/booking/test"' where key = 'site_url';
update rinan_booking.config
   set value = '"https://www.rinancommons.com/booking"',
       note  = '預約頁面網址（信件連結的基底；2026-12-11 正式上架為 /booking）'
 where key = 'site_url';
