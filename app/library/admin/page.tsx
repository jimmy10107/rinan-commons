import type { Metadata } from "next";
import { LibraryReader } from "../../../library/reader";

export const metadata: Metadata = {
  title: "稻站書架｜借閱管理",
  robots: { index: false, follow: false },
};

export default function LibraryAdminPage() {
  return <LibraryReader admin />;
}
