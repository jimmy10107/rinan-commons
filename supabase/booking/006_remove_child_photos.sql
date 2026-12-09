-- 2026-12-09：空間照片輪播拿掉兩張拍到兒童臉部的照片（室內放映、戶外團體大合照），使用者確認後移除。
-- 室內剩 5 張、戶外剩 2 張；其他照片和順序不變。照片檔也一併從 public/images/booking/ 刪除。
-- 以 src 篩選，重複執行不會出錯。

update rinan_booking.spaces s
   set details = jsonb_set(s.details, '{photos}', coalesce((
         select jsonb_agg(p order by ord)
           from jsonb_array_elements(s.details -> 'photos') with ordinality as t(p, ord)
          where p ->> 'src' not in ('/images/booking/indoor-screening-1280.webp', '/images/booking/outdoor-group-1280.webp')
       ), '[]'::jsonb))
 where s.details ? 'photos';
