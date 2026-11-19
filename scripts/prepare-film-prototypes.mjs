import { mkdir, writeFile } from "node:fs/promises";
import "../prototypes/films.js";

// Existing catalogue art, cached locally for fast, self-contained design reviews.
const root = new URL("../prototypes/", import.meta.url);
const films = globalThis.FRAMEWISE_PROTOTYPE_FILMS;
await mkdir(new URL("assets/", root), { recursive: true });
const downloads = films.flatMap((film) => [
  { name: `${film.id}-poster.jpg`, url: `https://image.tmdb.org/t/p/w500/${film.poster}` },
  { name: `${film.id}-backdrop.jpg`, url: `https://image.tmdb.org/t/p/w1280/${film.backdrop}` },
]);
for (let i = 0; i < downloads.length; i += 4) {
  await Promise.all(downloads.slice(i, i + 4).map(async ({ name, url }) => {
    const response = await fetch(url);
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw new Error(`Image download failed: ${name} (${response.status})`);
    const bytes = Buffer.from(await response.arrayBuffer());
    await writeFile(new URL(`assets/${name}`, root), bytes);
    console.log(`${name}: ${Math.round(bytes.length / 1024)} kB`);
  }));
}
