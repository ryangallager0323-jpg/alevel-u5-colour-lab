/* Colour Lab — unified quiz engine + persistent mistake book · Edexcel IAL Chemistry Unit 5 */
(function () {
  "use strict";

  var DATA = window.COLOUR_LAB;
  if (!DATA || !DATA.decks) return;
  var STORAGE_KEY = "colour-lab-u5-v2";
  var SCHEMA_VERSION = 3;
  var CARD_DECKS = {};
  for (var di = 0; di < DATA.decks.length; di++) {
    for (var ci = 0; ci < DATA.decks[di].cards.length; ci++) CARD_DECKS[DATA.decks[di].cards[ci].id] = DATA.decks[di];
  }

  var homeView = document.getElementById("homeView");
  var deckView = document.getElementById("deckView");
  var mistakeView = document.getElementById("mistakeView");
  var deckGrid = document.getElementById("deckGrid");
  var overallRecalled = document.getElementById("overallRecalled");
  var overallTotal = document.getElementById("overallTotal");
  var activeBadge = document.getElementById("activeBadge");
  var activeEyebrow = document.getElementById("activeEyebrow");
  var deckTitle = document.getElementById("deckTitle");
  var activeDescription = document.getElementById("activeDescription");
  var deckFooterMeta = document.getElementById("deckFooterMeta");
  var deckNav = document.getElementById("deckNav");
  var quizArea = document.getElementById("quizArea");
  var resultArea = document.getElementById("resultArea");
  var masteredCount = document.getElementById("masteredCount");
  var totalCount = document.getElementById("totalCount");
  var firstTryCount = document.getElementById("firstTryCount");
  var progressFill = document.getElementById("progressFill");
  var progressTrack = document.getElementById("progressTrack");
  var footerNote = document.getElementById("footerNote");
  var resetStatsButton = document.getElementById("resetStats");
  var openMistakesButton = document.getElementById("openMistakes");
  var mistakeBadge = document.getElementById("mistakeBadge");
  var mistakeList = document.getElementById("mistakeList");
  var mistakeHeroActive = document.getElementById("mistakeHeroActive");
  var mistakeHeroCorrected = document.getElementById("mistakeHeroCorrected");
  var tabActiveCount = document.getElementById("tabActiveCount");
  var tabCorrectedCount = document.getElementById("tabCorrectedCount");
  var tabAllCount = document.getElementById("tabAllCount");
  var clearMistakesButton = document.getElementById("clearMistakes");

  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  var CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M8 7h8M8 11h6"/></svg>';

  var stats = loadStats();
  var activeDeck = null;
  var queue = [], roundIds = [], mastered = new Set(), missed = new Set(), seen = new Set();
  var current = null, optionOrder = [], answered = false, selectedIndex = -1;
  var firstTryCorrect = 0, roundRecorded = false, showingResults = false;
  var mistakeFilter = "active";
  var focusedReview = null;

  function blankStats() { return { version: SCHEMA_VERSION, perCard: {}, decks: {}, mistakes: {} }; }

  function migrateStats(parsed) {
    var s = { version: SCHEMA_VERSION, perCard: parsed.perCard || {}, decks: parsed.decks || {}, mistakes: parsed.mistakes || {} };
    if (parsed.version !== SCHEMA_VERSION) {
      for (var id in s.perCard) {
        if (!Object.prototype.hasOwnProperty.call(s.perCard, id)) continue;
        var p = s.perCard[id];
        if (p && p.wrong > 0 && !s.mistakes[id] && CARD_DECKS[id]) {
          s.mistakes[id] = { count: p.wrong, lastAt: null, lastWrong: null, corrected: !!(p.right > 0) };
        }
      }
    }
    return s;
  }

  function loadStats() {
    try {
      var parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!parsed) return blankStats();
      var migrated = migrateStats(parsed);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated)); } catch (error) {}
      return migrated;
    } catch (error) { return blankStats(); }
  }

  function saveStats() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stats)); } catch (error) {} }

  function getDeckStats(deckId) {
    if (!stats.decks[deckId]) stats.decks[deckId] = { attempts: 0, roundsCompleted: 0, perfectRounds: 0, bestFirstTry: 0 };
    return stats.decks[deckId];
  }

  function findDeck(id) {
    for (var i = 0; i < DATA.decks.length; i++) if (DATA.decks[i].id === id) return DATA.decks[i];
    return null;
  }

  function cardById(deck, id) {
    for (var i = 0; i < deck.cards.length; i++) if (deck.cards[i].id === id) return deck.cards[i];
    return null;
  }

  function getChoice(card, key) {
    var deck = CARD_DECKS[card.id];
    if (deck && deck.choices && deck.choices[key]) return deck.choices[key];
    return { label: key };
  }

  function recalledCount(deck) {
    var count = 0;
    for (var i = 0; i < deck.cards.length; i++) {
      var record = stats.perCard[deck.cards[i].id];
      if (record && record.right > 0) count += 1;
    }
    return count;
  }

  function entriesForDeck(deck) {
    var out = [];
    for (var i = 0; i < deck.cards.length; i++) {
      var card = deck.cards[i];
      if (stats.mistakes[card.id]) out.push({ card: card, deck: deck, entry: stats.mistakes[card.id] });
    }
    out.sort(function (a, b) { return (b.entry.lastAt || 0) - (a.entry.lastAt || 0); });
    return out;
  }

  function allMistakeEntries() {
    var out = [];
    for (var i = 0; i < DATA.decks.length; i++) out = out.concat(entriesForDeck(DATA.decks[i]));
    return out;
  }

  function mistakeCounts() {
    var entries = allMistakeEntries(), active = 0, corrected = 0;
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].entry.corrected) corrected += 1; else active += 1;
    }
    return { entries: entries, active: active, corrected: corrected, total: entries.length };
  }

  function updateMistakeBadge() {
    var counts = mistakeCounts();
    mistakeBadge.textContent = String(counts.active);
    mistakeBadge.classList.toggle("zero", counts.active === 0);
    openMistakesButton.title = counts.active + " card" + (counts.active === 1 ? "" : "s") + " needing review in your mistake book";
  }

  function shuffle(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = copy[i]; copy[i] = copy[j]; copy[j] = temp;
    }
    return copy;
  }

  function swatchMarkup(choice) {
    if (choice.style === "colourless") return '<span class="swatch colourless" aria-hidden="true"></span>';
    if (choice.style === "remaining") return '<span class="swatch remaining" aria-hidden="true"></span>';
    if (choice.swatch) return '<span class="swatch" aria-hidden="true" style="background:' + choice.swatch + '"></span>';
    return "";
  }

  function renderHome() {
    var total = 0, recalled = 0, html = "";
    for (var i = 0; i < DATA.decks.length; i++) {
      var deck = DATA.decks[i], count = recalledCount(deck), size = deck.cards.length;
      total += size; recalled += count;
      var percent = size ? count / size * 100 : 0;
      var progressLabel = count > 0 ? count + " / " + size + " recalled" : "Not started yet";
      var mistakesHere = entriesForDeck(deck).filter(function (e) { return !e.entry.corrected; }).length;
      var mistakeNote = mistakesHere > 0 ? '<span class="deck-mistake-pill">' + mistakesHere + ' to review</span>' : "";
      html += '<button class="deck-card" type="button" data-deck="' + deck.id + '" style="--accent:' + deck.accent + '" aria-label="Open ' + deck.title + ', ' + size + ' cards">' +
        '<span class="deck-card-top"><span class="deck-number">' + deck.setBadge + '</span><span class="deck-go" aria-hidden="true">' + ARROW + '</span></span>' +
        '<span class="deck-kicker">' + size + ' cards · ' + deck.eyebrow.split("·")[0].trim() + '</span>' +
        '<span class="deck-card-title">' + deck.title + '</span><span class="deck-desc">' + deck.subtitle + '</span>' +
        '<span class="deck-card-bottom"><span class="deck-meta"><span class="deck-count">' + mistakeNote + size + ' cards</span><span>' + progressLabel + '</span></span><span class="deck-mini-bar"><span class="deck-mini-fill" style="width:' + percent + '%"></span></span></span></button>';
    }
    deckGrid.innerHTML = html;
    overallRecalled.textContent = String(recalled);
    overallTotal.textContent = String(total);
    var cards = deckGrid.querySelectorAll(".deck-card");
    for (var j = 0; j < cards.length; j++) {
      (function (button) { button.addEventListener("click", function () { navigate(button.getAttribute("data-deck")); }); })(cards[j]);
    }
    updateMistakeBadge();
  }

  function renderDeckNav() {
    var html = "";
    for (var i = 0; i < DATA.decks.length; i++) {
      var deck = DATA.decks[i], active = activeDeck && deck.id === activeDeck.id;
      html += '<button class="path-step' + (active ? " active" : "") + '" type="button" data-deck="' + deck.id + '"' + (active ? ' aria-current="step"' : '') + '><span class="path-num">' + deck.id + '</span><span class="path-copy"><strong>' + deck.title + '</strong><span>' + (active ? "Now practising" : deck.cards.length + " cards · switch deck") + '</span></span></button>';
    }
    deckNav.innerHTML = html;
    var buttons = deckNav.querySelectorAll("button");
    for (var j = 0; j < buttons.length; j++) {
      (function (button) { button.addEventListener("click", function () { navigate(button.getAttribute("data-deck")); }); })(buttons[j]);
    }
  }

  function openHome() {
    activeDeck = null; current = null; showingResults = false;
    homeView.hidden = false; deckView.hidden = true; mistakeView.hidden = true;
    document.title = "Colour Lab — Edexcel IAL Chemistry Unit 5";
    footerNote.textContent = "Progress and mistakes are saved in this browser on this device. Every deck stays unlocked.";
    resetStatsButton.textContent = "Reset all saved stats";
    resetStatsButton.hidden = false;
    renderHome();
  }

  function openDeck(deck) {
    if (!deck) { openHome(); return; }
    activeDeck = deck; showingResults = false;
    homeView.hidden = true; deckView.hidden = false; mistakeView.hidden = true;
    deckView.style.setProperty("--deck-accent", deck.accent);
    activeBadge.textContent = deck.setBadge;
    activeEyebrow.textContent = deck.eyebrow;
    deckTitle.textContent = deck.title;
    activeDescription.textContent = deck.description;
    deckFooterMeta.textContent = deck.footer;
    footerNote.textContent = deck.footer + " · Progress and mistakes are saved on this device.";
    resetStatsButton.textContent = "Reset this deck's stats";
    resetStatsButton.hidden = false;
    document.title = deck.title + " · Colour Lab";
    renderDeckNav();
    updateMistakeBadge();
    window.scrollTo(0, 0);
    var reviewIds = null;
    if (focusedReview && focusedReview.deckId === deck.id) { reviewIds = focusedReview.ids; focusedReview = null; }
    startRound(reviewIds && reviewIds.length ? reviewIds : deck.cards.map(function (card) { return card.id; }));
  }

  function formatDate(timestamp) {
    if (!timestamp) return "";
    try {
      return new Date(timestamp).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
    } catch (error) { return ""; }
  }

  function openMistakeBook() {
    activeDeck = null; current = null; showingResults = false;
    homeView.hidden = true; deckView.hidden = true; mistakeView.hidden = false;
    document.title = "Mistake Book · Colour Lab";
    footerNote.textContent = "Mistake records are saved in this browser on this device. Correcting a card moves it to Corrected.";
    resetStatsButton.hidden = true;
    window.scrollTo(0, 0);
    renderMistakeBook();
  }

  function emptyMistakeMarkup(title, copy) {
    return '<div class="mistake-empty"><div class="empty-icon">' + BOOK + '</div><h2>' + title + '</h2><p>' + copy + '</p><button class="primary-button" id="emptyBrowse" type="button">Browse all decks ' + ARROW + '</button></div>';
  }

  function renderMistakeBook() {
    var counts = mistakeCounts(), entries = counts.entries;
    mistakeHeroActive.textContent = String(counts.active);
    mistakeHeroCorrected.textContent = String(counts.corrected);
    tabActiveCount.textContent = String(counts.active);
    tabCorrectedCount.textContent = String(counts.corrected);
    tabAllCount.textContent = String(counts.total);
    mistakeBadge.textContent = String(counts.active);
    mistakeBadge.classList.toggle("zero", counts.active === 0);
    clearMistakesButton.disabled = counts.total === 0;

    var tabs = document.querySelectorAll("[data-mistake-filter]");
    for (var t = 0; t < tabs.length; t++) {
      var isActive = tabs[t].getAttribute("data-mistake-filter") === mistakeFilter;
      tabs[t].classList.toggle("active", isActive);
      tabs[t].setAttribute("aria-selected", isActive ? "true" : "false");
    }

    var visible = entries.filter(function (e) {
      if (mistakeFilter === "active") return !e.entry.corrected;
      if (mistakeFilter === "corrected") return !!e.entry.corrected;
      return true;
    });

    if (!visible.length) {
      if (!counts.total) mistakeList.innerHTML = emptyMistakeMarkup("No mistakes saved yet.", "As you practise, every incorrect card will be written here automatically with the wrong choice, the correct answer and the time. Correcting it later will move it to Corrected.");
      else if (mistakeFilter === "active") mistakeList.innerHTML = emptyMistakeMarkup("Nothing waiting for review.", "Every saved mistake has been corrected. Open the Corrected tab to review them again, or choose another deck for fresh practice.");
      else if (mistakeFilter === "corrected") mistakeList.innerHTML = emptyMistakeMarkup("No corrected mistakes yet.", "Retry a card still marked Needs review. Once you answer it correctly, it moves here and stays in your log for future reference.");
      else mistakeList.innerHTML = emptyMistakeMarkup("No saved mistakes in this view.", "Choose another filter to see your recorded cards.");
      var browse = document.getElementById("emptyBrowse");
      if (browse) browse.addEventListener("click", function () { navigate(null); });
      return;
    }

    var html = "";
    for (var d = 0; d < DATA.decks.length; d++) {
      var deck = DATA.decks[d];
      var shown = visible.filter(function (e) { return e.deck.id === deck.id; });
      if (!shown.length) continue;
      var activeHere = entriesForDeck(deck).filter(function (e) { return !e.entry.corrected; });
      var headerNote = shown.length + " shown" + (activeHere.length ? " · " + activeHere.length + " needing review" : " · all corrected");
      var practiceButton = activeHere.length ? '<button class="primary-button practice-group" type="button" data-practice-deck="' + deck.id + '">Practice ' + activeHere.length + ' to review ' + ARROW + '</button>' : "";
      html += '<section class="mistake-group" aria-label="' + deck.title + ' mistakes"><div class="mistake-group-head"><div class="mistake-group-title"><span class="mistake-group-set" style="--group-accent:' + deck.accent + '">' + deck.id + '</span><div><h2>' + deck.title + '</h2><p>' + headerNote + '</p></div></div>' + practiceButton + '</div><div class="mistake-items">';
      for (var i = 0; i < shown.length; i++) {
        var item = shown[i], card = item.card, entry = item.entry, corrected = !!entry.corrected;
        var wrongText = entry.lastWrong || "Not recorded for this earlier attempt";
        var correctText = getChoice(card, card.answer).label;
        var when = formatDate(entry.lastAt);
        html += '<article class="mistake-item' + (corrected ? " corrected" : "") + '" data-mistake-card="' + card.id + '">' +
          '<div class="mistake-item-top"><span class="mistake-status ' + (corrected ? "is-corrected" : "needs-review") + '">' + (corrected ? "Corrected" : "Needs review") + '</span><button class="remove-mistake" type="button" data-remove-mistake="' + card.id + '">Remove</button></div>' +
          '<div class="mistake-item-name">' + card.name + '</div>' +
          '<p class="mistake-item-question">' + card.question + '</p>' +
          '<div class="mistake-answer wrong"><span>Your last wrong answer</span><strong>' + wrongText + '</strong></div>' +
          '<div class="mistake-answer right"><span>Correct answer</span><strong>' + correctText + '</strong></div>' +
          '<div class="mistake-item-meta"><span class="miss-count">Missed ' + entry.count + '×</span><span>' + (when ? "Last missed " + when : "Recorded in earlier practice") + '</span></div></article>';
      }
      html += '</div></section>';
    }
    mistakeList.innerHTML = html;

    var practiceButtons = mistakeList.querySelectorAll("[data-practice-deck]");
    for (var p = 0; p < practiceButtons.length; p++) {
      (function (button) {
        button.addEventListener("click", function () {
          var deckId = button.getAttribute("data-practice-deck");
          var ids = entriesForDeck(findDeck(deckId)).filter(function (e) { return !e.entry.corrected; }).map(function (e) { return e.card.id; });
          if (!ids.length) return;
          focusedReview = { deckId: deckId, ids: ids };
          navigate(deckId);
        });
      })(practiceButtons[p]);
    }
    var removeButtons = mistakeList.querySelectorAll("[data-remove-mistake]");
    for (var r = 0; r < removeButtons.length; r++) {
      (function (button) {
        button.addEventListener("click", function () {
          delete stats.mistakes[button.getAttribute("data-remove-mistake")];
          saveStats();
          updateMistakeBadge();
          renderMistakeBook();
        });
      })(removeButtons[r]);
    }
  }

  function navigate(deckId) {
    var hash = deckId ? "#deck/" + deckId : "#home";
    if (location.hash === hash) route(); else location.hash = hash;
  }

  function route() {
    if (location.hash === "#mistakes") { openMistakeBook(); return; }
    var match = (location.hash || "").match(/^#deck\/(\d+)$/);
    if (match && findDeck(match[1])) openDeck(findDeck(match[1])); else openHome();
  }

  function updateProgress() {
    var total = roundIds.length || (activeDeck ? activeDeck.cards.length : 0), count = mastered.size;
    masteredCount.textContent = String(count);
    totalCount.textContent = String(total);
    firstTryCount.textContent = String(firstTryCorrect);
    progressFill.style.width = (total ? count / total * 100 : 0) + "%";
    progressTrack.setAttribute("aria-valuemax", String(total));
    progressTrack.setAttribute("aria-valuenow", String(count));
  }

  function startRound(ids) {
    if (!activeDeck) return;
    roundIds = (ids && ids.length ? ids : activeDeck.cards.map(function (card) { return card.id; })).slice();
    queue = shuffle(roundIds);
    mastered = new Set(); missed = new Set(); seen = new Set();
    current = null; optionOrder = []; answered = false; selectedIndex = -1;
    firstTryCorrect = 0; roundRecorded = false; showingResults = false;
    resultArea.hidden = true; resultArea.innerHTML = "";
    quizArea.hidden = false;
    updateProgress();
    advance();
  }

  function advance() {
    if (!queue.length) { showResults(); return; }
    current = cardById(activeDeck, queue.shift());
    optionOrder = shuffle(current.options);
    answered = false; selectedIndex = -1;
    renderCard();
  }

  function renderCard() {
    var hasSwatches = activeDeck.choices && Object.keys(activeDeck.choices).length > 0;
    var optionsMarkup = optionOrder.map(function (key, index) {
      var choice = getChoice(current, key);
      var stateClass = "", mark = "";
      if (answered) {
        if (key === current.answer) { stateClass = " correct"; mark = CHECK; }
        else if (index === selectedIndex) { stateClass = " wrong"; mark = CROSS; }
        else stateClass = " dimmed";
      }
      return '<button class="option' + stateClass + '" type="button" data-index="' + index + '"' + (answered ? " disabled" : "") + '><span class="option-key">' + (index + 1) + '</span>' + swatchMarkup(choice) + '<span class="option-label">' + choice.label + '</span><span class="option-mark" aria-hidden="true">' + mark + '</span></button>';
    }).join("");

    var feedbackMarkup = "";
    if (answered) {
      var correct = optionOrder[selectedIndex] === current.answer;
      var answerLabel = getChoice(current, current.answer).label;
      var title = correct ? "Correct — " + answerLabel + "." : "Not quite — the correct answer is: " + answerLabel;
      var extra = correct ? current.note : current.note + " Saved to your Mistake Book. This card will come back at the end of the queue.";
      if (correct && stats.mistakes[current.id]) extra = current.note + " Saved mistake corrected — it is now in your Mistake Book under Corrected.";
      feedbackMarkup = '<div class="feedback ' + (correct ? "correct" : "wrong") + '" role="status"><span class="feedback-icon" aria-hidden="true">' + (correct ? CHECK : CROSS) + '</span><div class="feedback-copy"><p class="feedback-title">' + title + '</p><p class="feedback-note">' + extra + '</p></div></div>';
    }

    var nextLabel = answered && optionOrder[selectedIndex] === current.answer && queue.length === 0 ? "See results" : "Next card";
    var actionsMarkup = answered ? '<div class="card-actions"><span class="action-note">' + (optionOrder[selectedIndex] === current.answer ? "Lock it in, then keep moving." : "Saved to your Mistake Book and returning later.") + '</span><button class="primary-button" id="nextButton" type="button">' + nextLabel + " " + ARROW + '</button></div>' : "";
    var len = current.formula.length;
    var formulaClass = len > 24 ? " xxcompact" : len > 17 ? " xcompact" : len > 12 ? " compact" : "";

    quizArea.innerHTML = '<article class="flashcard" aria-label="Flashcard" data-card-id="' + current.id + '"><div class="card-meta"><span class="card-kicker">' + current.kicker + '</span><span class="d-count"><span>' + current.tagLabel + '</span>' + current.tag + '</span></div><div class="ion-stage"><div class="ion-name">' + current.name + '</div><h2 class="ion-formula' + formulaClass + '">' + current.formula + '</h2></div><p class="question-line">' + current.question + '</p><div class="options' + (hasSwatches ? "" : " text-options") + '" role="group" aria-label="Answer choices">' + optionsMarkup + '</div>' + feedbackMarkup + actionsMarkup + '</article>';

    var buttons = quizArea.querySelectorAll(".option");
    for (var i = 0; i < buttons.length; i++) {
      (function (button) { button.addEventListener("click", function () { choose(Number(button.getAttribute("data-index"))); }); })(buttons[i]);
    }
    var next = document.getElementById("nextButton");
    if (next) next.addEventListener("click", advance);
  }

  function choose(index) {
    if (answered || !current || index < 0 || index >= optionOrder.length) return;
    answered = true; selectedIndex = index;
    var key = optionOrder[index], correct = key === current.answer;
    var firstAttempt = !seen.has(current.id);
    seen.add(current.id);
    var deckStats = getDeckStats(activeDeck.id);
    deckStats.attempts += 1;
    if (!stats.perCard[current.id]) stats.perCard[current.id] = { right: 0, wrong: 0 };
    if (correct) {
      if (firstAttempt) firstTryCorrect += 1;
      stats.perCard[current.id].right += 1;
      mastered.add(current.id);
      if (stats.mistakes[current.id]) {
        stats.mistakes[current.id].corrected = true;
        stats.mistakes[current.id].correctedAt = Date.now();
      }
    } else {
      stats.perCard[current.id].wrong += 1;
      missed.add(current.id);
      queue.push(current.id);
      var entry = stats.mistakes[current.id] || { count: 0, lastAt: null, lastWrong: null, corrected: false };
      entry.count += 1;
      entry.lastAt = Date.now();
      entry.lastWrong = getChoice(current, key).label;
      entry.corrected = false;
      delete entry.correctedAt;
      stats.mistakes[current.id] = entry;
    }
    updateProgress();
    saveStats();
    updateMistakeBadge();
    renderCard();
  }

  function showResults() {
    showingResults = true;
    var total = roundIds.length, fullRound = total === activeDeck.cards.length;
    var deckStats = getDeckStats(activeDeck.id);
    if (!roundRecorded) {
      deckStats.roundsCompleted += 1;
      if (fullRound) {
        if (firstTryCorrect > deckStats.bestFirstTry) deckStats.bestFirstTry = firstTryCorrect;
        if (firstTryCorrect === total) deckStats.perfectRounds += 1;
      }
      roundRecorded = true;
      saveStats();
    }
    var missedCards = roundIds.filter(function (id) { return missed.has(id); }).map(function (id) { return cardById(activeDeck, id); });
    var perfect = firstTryCorrect === total;
    var title = perfect ? (fullRound ? "Every card, first try." : "Missed cards, now mastered.") : "Round complete — gaps found.";
    var sub = perfect ? "All " + total + " cards recalled correctly on the first attempt. This deck is secure; shuffle again whenever you want a quick warm-up." : "You recalled " + firstTryCorrect + " of " + total + " on the first try, then corrected the rest. Saved mistakes are listed below and in your Mistake Book.";
    var missedMarkup = "";
    if (missedCards.length) {
      missedMarkup = '<div class="missed-list" aria-label="Cards missed on the first try">' + missedCards.map(function (card) {
        return '<span class="missed-chip"><b>' + card.name + '</b>&nbsp;→&nbsp;' + getChoice(card, card.answer).label + '</span>';
      }).join("") + '</div>';
    }
    var secondary = missedCards.length ? '<button class="secondary-button" id="reviewMissed" type="button">Review missed (' + missedCards.length + ')</button>' : "";
    var bestLine = fullRound ? "Personal best on this deck: " + deckStats.bestFirstTry + " / " + activeDeck.cards.length + " first try · " + deckStats.perfectRounds + " perfect " + (deckStats.perfectRounds === 1 ? "round" : "rounds") : "Focused review · only the cards you missed";
    quizArea.hidden = true; quizArea.innerHTML = ""; resultArea.hidden = false;
    resultArea.innerHTML = '<div class="result-card"><div class="result-ring" style="--score:' + (total ? firstTryCorrect / total : 0) + '" role="img" aria-label="' + firstTryCorrect + ' out of ' + total + ' correct on the first try"><div class="ring-copy"><strong>' + firstTryCorrect + '<span style="font-size:.55em;opacity:.55;">/</span>' + total + '</strong><span>First try</span></div></div><p class="result-kicker">' + (perfect ? "Deck mastered" : "Retrieval round finished") + '</p><h2>' + title + '</h2><p class="result-sub">' + sub + '</p>' + missedMarkup + '<div class="result-actions"><button class="primary-button" id="playAgain" type="button">' + (fullRound ? "Shuffle all " + total : "Play all " + activeDeck.cards.length) + " " + ARROW + '</button>' + secondary + '</div><div class="personal-best">' + bestLine + '</div></div>';
    document.getElementById("playAgain").addEventListener("click", function () { startRound(); });
    var review = document.getElementById("reviewMissed");
    if (review) review.addEventListener("click", function () { startRound(missedCards.map(function (card) { return card.id; })); });
  }

  document.getElementById("restartRound").addEventListener("click", function () { startRound(); });
  document.getElementById("brandHome").addEventListener("click", function (event) { event.preventDefault(); navigate(null); });
  openMistakesButton.addEventListener("click", function () {
    mistakeFilter = "active";
    if (location.hash === "#mistakes") openMistakeBook(); else location.hash = "#mistakes";
  });
  var filterTabs = document.querySelectorAll("[data-mistake-filter]");
  for (var ft = 0; ft < filterTabs.length; ft++) {
    filterTabs[ft].addEventListener("click", function () {
      mistakeFilter = this.getAttribute("data-mistake-filter");
      renderMistakeBook();
    });
  }
  clearMistakesButton.addEventListener("click", function () {
    if (!Object.keys(stats.mistakes).length) return;
    if (window.confirm("Clear the entire mistake log? Your normal deck progress will stay.")) {
      stats.mistakes = {}; saveStats(); updateMistakeBadge(); renderMistakeBook();
    }
  });
  resetStatsButton.addEventListener("click", function () {
    if (activeDeck) {
      for (var i = 0; i < activeDeck.cards.length; i++) { delete stats.perCard[activeDeck.cards[i].id]; delete stats.mistakes[activeDeck.cards[i].id]; }
      delete stats.decks[activeDeck.id];
      saveStats(); updateMistakeBadge(); startRound();
    } else if (window.confirm("Reset saved progress and mistakes for all six decks?")) {
      stats = blankStats(); saveStats(); updateMistakeBadge(); renderHome();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (!activeDeck || event.metaKey || event.ctrlKey || event.altKey) return;
    var focused = document.activeElement;
    if (focused && focused.tagName === "BUTTON" && focused.id !== "nextButton" && focused.id !== "playAgain") return;
    if (showingResults) {
      if (event.key === "Enter" && (!focused || focused.tagName !== "BUTTON")) {
        event.preventDefault();
        var again = document.getElementById("playAgain");
        if (again) again.click();
      }
      return;
    }
    if (!current) return;
    if (!answered && ["1", "2", "3", "4"].indexOf(event.key) !== -1) {
      event.preventDefault();
      var buttons = quizArea.querySelectorAll(".option");
      var chosen = buttons[Number(event.key) - 1];
      if (chosen && !chosen.disabled) chosen.click();
    } else if (answered && event.key === "Enter") {
      event.preventDefault();
      var next = document.getElementById("nextButton");
      if (next) next.click();
    }
  });

  window.addEventListener("hashchange", route);
  route();
  updateMistakeBadge();
})();
