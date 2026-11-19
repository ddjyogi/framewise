/* Local design prototypes for the owner's movie/book criticism and reader reviews. */
(() => {
  "use strict";
  const concept = document.body.dataset.concept;
  const main = document.querySelector("#main");
  const reviewDialog = document.querySelector("#film-dialog");
  const searchDialog = document.querySelector("#search-dialog");
  const critiques = globalThis.FRAMEWISE_PROTOTYPE_CRITIQUES || [];
  const films = (globalThis.FRAMEWISE_PROTOTYPE_FILMS || []).filter((film) => critiques.some((review) => review.id === film.id)).map((film) => ({ ...film, kind: "movie", creator: film.director }));
  const books = (globalThis.FRAMEWISE_PROTOTYPE_BOOKS || []).map((book) => ({ ...book, creator: book.author }));
  const works = [...films, ...books];
  const sampleReaders = globalThis.FRAMEWISE_PROTOTYPE_READER_REVIEWS || [];
  const ownReviews = readStorage("framewise.prototype.reader-reviews.v2", []).filter((review) => review && typeof review.text === "string" && typeof review.name === "string" && works.some((work) => work.id === review.work) && Number.isInteger(review.score) && review.score >= 1 && review.score <= 10);
  const helpful = new Set();
  const icons = {
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    pen: '<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14z"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4M17 9h4m-4 6h4"/>',
    book: '<path d="M12 5C8 2 3 3 3 3v17s5-1 9 2c4-3 9-2 9-2V3s-5-1-9 2Zm0 0v17"/>',
    reviews: '<path d="M3 4h18v13H8l-5 4zM7 8h10M7 12h7"/>',
    latest: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 7h10M7 12h4m-4 5h10m-2-5h2"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  };
  const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.arrow}</svg>`;
  const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const workById = (id) => works.find((work) => work.id === id);
  const critiqueFor = (work) => critiques.find((review) => review.id === work.id);
  const cover = (work) => work.kind === "book" ? work.cover : `assets/${work.id}-poster.jpg`;
  const still = (work) => work.kind === "book" ? work.cover : `assets/${work.id}-backdrop.jpg`;
  const readersFor = (work) => [...ownReviews, ...sampleReaders].filter((review) => !work || review.work === work.id);
  const label = (work) => work.kind === "book" ? "Book" : "Movie";
  let route = readRoute();
  let medium = "all";
  let query = "";
  let featured = 0;
  let toastTimer;

  function readStorage(key, fallback) {
    try { const value = JSON.parse(localStorage.getItem(key)); return Array.isArray(value) ? value : fallback; } catch { return fallback; }
  }

  function readRoute() {
    const [view, id] = location.hash.slice(1).split("/");
    if (view === "review" && critiques.some((review) => review.id === id)) return { view, id };
    return { view: ["movies", "books", "readers"].includes(view) ? view : view === "films" ? "movies" : "latest", id: null };
  }

  function reviewLink(work, text, className = "text-link", readers = false) {
    return `<a class="${className}" href="#review/${work.id}" data-review="${work.id}"${readers ? ' data-jump-readers' : ""}>${text} ${icon("arrow")}</a>`;
  }

  function critiqueCard(work) {
    const review = critiqueFor(work);
    return `<article class="critique-card">
      <a class="critique-art ${work.kind === "book" ? `book-art book-${work.id}` : ""}" href="#review/${work.id}" data-review="${work.id}">
        <img src="${still(work)}" alt="" width="1280" height="800" loading="lazy"><span class="medium-badge">${label(work)} review</span><span class="critic-stamp"><span class="sr-only">Sample critic score: </span>${review.score}<small>/10</small></span><span class="sr-only"> — Read the ${esc(work.title)} critique</span>
      </a>
      <div class="critique-card-copy"><p class="work-caption">${esc(work.title)} <span>· ${work.year}</span></p><h3><a href="#review/${work.id}" data-review="${work.id}">${esc(review.headline)}</a></h3><p class="critique-excerpt">${esc(review.excerpt)}</p><div class="critique-card-foot"><span>By FRAMEWISE <span class="sample-tag">Sample critique</span></span>${reviewLink(work, "Read review")}</div></div>
    </article>`;
  }

  function mediumFilters() {
    return `<div class="filters" role="group" aria-label="Filter reviews by medium">${[["all", "All reviews"], ["movie", "Movies"], ["book", "Books"]].map(([value, text]) => `<button class="filter" data-medium="${value}" aria-pressed="${medium === value}">${text}</button>`).join("")}</div>`;
  }

  function readerCard(reader, showWork = true) {
    const work = workById(reader.work);
    const text = `<p class="reader-opinion">${esc(reader.text)}</p>`;
    return `<article class="reader-card">
      ${showWork ? `<a class="reader-work" href="#review/${work.id}" data-review="${work.id}"><img src="${cover(work)}" alt="" width="40" height="60" loading="lazy"><span><strong>${esc(work.title)}</strong><small>${label(work)} · ${esc(work.creator)}</small></span>${icon("arrow")}</a>` : ""}
      <div class="reader-identity"><span class="reader-avatar" aria-hidden="true">${esc(reader.name.slice(0,2).toUpperCase())}</span><div><strong>${esc(reader.name)}</strong><small>${reader.sample ? "Sample reader review" : "Your prototype review · saved locally"}</small></div><span class="reader-rating"><span class="sr-only">Reader score: </span>${reader.score}<small>/10</small></span></div>
      ${reader.spoiler ? `<details class="spoiler"><summary>Contains spoilers — reveal review</summary>${text}</details>` : text}
      <button class="reader-helpful" data-helpful="${esc(reader.id)}" aria-pressed="${helpful.has(reader.id)}">${icon("heart")}<span>${helpful.has(reader.id) ? "Marked helpful" : "Helpful"}</span><span class="sr-only"> — ${esc(reader.name)}'s review of ${esc(work.title)}</span></button>
    </article>`;
  }

  function readerSection(work = null, full = false) {
    const readers = readersFor(work);
    return `<section class="reader-section section" id="reader-reviews"><div class="section-heading"><div><p class="eyebrow">Reader perspectives</p><h2>${work ? "What did you think?" : "The readers have their say."}</h2><p>${work ? `Your opinion belongs alongside the critique. ${readers.length} ${readers.length === 1 ? "review" : "reviews"} in this prototype.` : "Different opinions. A conversation about the work."}</p></div>${work ? `<button class="btn secondary" data-write="${work.id}">${icon("pen")} Write your review</button>` : '<a href="#readers" data-view="readers" class="text-link">All reader reviews '+icon("arrow")+'</a>'}</div>
      <div class="reader-grid">${readers.length ? (full ? readers : readers.slice(0,3)).map((reader) => readerCard(reader, !work)).join("") : '<p class="reader-empty">Be the first to add a reader perspective to this prototype.</p>'}</div>
      <p class="content-note">Sample reviews and scores demonstrate the layout. Submissions are saved only in this browser.</p></section>`;
  }

  function cinemaHero() {
    const choices = ["arrival", "parasite", "interstellar"];
    const work = workById(choices[featured]);
    const review = critiqueFor(work);
    return `<section class="cinema-hero criticism-hero" aria-label="Featured critique"><img src="${still(work)}" alt="" width="1280" height="720" fetchpriority="high"><div class="hero-content wrap">
      <p class="eyebrow"><span class="live-dot"></span>THE LATEST WORD FROM FRAMEWISE</p><p class="hero-director">${label(work)} review · ${esc(work.creator)}</p><h1 class="feature-title ${work.title.length > 10 ? "long-title" : ""}">${esc(work.title)}</h1>
      <p class="criticism-headline">${esc(review.headline)}</p><p class="hero-synopsis">${esc(review.excerpt)}</p>
      <div class="hero-review-byline"><span class="hero-critic-score">${review.score}<small>/10</small></span><span><strong>The FRAMEWISE verdict</strong><small>Sample critique · ${work.year} · Spoiler-free</small></span></div>
      <div class="actions">${reviewLink(work, "Read the critique", "btn")}${reviewLink(work, "Reader reviews", "btn light", true)}</div>
    </div><div class="hero-bottom"><div class="hero-pagination"><span>0${featured + 1} <span class="muted">/ 03</span></span>${choices.map((id, i) => `<button data-feature="${i}" aria-label="Feature the ${esc(workById(id).title)} critique" aria-pressed="${i === featured}"></button>`).join("")}</div><p class="hero-caption">MOVIES. BOOKS. A POINT OF VIEW.</p></div></section>`;
  }

  function clubHero() {
    const work = workById("parasite");
    const review = critiqueFor(work);
    return `<div class="wrap club-feature-wrap"><section class="club-feature-article" aria-label="Featured critique"><div class="club-feature-image"><img src="${still(work)}" alt="" width="1280" height="720" fetchpriority="high"><span class="bill-label">THE FEATURED CRITIQUE</span><div><p>A FILM BY BONG JOON HO</p><strong>PARASITE</strong></div></div><div class="club-feature-copy"><p class="eyebrow">MOVIE REVIEW · SAMPLE CRITIQUE</p><h1>A beautiful house.<br><span>A rotten foundation.</span></h1><p>${esc(review.excerpt)}</p><div class="club-critic-line"><span class="club-critic-score">9<small>/10</small></span><span><strong>The FRAMEWISE verdict</strong><small>By FRAMEWISE · Spoiler-free</small></span></div><div class="actions">${reviewLink(work, "Read the critique", "btn")}${reviewLink(work, "Reader reviews", "text-link", true)}</div></div></section></div>`;
  }

  function home() {
    return `${concept === "cinema" ? cinemaHero() : clubHero()}<div class="wrap">
      <section class="section latest-critiques"><div class="section-heading"><div><p class="eyebrow">The critic's notebook</p><h2>Movies. Books. A point of view.</h2><p>Original criticism from FRAMEWISE, with room for your response.</p></div><div class="medium-links"><a href="#movies" data-view="movies">Movie reviews ${icon("arrow")}</a><a href="#books" data-view="books">Book reviews ${icon("arrow")}</a></div></div>${mediumFilters()}<div id="review-results" class="critique-grid"></div><p id="review-count" class="sr-only" role="status"></p></section>
      ${readerSection()}
    </div>`;
  }

  function matches(work, text) {
    const review = critiqueFor(work);
    return `${work.title} ${work.creator} ${work.genres.join(" ")} ${review.headline} ${review.excerpt}`.toLowerCase().includes(text.trim().toLowerCase());
  }

  function updateResults() {
    const isReaders = route.view === "readers";
    const currentMedium = route.view === "movies" ? "movie" : route.view === "books" ? "book" : medium;
    const order = ["dune", "moonlight", "gatsby", "grand-budapest", "frankenstein", "spirited-away", "arrival", "parasite", "interstellar"];
    const matching = order.map(workById).filter((work) => work && (currentMedium === "all" || work.kind === currentMedium) && matches(work, query));
    const choices = route.view === "latest" ? matching.slice(0,6) : matching;
    const result = document.querySelector("#review-results");
    if (!result) return;
    if (isReaders) {
      const readers = readersFor(null).filter((reader) => choices.some((work) => work.id === reader.work));
      result.innerHTML = readers.length ? readers.map((reader) => readerCard(reader)).join("") : '<p class="reader-empty">No reader reviews match those filters.</p>';
      document.querySelector("#review-count").textContent = `${readers.length} reader reviews`;
    } else {
      result.innerHTML = choices.length ? choices.map(critiqueCard).join("") : '<p class="reader-empty">No critiques match this search. Try a different title or author.</p>';
      document.querySelector("#review-count").textContent = `${choices.length} critiques`;
    }
  }

  function reviewArchive() {
    const isReaders = route.view === "readers";
    const isBooks = route.view === "books";
    return `<div class="wrap"><header class="view-heading"><p class="eyebrow">${isReaders ? "A space for your perspective" : "Criticism by FRAMEWISE"}</p><h1>${isReaders ? "Reader reviews." : isBooks ? "Books, closely read." : "Movies, closely watched."}</h1><p>${isReaders ? "Read what other people think, add your own review, and join the discussion about movies and books." : isBooks ? "Book criticism with a clear point of view, followed by the readers' own responses." : "Film criticism that looks beyond the plot, with a verdict you can agree with, question, or challenge."}</p></header><div class="browse-controls">${isReaders ? mediumFilters() : '<p class="archive-voice">The FRAMEWISE critique comes first. Reader opinions have their own space.</p>'}<label class="browse-search">${icon("search")}<span class="sr-only">Search ${isReaders ? "reader reviews" : "critiques"}</span><input id="browse-search" type="search" placeholder="Title, author, filmmaker, or topic" value="${esc(query)}"></label></div><p id="review-count" class="browse-result-count" role="status"></p><div id="review-results" class="${isReaders ? "reader-grid" : "critique-grid"} archive-results"></div><p class="content-note">Illustrative review copy and scores for prototype review.</p></div>`;
  }

  function articlePage(id) {
    const work = workById(id);
    const review = critiqueFor(work);
    const readerReviews = readersFor(work);
    const readerMean = readerReviews.length ? (readerReviews.reduce((sum, reader) => sum + reader.score, 0) / readerReviews.length).toFixed(1) : null;
    return `<article class="article-page"><div class="wrap article-top"><a href="#${work.kind === "book" ? "books" : "movies"}" data-view="${work.kind === "book" ? "books" : "movies"}" class="article-back">← All ${work.kind === "book" ? "book" : "movie"} reviews</a><p class="eyebrow">THE FRAMEWISE CRITIQUE · ${label(work).toUpperCase()} REVIEW</p><h1>${esc(work.title)}: ${esc(review.headline.charAt(0).toLowerCase() + review.headline.slice(1))}</h1><p class="article-deck">${esc(review.excerpt)}</p><div class="article-byline"><span class="editor-monogram" aria-hidden="true">FW</span><span><strong>By FRAMEWISE</strong><small>Sample editorial copy · Spoiler-free critique</small></span><button class="text-link" data-write="${work.id}">${icon("pen")} Write your review</button></div></div>
      <div class="wrap"><div class="article-art ${work.kind === "book" ? `article-book book-art book-${work.id}` : ""}"><img src="${still(work)}" alt="${work.kind === "book" ? `${esc(work.title)} — illustrated prototype cover` : ""}" width="1280" height="720"></div></div>
      <div class="article-layout wrap"><aside class="verdict-sidebar" aria-label="Review verdict and title details"><img class="verdict-cover" src="${cover(work)}" alt="" width="150" height="225"><h2>${esc(work.title)}</h2><p>${esc(work.creator)} · ${work.year}</p><div class="verdict-box"><p>FRAMEWISE verdict</p><strong>${review.score}<small>/10</small></strong><span>Sample critic score</span></div><p class="verdict-summary">${esc(review.verdict)}</p><div class="reader-score-box"><p>Readers' score</p><strong>${readerMean || "—"}<small>${readerMean ? "/10" : ""}</small></strong><span>${readerReviews.length ? `${readerReviews.length} prototype ${readerReviews.length === 1 ? "review" : "reviews"}` : "No reader reviews yet"}</span></div><a class="text-link" href="#review/${work.id}" data-review="${work.id}" data-jump-readers>Read reader opinions ${icon("arrow")}</a></aside><div class="article-prose"><p class="sample-disclosure">Demonstration critique and score. This text is not the owner's published opinion.</p>${review.paragraphs.map((paragraph) => `<p>${esc(paragraph)}</p>`).join("")}<div class="article-verdict"><p class="eyebrow">The verdict</p><h2>${esc(review.verdict)}</h2><p>Sample FRAMEWISE score: <strong>${review.score}/10</strong></p></div><div class="article-response"><h2>Agree? See it differently?</h2><p>Your review is published in the reader section, separately from the FRAMEWISE critique.</p><button class="btn" data-write="${work.id}">${icon("pen")} Write your review</button></div></div></div>
      <div class="wrap article-readers">${readerSection(work, true)}</div></article>`;
  }

  function render() {
    document.title = `${route.view === "review" ? `${workById(route.id).title} — critique` : "Movie & book reviews"} · FRAMEWISE ${concept === "cinema" ? "After Dark" : "Review Club"}`;
    main.innerHTML = route.view === "review" ? articlePage(route.id) : route.view === "latest" ? home() : reviewArchive();
    if (route.view !== "review") updateResults();
    document.querySelectorAll("nav [data-view]").forEach((link) => {
      const active = route.view === "review" ? workById(route.id).kind === "book" ? "books" : "movies" : route.view;
      if (link.dataset.view === active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
  }

  function navigate(view, id = null, readers = false) {
    route = { view, id };
    medium = "all";
    query = "";
    history.pushState(null, "", view === "review" ? `#review/${id}` : `#${view}`);
    render();
    if (readers) document.querySelector("#reader-reviews")?.scrollIntoView({ behavior: "instant", block: "start" });
    else { window.scrollTo({ top: 0, behavior: "instant" }); main.focus({ preventScroll: true }); }
  }

  function toast(message) {
    const element = document.querySelector(".toast");
    element.textContent = message;
    element.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove("visible"), 3000);
  }

  function writeReview(id = "") {
    if (searchDialog.open) searchDialog.close();
    reviewDialog.innerHTML = `<button class="dialog-close" data-close aria-label="Close review form">${icon("close")}</button><div class="review-composer"><p class="eyebrow">Your perspective</p><h2 id="dialog-title">Write a reader review.</h2><p class="composer-intro">Your review appears separately from the FRAMEWISE critique. This prototype saves your submission in this browser.</p><form id="reader-review-form"><label>Movie or book<select name="work" required>${works.map((work) => `<option value="${work.id}"${id === work.id ? " selected" : ""}>${esc(work.title)} — ${label(work)}</option>`).join("")}</select></label><div class="composer-fields"><label>Your name<input name="name" autocomplete="nickname" maxlength="50" required placeholder="How readers will see your name"></label><label>Your rating<select name="score" required><option value="">Choose a score</option>${[10,9,8,7,6,5,4,3,2,1].map((score) => `<option value="${score}">${score} / 10</option>`).join("")}</select></label></div><label>Your review<textarea name="text" rows="6" minlength="20" maxlength="5000" required placeholder="What worked for you? What didn't? Tell us why."></textarea><small>At least 20 characters. Your reasoning matters more than the score.</small></label><label class="spoiler-check"><input type="checkbox" name="spoiler"> My review contains spoilers</label><button class="btn" type="submit">Post prototype review ${icon("arrow")}</button></form></div>`;
    reviewDialog.showModal();
    reviewDialog.querySelector("[name=name]").focus();
  }

  function searchResults(text = "") {
    const choices = works.filter((work) => matches(work, text));
    document.querySelector("#search-results-label").textContent = text ? `${choices.length} matching critiques` : "Movie and book criticism from FRAMEWISE";
    document.querySelector("#search-results").innerHTML = choices.length ? choices.map((work) => `<a class="search-result" href="#review/${work.id}" data-review="${work.id}"><img src="${cover(work)}" alt="" width="36" height="54"><span><strong>${esc(work.title)}</strong><small>${label(work)} critique · ${esc(work.creator)}</small></span>${icon("arrow")}</a>`).join("") : '<p class="search-help">No critiques found. Try another title, author, filmmaker, or topic.</p>';
  }

  function showSearch() {
    if (reviewDialog.open) reviewDialog.close();
    searchDialog.innerHTML = `<button class="dialog-close" data-close aria-label="Close review search">${icon("close")}</button><h2 id="search-title">Find a movie or book review.</h2><label class="search-input-wrap">${icon("search")}<span class="sr-only">Search by title, author, filmmaker, or review topic</span><input id="global-search" type="search" placeholder="A title, an author, a filmmaker…" autocomplete="off"></label><p class="search-help" id="search-results-label" role="status"></p><div id="search-results"></div>`;
    searchResults();
    searchDialog.showModal();
    document.querySelector("#global-search").focus();
  }

  document.addEventListener("click", (event) => {
    const target = event.target.closest("button,a");
    if (!target) return;
    if (target.hasAttribute("data-review")) {
      event.preventDefault();
      if (searchDialog.open) searchDialog.close();
      navigate("review", target.dataset.review, target.hasAttribute("data-jump-readers"));
    } else if (target.hasAttribute("data-view")) { event.preventDefault(); navigate(target.dataset.view); }
    else if (target.hasAttribute("data-search")) showSearch();
    else if (target.hasAttribute("data-write")) writeReview(target.dataset.write);
    else if (target.hasAttribute("data-close")) target.closest("dialog").close();
    else if (target.hasAttribute("data-medium")) {
      medium = target.dataset.medium;
      document.querySelectorAll("[data-medium]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.medium === medium)));
      updateResults();
    } else if (target.hasAttribute("data-feature")) {
      featured = Number(target.dataset.feature);
      const top = window.scrollY;
      render();
      window.scrollTo(0,top);
      main.querySelector(`[data-feature="${featured}"]`)?.focus({ preventScroll: true });
    } else if (target.hasAttribute("data-helpful")) {
      const id = target.dataset.helpful;
      if (helpful.has(id)) helpful.delete(id); else helpful.add(id);
      target.setAttribute("aria-pressed", String(helpful.has(id)));
      target.querySelector("span").textContent = helpful.has(id) ? "Marked helpful" : "Helpful";
    }
  });

  document.addEventListener("input", (event) => {
    if (event.target.id === "global-search") searchResults(event.target.value);
    if (event.target.id === "browse-search") { query = event.target.value; updateResults(); }
  });

  document.addEventListener("submit", (event) => {
    if (event.target.id !== "reader-review-form") return;
    event.preventDefault();
    const form = event.target;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const text = String(data.get("text") || "").trim();
    if (!name || text.length < 20) { toast("Add your name and at least 20 characters of review text."); return; }
    const review = { id: `local-${Date.now()}`, work: String(data.get("work")), name, score: Number(data.get("score")), text, spoiler: data.get("spoiler") === "on", sample: false };
    if (!workById(review.work) || !Number.isInteger(review.score) || review.score < 1 || review.score > 10) return;
    ownReviews.unshift(review);
    try { localStorage.setItem("framewise.prototype.reader-reviews.v2", JSON.stringify(ownReviews)); } catch { /* Review remains available for this session. */ }
    reviewDialog.close();
    navigate("review", review.work, true);
    toast("Your prototype review is saved in this browser.");
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !["INPUT","TEXTAREA","SELECT"].includes(document.activeElement.tagName) && !reviewDialog.open && !searchDialog.open) { event.preventDefault(); showSearch(); }
  });
  [reviewDialog,searchDialog].forEach((dialog) => dialog.addEventListener("click", (event) => {
    const rect = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
  }));
  const refreshRoute = () => { route = readRoute(); query = ""; medium = "all"; render(); window.scrollTo(0,0); };
  window.addEventListener("popstate", refreshRoute);
  window.addEventListener("hashchange", refreshRoute);
  document.querySelectorAll("[data-icon]").forEach((element) => { element.innerHTML = icon(element.dataset.icon); });
  if (!works.length || !critiques.length) main.innerHTML = '<p class="loading">The review preview could not load. Refresh the page to try again.</p>';
  else render();
})();
