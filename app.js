/* Colour Lab — unified quiz engine · Edexcel IAL Chemistry Unit 5 */
(function () {
  "use strict";

  var DATA = window.COLOUR_LAB;
  if (!DATA || !DATA.decks) return;
  var STORAGE_KEY = "colour-lab-u5-v2";

  var homeView = document.getElementById("homeView");
  var deckView = document.getElementById("deckView");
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

  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  var CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  var stats = loadStats();
  var activeDeck = null;
  var queue = [];
  var roundIds = [];
  var mastered = new Set();
  var missed = new Set();
  var seen = new Set();
  var current = null;
  var optionOrder = [];
  var answered = false;
  var selectedIndex = -1;
  var firstTryCorrect = 0;
  var roundRecorded = false;
  var showingResults = false;

  function blankStats() { return { perCard: {}, decks: {} }; }

  function loadStats() {
    var fallback = blankStats();
    try {
      var parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!parsed) return fallback;
      return { perCard: parsed.perCard || {}, decks: parsed.decks || {} };
    } catch (error) { return fallback; }
  }

  function saveStats() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stats)); } catch (error) {}
  }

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

  function recalledCount(deck) {
    var count = 0;
    for (var i = 0; i < deck.cards.length; i++) {
      var record = stats.perCard[deck.cards[i].id];
      if (record && record.right > 0) count += 1;
    }
    return count;
  }

  function shuffle(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = copy[i]; copy[i] = copy[j]; copy[j] = temp;
    }
    return copy;
  }

  function getChoice(card, key) {
    if (activeDeck && activeDeck.choices && activeDeck.choices[key]) return activeDeck.choices[key];
    return { label: key };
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
      var deck = DATA.decks[i];
      var count = recalledCount(deck);
      var size = deck.cards.length;
      total += size; recalled += count;
      var percent = size ? count / size * 100 : 0;
      var progressLabel = count > 0 ? count + " / " + size + " recalled" : "Not started yet";
      html += '<button class="deck-card" type="button" data-deck="' + deck.id + '" style="--accent:' + deck.accent + '" aria-label="Open ' + deck.title + ', ' + size + ' cards">' +
        '<span class="deck-card-top"><span class="deck-number">' + deck.setBadge + '</span><span class="deck-go" aria-hidden="true">' + ARROW + '</span></span>' +
        '<span class="deck-kicker">' + size + ' cards · ' + deck.eyebrow.split("·")[0].trim() + '</span>' +
        '<span class="deck-card-title">' + deck.title + '</span><span class="deck-desc">' + deck.subtitle + '</span>' +
        '<span class="deck-card-bottom"><span class="deck-meta"><span class="deck-count">' + size + ' cards</span><span>' + progressLabel + '</span></span><span class="deck-mini-bar"><span class="deck-mini-fill" style="width:' + percent + '%"></span></span></span></button>';
    }
    deckGrid.innerHTML = html;
    overallRecalled.textContent = String(recalled);
    overallTotal.textContent = String(total);
    var cards = deckGrid.querySelectorAll(".deck-card");
    for (var j = 0; j < cards.length; j++) {
      (function (button) { button.addEventListener("click", function () { navigate(button.getAttribute("data-deck")); }); })(cards[j]);
    }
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
    homeView.hidden = false; deckView.hidden = true;
    document.title = "Colour Lab — Edexcel IAL Chemistry Unit 5";
    footerNote.textContent = "Progress is saved in this browser on this device. Every deck stays unlocked.";
    resetStatsButton.textContent = "Reset all saved stats";
    resetStatsButton.hidden = false;
    renderHome();
  }

  function openDeck(deck) {
    if (!deck) { openHome(); return; }
    activeDeck = deck; showingResults = false;
    homeView.hidden = true; deckView.hidden = false;
    deckView.style.setProperty("--deck-accent", deck.accent);
    activeBadge.textContent = deck.setBadge;
    activeEyebrow.textContent = deck.eyebrow;
    deckTitle.textContent = deck.title;
    activeDescription.textContent = deck.description;
    deckFooterMeta.textContent = deck.footer;
    footerNote.textContent = deck.footer + " · Progress is saved separately for this deck.";
    resetStatsButton.textContent = "Reset this deck's stats";
    resetStatsButton.hidden = false;
    document.title = deck.title + " · Colour Lab";
    renderDeckNav();
    window.scrollTo(0, 0);
    startRound(deck.cards.map(function (card) { return card.id; }));
  }

  function navigate(deckId) {
    var hash = deckId ? "#deck/" + deckId : "#home";
    if (location.hash === hash) route(); else location.hash = hash;
  }

  function route() {
    var match = (location.hash || "").match(/^#deck\/(\d+)$/);
    if (match && findDeck(match[1])) openDeck(findDeck(match[1])); else openHome();
  }

  function updateProgress() {
    var total = roundIds.length || (activeDeck ? activeDeck.cards.length : 0);
    var count = mastered.size;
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
      var extra = correct ? current.note : current.note + " This card will come back at the end of the queue.";
      feedbackMarkup = '<div class="feedback ' + (correct ? "correct" : "wrong") + '" role="status"><span class="feedback-icon" aria-hidden="true">' + (correct ? CHECK : CROSS) + '</span><div class="feedback-copy"><p class="feedback-title">' + title + '</p><p class="feedback-note">' + extra + '</p></div></div>';
    }

    var nextLabel = answered && optionOrder[selectedIndex] === current.answer && queue.length === 0 ? "See results" : "Next card";
    var actionsMarkup = answered ? '<div class="card-actions"><span class="action-note">' + (optionOrder[selectedIndex] === current.answer ? "Lock it in, then keep moving." : "It will return later in this round.") + '</span><button class="primary-button" id="nextButton" type="button">' + nextLabel + " " + ARROW + '</button></div>' : "";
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
    var key = optionOrder[index];
    var correct = key === current.answer;
    var firstAttempt = !seen.has(current.id);
    seen.add(current.id);
    var deckStats = getDeckStats(activeDeck.id);
    deckStats.attempts += 1;
    if (!stats.perCard[current.id]) stats.perCard[current.id] = { right: 0, wrong: 0 };
    if (correct) {
      if (firstAttempt) firstTryCorrect += 1;
      stats.perCard[current.id].right += 1;
      mastered.add(current.id);
    } else {
      stats.perCard[current.id].wrong += 1;
      missed.add(current.id);
      queue.push(current.id);
    }
    updateProgress();
    saveStats();
    renderCard();
  }

  function showResults() {
    showingResults = true;
    var total = roundIds.length;
    var fullRound = total === activeDeck.cards.length;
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
    var sub = perfect ? "All " + total + " cards recalled correctly on the first attempt. This deck is secure; shuffle again whenever you want a quick warm-up." : "You recalled " + firstTryCorrect + " of " + total + " on the first try, then corrected the rest. The missed cards are listed below for one more look.";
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
  resetStatsButton.addEventListener("click", function () {
    if (activeDeck) {
      for (var i = 0; i < activeDeck.cards.length; i++) delete stats.perCard[activeDeck.cards[i].id];
      delete stats.decks[activeDeck.id];
      saveStats();
      startRound();
    } else if (window.confirm("Reset saved progress for all six decks?")) {
      stats = blankStats(); saveStats(); renderHome();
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
})();
