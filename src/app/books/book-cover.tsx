import Image from "next/image";

/** Open Library recommends serving book jackets directly from its cover host. */
export function BookCover({ coverId, title, small = false }: { coverId: number | null; title: string; small?: boolean }) {
  if (!coverId || coverId <= 0) return null;
  return <Image
    src={`https://covers.openlibrary.org/b/id/${coverId}-M.jpg`}
    alt={`Cover of ${title}`}
    width={small ? 92 : 144}
    height={small ? 138 : 216}
    unoptimized
    style={{ display: "block", maxWidth: "100%", height: "auto", borderRadius: 5, marginBottom: 12 }}
  />;
}
