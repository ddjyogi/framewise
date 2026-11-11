import Image from "next/image";

export function MoviePoster({ title, url, detail = false }: { title: string; url: string | null; detail?: boolean }) {
  if (!url || !/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w185|w342|w500|w780|original)\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(url)) {
    return <div className="poster">{title}</div>;
  }
  return (
    <div className="poster posterImage">
      <Image src={url} alt={`${title} movie poster`} fill sizes={detail ? "(max-width: 720px) 280px, 260px" : "(max-width: 720px) 45vw, 260px"} style={{ objectFit: "cover" }} />
    </div>
  );
}
