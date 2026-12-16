import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  onValue,
  ref
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);
const catGrid = document.querySelector("#catGrid");
const galleryStatus = document.querySelector("#galleryStatus");

let games;
let cats;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function renderCats() {
  if (!games || !cats) return;

  const entries = Object.entries(cats);
  if (entries.length === 0) {
    catGrid.innerHTML = "";
    galleryStatus.textContent = "No cat sightings yet.";
    return;
  }

  galleryStatus.textContent = "";
  catGrid.innerHTML = entries.map(([, cat]) => {
    const name = cat?.cat_name || "Unnamed cat";
    const image = cat?.cat_image
      ? `<img src="${escapeHtml(cat.cat_image)}" alt="${escapeHtml(name)}">`
      : `<div class="cat-image-placeholder" role="img" aria-label="No image available"></div>`;
    const gameTitle = games[cat?.cat_game]?.game_title || "Unknown game";
    const rating = cat?.cute_rating ?? "—";

    return `<article class="cat-card">
      ${image}
      <div class="cat-card-content">
        <p class="cat-card-game">${escapeHtml(gameTitle)}</p>
        <h2 class="cat-card-name">${escapeHtml(name)}</h2>
        <p class="cat-card-rating">Cuteness: ${escapeHtml(rating)} / 5</p>
      </div>
    </article>`;
  }).join("");
}

onValue(ref(database, "games"), (snapshot) => {
  games = snapshot.val() || {};
  renderCats();
}, (error) => {
  galleryStatus.textContent = `Couldn't load games: ${error.message}`;
});

onValue(ref(database, "cats"), (snapshot) => {
  cats = snapshot.val() || {};
  renderCats();
}, (error) => {
  galleryStatus.textContent = `Couldn't load cat sightings: ${error.message}`;
});
