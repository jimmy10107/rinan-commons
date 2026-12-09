const libraryUrl = "https://www.rinancommons.com/library/";
const logoUrl = "https://www.rinancommons.com/images/rinan-commons-circle-logo.png";

/** Build both email alternatives without accepting arbitrary HTML, links or names. */
export function verificationMail(code, purpose = "login") {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) throw new TypeError("Invalid verification code");
  if (!["register", "login"].includes(purpose)) throw new TypeError("Invalid verification purpose");
  const registering = purpose === "register";
  const action = registering ? "註冊借書會員" : "登入借書會員";
  const title = registering ? "確認你的會員註冊" : "歡迎回到稻站借書";
  const subject = registering ? "日南稻站｜借書會員註冊驗證碼" : "日南稻站｜借書會員登入驗證碼";
  const intro = `我們收到一筆使用這個信箱${action}的申請。請回到剛剛開著的借書頁面，輸入下方 6 位數，完成信箱驗證。`;
  const text = `日南稻站 Rinan Commons｜借書會員
在往返之間，認識日南。

${title}

你好，
${intro}

你的驗證碼：${code}
有效時間：10 分鐘。每組驗證碼只能使用一次。

接下來怎麼做？
1. 回到你剛剛開著的稻站借書頁。
2. 在「信箱驗證碼」輸入上方 6 位數。
3. 驗證成功後，就能選書或查看自己的借閱紀錄。

官方借書網址：${libraryUrl}
請先確認網址是 www.rinancommons.com，再輸入驗證碼。
如果沒有申請這次${action}，不必回覆，直接忽略這封信即可。
請勿把驗證碼轉寄或提供給其他人。稻站不會要求你提供 LINE 密碼、信用卡資料，或為這次驗證付款。
驗證碼過期時，請回借書頁重新申請。

這是日南稻站借書系統寄出的帳號驗證通知。若需要協助，請從官網確認稻站的聯絡方式。
日南稻站 Rinan Commons
${libraryUrl}
`;
  const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#f2f0eb;color:#231f20;font-family:Arial,'Noto Sans TC','Microsoft JhengHei',sans-serif;-webkit-text-size-adjust:100%;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">日南稻站借書會員${registering ? "註冊" : "登入"}申請，請於 10 分鐘內回到原頁面完成驗證。</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f0eb;"><tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #dedbd3;border-radius:24px;overflow:hidden;">
      <tr><td style="padding:28px 24px 22px;border-bottom:1px solid #e7e3da;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td width="80" valign="middle" style="padding-right:18px;">
            <div style="width:72px;height:72px;border-radius:50%;overflow:hidden;background:#f7ede2;">
              <img src="${logoUrl}" width="72" height="90" alt="日南稻站 Rinan Commons" style="display:block;width:72px;height:90px;max-width:none;margin-top:-9px;border:0;">
            </div>
          </td>
          <td valign="middle"><p style="margin:0 0 6px;font-size:20px;font-weight:700;line-height:1.5;">日南稻站｜借書會員</p><p style="margin:0;color:#6b675f;font-size:13px;line-height:1.7;">在往返之間，認識日南。</p></td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:28px 24px;">
        <p style="margin:0 0 8px;color:#776143;font-size:13px;font-weight:700;letter-spacing:1px;">${registering ? "會員註冊確認" : "會員登入確認"}</p>
        <h1 style="margin:0 0 20px;font-size:26px;line-height:1.5;color:#231f20;">${title}</h1>
        <p style="margin:0 0 10px;font-size:16px;line-height:1.9;">你好，</p>
        <p style="margin:0 0 22px;font-size:16px;line-height:1.9;">${intro}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8efdF;border:1px solid #e8d6b4;border-radius:18px;">
          <tr><td align="center" style="padding:20px 10px 22px;">
            <p style="margin:0 0 10px;color:#66553b;font-size:14px;line-height:1.6;">你的信箱驗證碼</p>
            <p style="margin:0;color:#231f20;font-family:Consolas,'Courier New',monospace;font-size:38px;font-weight:700;line-height:1.5;letter-spacing:6px;white-space:nowrap;">${code}</p>
            <p style="margin:10px 0 0;color:#66553b;font-size:13px;line-height:1.7;">10 分鐘內有效・僅供本次驗證使用</p>
          </td></tr>
        </table>
        <h2 style="margin:26px 0 10px;font-size:18px;line-height:1.6;">接下來怎麼做？</h2>
        <ol style="margin:0;padding-left:24px;font-size:15px;line-height:1.9;">
          <li style="padding-bottom:8px;">回到你剛剛開著的稻站借書頁。</li>
          <li style="padding-bottom:8px;">在「信箱驗證碼」輸入上方 6 位數。</li>
          <li>驗證成功後，就能選書或查看自己的借閱紀錄。</li>
        </ol>
        <p style="margin:22px 0 0;font-size:14px;line-height:1.8;">官方借書網址<br><a href="${libraryUrl}" style="color:#315f77;text-decoration:underline;word-break:break-all;">www.rinancommons.com/library/</a></p>
        <p style="margin:8px 0 0;color:#6b675f;font-size:13px;line-height:1.8;">請先確認網址是 www.rinancommons.com，再輸入驗證碼。驗證碼過期時，請回借書頁重新申請。</p>
        <div style="margin-top:24px;padding:18px;background:#f4f5f0;border-radius:16px;color:#4b5146;">
          <p style="margin:0 0 8px;font-size:14px;font-weight:700;line-height:1.7;">保護你的借書帳號</p>
          <p style="margin:0 0 10px;font-size:14px;line-height:1.9;">如果沒有申請這次${action}，不必回覆，直接忽略這封信即可。</p>
          <p style="margin:0;font-size:14px;line-height:1.9;">請勿把驗證碼轉寄或提供給其他人。稻站不會要求你提供 LINE 密碼、信用卡資料，或為這次驗證付款。</p>
        </div>
      </td></tr>
      <tr><td style="padding:20px 24px;background:#faf9f5;border-top:1px solid #e7e3da;">
        <p style="margin:0;color:#6b675f;font-size:12px;line-height:1.9;">這是日南稻站借書系統寄出的帳號驗證通知。若需要協助，請從官網確認稻站的聯絡方式。</p>
        <p style="margin:10px 0 0;color:#6b675f;font-size:12px;line-height:1.9;">日南稻站 Rinan Commons<br><a href="https://www.rinancommons.com/" style="color:#315f77;text-decoration:underline;">www.rinancommons.com</a></p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
  return { subject, text, html };
}
