# FRAMEWISE criticism and reader-review prototypes

FRAMEWISE exists for the owner to publish critical reviews of **movies and books**, alongside reviews contributed by users. This purpose was stated by the owner and guides both prototypes. See `docs/PRODUCT_PURPOSE.md` in the project. Open `prototypes/index.html` in a browser (the folder is deliberately outside `public/`, so the live site never serves it; film images are downloaded locally with `node scripts/prepare-film-prototypes.mjs` and are not committed) to compare both concepts; the folder works offline, without a server or database.

- **After Dark** (`cinema.html`): the approved charcoal/lime direction, led by a featured critique and the FRAMEWISE verdict.
- **Review Club** (`club.html`): the approved cool-white/violet/coral direction, presented as a movie and book review publication.

Both include movie and book review archives, full reading pages, separate critic and reader scores, user-review feeds, cross-media review search, and a form for reader reviews. Use `/` to search and Escape to close a dialog. Reader submissions stay in the browser; spoiler-marked reviews stay collapsed until opened. Scores use a consistent 1–10 scale.

Editorial text, scores, reader identities, and book illustrations are demonstration content, not the owner's actual reviews. The existing Next.js application and database are unchanged by these standalone prototypes.

Movie artwork comes from the existing catalogue's TMDB sources. `scripts/prepare-film-prototypes.mjs` refreshes the artwork. Book covers are original typographic SVG illustrations. `reviews.js` contains the sample critiques, books, and reader reviews.

When integrating a selected direction, connect the owner's real critiques and existing movie/book reader-review actions. Preserve editorial authorship, publishing controls, separate review types, moderation, and spoiler boundaries.
