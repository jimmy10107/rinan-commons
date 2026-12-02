import type { Metadata } from "next";
import { LibraryReader } from "../../library/reader";

export const metadata: Metadata = {
  title: "稻站書架｜自助借閱",
  robots: { index: false, follow: false },
};

export default function LibraryPage() {
  return <LibraryReader />;
}
