    import { firebaseConfig } from "./firebase-config.js";
    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
    import {
      getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
    import {
      getDatabase, ref, onValue, push, set, update, remove, increment
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
    import {
      getStorage, ref as storageRef, uploadBytes, getDownloadURL, deleteObject
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

    const app = initializeApp(firebaseConfig);
    const $ = (selector) => document.querySelector(selector);
    const loginScreen = $("#loginScreen");
    const appScreen = $("#appScreen");
    const loginForm = $("#loginForm");
    const loginButton = $("#loginButton");
    const loginNotice = $("#loginNotice");
    const dialog = $("#editDialog");
    const recordForm = $("#recordForm");
    const formNotice = $("#formNotice");
    const appNotice = $("#appNotice");
    const gamesTable = $("#gamesTable");
    const catsTable = $("#catsTable");

    let games = {};
    let cats = {};
    let editing = null;
    let unsubscribeGames = null;
    let unsubscribeCats = null;
    let saving = false;

    const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);

    function setNotice(element, message = "", isError = true) {
      element.textContent = message;
      element.style.color = isError ? "#9c2020" : "#28633a";
    }

    function isConfigured() {
      return firebaseConfig.apiKey !== "YOUR_API_KEY" &&
        firebaseConfig.databaseURL !== "YOUR_DATABASE_URL" &&
        firebaseConfig.storageBucket !== "YOUR_STORAGE_BUCKET" &&
        firebaseConfig.projectId !== "YOUR_PROJECT_ID" &&
        firebaseConfig.appId !== "YOUR_APP_ID";
    }

    const auth = isConfigured() ? getAuth(app) : null;
    const db = isConfigured() ? getDatabase(app) : null;
    const storage = isConfigured() ? getStorage(app) : null;

    function setSignedIn(user) {
      loginScreen.classList.toggle("hidden", Boolean(user));
      appScreen.classList.toggle("hidden", !user);
      $("#userEmail").textContent = user ? user.email || "" : "";
    }

    function stopListeners() {
      if (unsubscribeGames) unsubscribeGames();
      if (unsubscribeCats) unsubscribeCats();
      unsubscribeGames = null;
      unsubscribeCats = null;
    }

    function startListeners() {
      stopListeners();
      unsubscribeGames = onValue(ref(db, "games"), (snapshot) => {
        games = snapshot.val() || {};
        renderGames();
        renderCats();
        updateCounts();
      }, (error) => setNotice(appNotice, `Couldn't load games: ${error.message}`));
      unsubscribeCats = onValue(ref(db, "cats"), (snapshot) => {
        cats = snapshot.val() || {};
        renderGames();
        renderCats();
        updateCounts();
      }, (error) => setNotice(appNotice, `Couldn't load cat sightings: ${error.message}`));
    }

    function updateCounts() {
      $("#gameCount").textContent = Object.keys(games).length;
      $("#catCount").textContent = Object.keys(cats).length;
    }

    function renderGames() {
      const entries = Object.entries(games).sort((a, b) =>
        String(a[1]?.game_title || "").localeCompare(String(b[1]?.game_title || ""))
      );
      gamesTable.innerHTML = entries.map(([id, game]) => {
        const catCount = Object.values(cats).filter((cat) => cat?.cat_game === id).length;
        return `<tr>
          <td>${escapeHtml(game?.game_title || "Untitled game")}</td>
          <td>${catCount}</td>
          <td><div class="actions">
            <button class="small-button" type="button" data-action="edit-game" data-id="${escapeHtml(id)}">Edit</button>
            <button class="small-button delete" type="button" data-action="delete-game" data-id="${escapeHtml(id)}">Delete</button>
          </div></td>
        </tr>`;
      }).join("");
      $("#gamesEmpty").classList.toggle("hidden", entries.length > 0);
    }

    function renderCats() {
      const entries = Object.entries(cats)
        .sort((a, b) => String(a[1]?.cat_name || "").localeCompare(String(b[1]?.cat_name || "")));
      catsTable.innerHTML = entries.map(([id, cat]) => {
        const image = cat?.cat_image
          ? `<img class="cat-thumb" src="${escapeHtml(cat.cat_image)}" alt="" loading="lazy">`
          : `<span class="cat-thumb" aria-hidden="true"></span>`;
        return `<tr>
          <td><div class="cat-cell">${image}<strong>${escapeHtml(cat?.cat_name || "Unnamed cat")}</strong></div></td>
          <td>${escapeHtml(games[cat?.cat_game]?.game_title || "Game unavailable")}</td>
          <td class="rating">${escapeHtml(cat?.cute_rating ?? "—")} / 5</td>
          <td><div class="actions">
            <button class="small-button" type="button" data-action="edit-cat" data-id="${escapeHtml(id)}">Edit</button>
            <button class="small-button delete" type="button" data-action="delete-cat" data-id="${escapeHtml(id)}">Delete</button>
          </div></td>
        </tr>`;
      }).join("");
      $("#catsEmpty").classList.toggle("hidden", entries.length > 0);
    }

    function showTab(tab) {
      const showGames = tab === "games";
      $("#gamesTab").setAttribute("aria-selected", String(showGames));
      $("#catsTab").setAttribute("aria-selected", String(!showGames));
      $("#gamesPanel").classList.toggle("hidden", !showGames);
      $("#catsPanel").classList.toggle("hidden", showGames);
    }

    function openEditor(type, id = null) {
      editing = { type, id };
      recordForm.reset();
      setNotice(formNotice);
      const isGame = type === "game";
      $("#dialogTitle").textContent = `${id ? "Edit" : "Add"} ${isGame ? "game" : "cat sighting"}`;
      $("#gameFields").classList.toggle("hidden", !isGame);
      $("#catFields").classList.toggle("hidden", isGame);
      $("#gameTitle").required = isGame;
      $("#catName").required = !isGame;
      $("#catGame").required = !isGame;

      if (isGame) {
        $("#gameTitle").value = id ? games[id]?.game_title || "" : "";
      } else {
        const options = Object.entries(games).sort((a, b) =>
          String(a[1]?.game_title || "").localeCompare(String(b[1]?.game_title || ""))
        );
        $("#catGame").innerHTML = options.map(([gameId, game]) =>
          `<option value="${escapeHtml(gameId)}">${escapeHtml(game?.game_title || "Untitled game")}</option>`
        ).join("");
        $("#addCatButton").disabled = options.length === 0;
        if (options.length === 0) {
          setNotice(formNotice, "Add a game before recording a cat sighting.");
        }
        if (id) {
          const cat = cats[id] || {};
          $("#catName").value = cat.cat_name || "";
          $("#catGame").value = cat.cat_game || "";
          $("#cuteRating").value = String(cat.cute_rating ?? 3);
          $("#catImageUrl").value = cat.cat_image || "";
          $("#imageHint").textContent = cat.cat_image
            ? "Choose a new upload to replace the current image, or leave both image fields blank to keep it."
            : "Choose an image to upload to Firebase Storage, or enter an image URL.";
        } else {
          $("#cuteRating").value = "3";
          $("#catImageUrl").value = "";
          $("#imageHint").textContent = "Choose an image to upload to Firebase Storage, or enter an image URL.";
        }
      }
      dialog.showModal();
    }

    function closeEditor() {
      if (saving) return;
      dialog.close();
      editing = null;
    }

    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      setNotice(loginNotice);
      if (!isConfigured()) {
        setNotice(loginNotice, "Add your Firebase web app configuration in index.html before signing in.");
        return;
      }
      loginButton.disabled = true;
      loginButton.textContent = "Signing in…";
      try {
        await signInWithEmailAndPassword(auth, $("#email").value.trim(), $("#password").value);
      } catch (error) {
        const message = error.code === "auth/invalid-credential" || error.code === "auth/wrong-password"
          ? "Email or password is incorrect."
          : error.code === "auth/too-many-requests"
            ? "Too many attempts. Please wait and try again."
            : error.message;
        setNotice(loginNotice, message);
      } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Sign in";
      }
    });

    $("#logoutButton").addEventListener("click", async () => {
      try {
        await signOut(auth);
        window.location.href = "index.html";
      } catch (error) {
        setNotice(appNotice, `Couldn't sign out: ${error.message}`);
      }
    });

    if (auth) {
      onAuthStateChanged(auth, (user) => {
        setSignedIn(user);
        if (user) {
          setNotice(loginNotice);
          startListeners();
        } else {
          stopListeners();
          games = {};
          cats = {};
          updateCounts();
        }
      }, (error) => {
        setNotice(loginNotice, `Authentication error: ${error.message}`);
      });
    } else {
      setNotice(loginNotice, "Add your Firebase web app configuration in index.html to connect this CMS.");
    }

    $("#gamesTab").addEventListener("click", () => showTab("games"));
    $("#catsTab").addEventListener("click", () => showTab("cats"));
    $("#addGameButton").addEventListener("click", () => openEditor("game"));
    $("#addCatButton").addEventListener("click", () => openEditor("cat"));
    $("#closeDialogButton").addEventListener("click", closeEditor);
    $("#cancelDialogButton").addEventListener("click", closeEditor);
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeEditor();
    });

    gamesTable.addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      const id = button.dataset.id;
      if (button.dataset.action === "edit-game") {
        openEditor("game", id);
      } else if (button.dataset.action === "delete-game") {
        const catCount = Object.values(cats).filter((cat) => cat?.cat_game === id).length;
        if (catCount > 0) {
          setNotice(appNotice, "This game still has cat sightings. Reassign or delete them before deleting the game.");
          return;
        }
        if (!confirm(`Delete "${games[id]?.game_title || "this game"}"? This cannot be undone.`)) return;
        try {
          await remove(ref(db, `games/${id}`));
          setNotice(appNotice, "Game deleted.", false);
        } catch (error) {
          setNotice(appNotice, `Couldn't delete game: ${error.message}`);
        }
      }
    });

    catsTable.addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      const id = button.dataset.id;
      if (button.dataset.action === "edit-cat") {
        openEditor("cat", id);
      } else if (button.dataset.action === "delete-cat") {
        const cat = cats[id];
        if (!confirm(`Delete the sighting for "${cat?.cat_name || "this cat"}"? This cannot be undone.`)) return;
        try {
          const updates = { [`cats/${id}`]: null };
          if (cat?.cat_game && games[cat.cat_game]) {
            updates[`games/${cat.cat_game}/cats_in_game`] = increment(-1);
          }
          await update(ref(db), updates);
          if (cat?.cat_image?.includes("firebasestorage.googleapis.com")) {
            try {
              await deleteObject(storageRef(storage, cat.cat_image));
            } catch (error) {
              setNotice(appNotice, `Sighting deleted, but its Storage image couldn't be removed: ${error.message}`);
              return;
            }
          }
          setNotice(appNotice, "Cat sighting deleted.", false);
        } catch (error) {
          setNotice(appNotice, `Couldn't delete cat sighting: ${error.message}`);
        }
      }
    });

    recordForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!editing || saving) return;
      setNotice(formNotice);
      const { type, id } = editing;
      const isGame = type === "game";
      const gameTitle = $("#gameTitle").value.trim();
      const catName = $("#catName").value.trim();
      const gameId = $("#catGame").value;
      if (isGame && !gameTitle) {
        setNotice(formNotice, "Enter a game title.");
        return;
      }
      if (!isGame && (!catName || !gameId || !games[gameId])) {
        setNotice(formNotice, "Enter a cat name and choose an available game.");
        return;
      }

      saving = true;
      $("#saveButton").disabled = true;
      $("#saveButton").textContent = "Saving…";
      let newlyUploadedImage = null;
      let cleanupWarning = "";
      try {
        if (isGame) {
          const gameRef = id ? ref(db, `games/${id}`) : push(ref(db, "games"));
          const existing = id ? games[id] || {} : {};
          await set(gameRef, { ...existing, game_title: gameTitle, cats_in_game: existing.cats_in_game || 0 });
        } else {
          const catRef = id ? ref(db, `cats/${id}`) : push(ref(db, "cats"));
          const existing = id ? cats[id] || {} : {};
          let imageUrl = existing.cat_image || "";
          const file = $("#catImageFile").files[0];
          const enteredUrl = $("#catImageUrl").value.trim();
          if (file) {
            if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
            const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
            const imageRef = storageRef(storage, `cat-images/${catRef.key}/${Date.now()}-${safeName}`);
            newlyUploadedImage = imageRef;
            await uploadBytes(imageRef, file, { contentType: file.type });
            imageUrl = await getDownloadURL(imageRef);
          } else if (enteredUrl) {
            imageUrl = enteredUrl;
          }

          const catRecord = {
            cat_name: catName,
            cat_game: gameId,
            cute_rating: Number($("#cuteRating").value),
            cat_image: imageUrl
          };
          const updates = { [`cats/${catRef.key}`]: catRecord };
          const previousGame = id ? existing.cat_game : null;
          if (previousGame !== gameId) {
            if (previousGame) updates[`games/${previousGame}/cats_in_game`] = increment(-1);
            updates[`games/${gameId}/cats_in_game`] = increment(1);
          }
          await update(ref(db), updates);

          if (file && existing.cat_image?.includes("firebasestorage.googleapis.com")) {
            try {
              await deleteObject(storageRef(storage, existing.cat_image));
            } catch (error) {
              cleanupWarning = `Cat saved, but the previous Storage image couldn't be removed: ${error.message}`;
            }
          }
        }
        dialog.close();
        editing = null;
        setNotice(appNotice, cleanupWarning || `${isGame ? "Game" : "Cat sighting"} saved.`, Boolean(cleanupWarning));
      } catch (error) {
        let message = `Couldn't save ${isGame ? "game" : "cat sighting"}: ${error.message}`;
        if (newlyUploadedImage) {
          try {
            await deleteObject(newlyUploadedImage);
          } catch (cleanupError) {
            message += ` The uploaded image couldn't be cleaned up: ${cleanupError.message}`;
          }
        }
        setNotice(formNotice, message);
      } finally {
        saving = false;
        $("#saveButton").disabled = false;
        $("#saveButton").textContent = "Save";
      }
    });
