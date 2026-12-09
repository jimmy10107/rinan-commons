-- 2026-12-09：使用者決定照片都保留，把 006 拿掉的兩張（室內放映、戶外團體大合照）放回去，照片清單恢復成 005 的內容與順序。
-- 照片檔已先放回 public/images/booking/ 並部署，再套用這個 migration，避免網站出現破圖。

update rinan_booking.spaces
   set details = jsonb_set(details, '{photos}', jsonb_build_array(
     jsonb_build_object('src', '/images/booking/indoor-hall-1280.webp', 'alt', '晚上的室內空間：綠色長椅、棧板座椅和沙發，後方是展覽'),
     jsonb_build_object('src', '/images/booking/indoor-screening-1280.webp', 'alt', '用投影機在室內放映，大家坐在長椅上看'),
     jsonb_build_object('src', '/images/booking/indoor-benches-1280.webp', 'alt', '室內的綠色長椅、沙發和棧板座椅'),
     jsonb_build_object('src', '/images/booking/indoor-lounge-1280.webp', 'alt', '室內一角：沙發、棧板桌和展覽看板'),
     jsonb_build_object('src', '/images/commons-interior-800.webp', 'alt', '沒有擺設時的室內空間：長形的白色空間，藍綠色牆腳和大窗戶'),
     jsonb_build_object('src', '/exhibit/panels.webp', 'alt', '室內空間佈置成展覽的樣子，牆上貼滿展板')
   ))
 where id = 'indoor';

update rinan_booking.spaces
   set details = jsonb_set(details, '{photos}', jsonb_build_array(
     jsonb_build_object('src', '/images/booking/outdoor-event-1280.webp', 'alt', '在戶外空間辦活動，旁邊就是火車經過'),
     jsonb_build_object('src', '/images/booking/outdoor-group-1280.webp', 'alt', '活動參加者在戶外空間的大合照'),
     jsonb_build_object('src', '/images/commons-exterior-800.webp', 'alt', '戶外休憩區：木棧板平台、長椅和樹')
   ))
 where id = 'outdoor';
