import styles from "./winter.module.css"

const part = (name: string, cls: string) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={`/winter/snowman-${name}.svg`} alt="" draggable={false} className={`${styles.part} ${cls}`} />
)

/** Qorboboning qimirlaydigan bo'laklari (o'lchamini tashqi quti beradi) */
export function SnowmanParts() {
  return (
    <>
      {part("sparkle", styles.sparkle)}
      <div className={styles.sway}>
        {part("arm", styles.arm)}
        {part("body", "")}
        {part("head", styles.head)}
        {part("band", "")}
        {part("tail", styles.tail)}
      </div>
    </>
  )
}
