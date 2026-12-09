-- 2026-12-09：使用者要求戶外休憩區的輪播拿掉「木棧板平台、長椅和樹」那張照片（/images/commons-exterior-800.webp）。
-- 只從預約頁的照片清單移除；這張照片首頁也有用，檔案本身保留不刪。

update rinan_booking.spaces s
   set details = jsonb_set(s.details, '{photos}', coalesce((
         select jsonb_agg(p order by ord)
           from jsonb_array_elements(s.details -> 'photos') with ordinality as t(p, ord)
          where p ->> 'src' <> '/images/commons-exterior-800.webp'
       ), '[]'::jsonb))
 where s.id = 'outdoor'
   and s.details ? 'photos';
