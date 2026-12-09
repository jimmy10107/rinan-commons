"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
let initialization: Promise<void> | undefined;

function initializeStaffHandoff() {
  if (initialization) return initialization;
  const sdk = (window as Window & {
    liff?: { init(options: { liffId: string }): Promise<void> };
  }).liff;
  if (!sdk) return Promise.reject(new Error("LINE SDK unavailable"));

  // LINE appends /admin/ only after init at the configured /library/ endpoint.
  // Preserve every LINE parameter; never follow a user-supplied redirect URL.
  const url = new URL(window.location.href);
  if (url.pathname.endsWith("/library")) {
    url.pathname += "/";
    window.history.replaceState(window.history.state, "", url);
  }
  initialization = sdk.init({ liffId: "2012936362-g8hruTYz" }).catch(error => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

export function StaffHandoff() {
  const [requested, setRequested] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const state = new URL(window.location.href).searchParams.get("liff.state");
    // The public reader and book deep links must remain on the closed notice.
    setRequested(state !== null && ["/admin", "/admin/", "admin", "admin/"].includes(state));
  }, []);

  if (!requested) return null;
  return (
    <>
      <Script
        src="https://static.line-scdn.net/liff/edge/2/sdk.js"
        onReady={() => { void initializeStaffHandoff().catch(() => setFailed(true)); }}
        onError={() => setFailed(true)}
      />
      <p role="status">
        {failed ? "LINE 暫時無法連線。" : "正在前往工作人員登入頁…"}
        {failed && <> <a href={`${basePath}/library/admin/`}>直接開啟管理頁</a></>}
      </p>
    </>
  );
}
