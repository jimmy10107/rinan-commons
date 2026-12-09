import styles from "./brand.module.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function LibraryBrand({ admin = false }: { admin?: boolean }) {
  return <div className={styles.brand}>
    <a className={styles.logo} href={`${basePath}/`} aria-label="返回日南稻站首頁">
      <img src={`${basePath}/images/rinan-commons-circle-logo.png`} alt="日南稻站 Rinan Commons" width={1638} height={2048} />
    </a>
    <h1 className={styles.title}>{admin ? "借閱管理" : <><span className={styles.place}>稻站</span>借書</>}</h1>
  </div>;
}
