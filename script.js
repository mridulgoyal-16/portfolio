/* ---------------------------------------------------------------
   The pointer.

   The system cursor is hidden in CSS and this draws the replacement: an
   orange square that follows the mouse, and unrolls a label when it is
   over something that will do something.

   What the label says comes from the element's own data-cursor, so the
   markup decides — "View project" on a case study, "Coming soon" on the
   one with no URL yet, "Open" on a contact. Anything clickable without
   one still gets the square at full size, so the pointer always answers
   "can I click this?" even when nobody wrote a label.
   --------------------------------------------------------------- */

(function () {
  "use strict";

  var fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  if (!fine.matches) return;              // a touch screen has no pointer to replace

  var cursor = document.getElementById("cursor");
  var label  = document.getElementById("cursor-label");
  if (!cursor || !label) return;

  cursor.style.display = "flex";

  var x = 0, y = 0;
  var queued = false;

  // The position is written inside a frame rather than on every mousemove:
  // the browser fires those faster than it paints, and writing a transform
  // per event is work thrown away.
  var mark = cursor.querySelector(".cursor-mark");
  var GAP  = 10;                          // flex gap between square and label
  var EDGE = 12;                          // breathing room at the window edge

  // How wide the thing will be once the label has finished unrolling, not how
  // wide it is right now. offsetWidth mid-transition is a smaller number, and
  // deciding on that means the flip never fires for a label that has only
  // just opened.
  // The square is two sizes now and animates between them, so its width is
  // read rather than assumed — otherwise the centring drifts by a few pixels
  // for the length of every transition.
  function wanted() {
    var m = mark.offsetWidth;
    if (!cursor.classList.contains("is-labelled")) return m;
    return m + GAP + label.scrollWidth;
  }

  function paint() {
    queued = false;

    // The box is laid out from its left edge, so reversing the row puts the
    // square at the right end of it — and the whole box then has to move left
    // by its own width for the square to stay under the pointer.
    // Width and height are read separately: the mark is a square in two of
    // its three states and a tall thin bar in the other, so one number
    // cannot centre both axes.
    var mw = mark.offsetWidth;
    var mh = mark.offsetHeight;
    var w = wanted();
    var flip = x + w + EDGE > window.innerWidth;

    cursor.classList.toggle("is-flipped", flip);
    var left = flip ? x - w + (mw / 2) : x - (mw / 2);
    cursor.style.transform = "translate(" + left + "px, " + (y - mh / 2) + "px)";
  }

  document.addEventListener("mousemove", function (event) {
    x = event.clientX;
    y = event.clientY;
    if (!cursor.classList.contains("is-on")) cursor.classList.add("is-on");
    if (!queued) { queued = true; requestAnimationFrame(paint); }
  });

  // Leaving the window, or dropping into a devtools pane, should take the
  // square with it — otherwise it is left stranded at the last edge.
  document.addEventListener("mouseleave", function () {
    cursor.classList.remove("is-on");
  });
  document.addEventListener("mouseenter", function () {
    cursor.classList.add("is-on");
  });

  var CLICKABLE = 'a[href], button, [role="tab"], .project-link, input, textarea, select, summary';

  // Text the pointer could actually select — a direct text node of its own,
  // not a wrapper that merely contains one somewhere below.
  function holdsText(el) {
    if (!el) return false;
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && n.nodeValue.trim()) return true;
    }
    return false;
  }

  function describe(event) {
    var hit = event.target.closest(CLICKABLE + ', [data-cursor]');
    if (!hit) {
      cursor.classList.remove("is-live", "is-labelled");
      cursor.classList.toggle("is-text", holdsText(event.target));
      return;
    }

    cursor.classList.add("is-live");
    cursor.classList.remove("is-text");

    var says = hit.getAttribute("data-cursor");
    if (says) {
      // Only rewrite when it actually changed: setting textContent restarts
      // the width transition, so moving within one card would make the label
      // stutter on every pixel.
      if (label.textContent !== says) label.textContent = says;
      cursor.classList.add("is-labelled");
    } else {
      cursor.classList.remove("is-labelled");
    }
  }

  document.addEventListener("mouseover", function (event) {
    describe(event);
    paint();                              // the width just changed; re-decide
  });

  // mouseover alone is not enough: leaving a card for blank page fires no
  // mouseover at all in some paths, and the label would stay open.
  document.addEventListener("mouseout", function (event) {
    if (!event.relatedTarget) {
      cursor.classList.remove("is-labelled", "is-live", "is-text");
    }
  });
})();


/* ---------------------------------------------------------------
   Sections. Work, Fun and About are tabs over one column; the
   choice is mirrored into the URL hash so a section can be linked to
   and survives a reload.
   --------------------------------------------------------------- */

(function () {
  "use strict";

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.rail-item[role="tab"]'));
  if (!tabs.length) return;

  var hero = document.getElementById("hero");

  function select(tab, updateHash) {
    // The hero introduces the work, so it travels with that panel rather
    // than sitting above all three.
    if (hero) hero.hidden = tab.id !== "tab-work";

    tabs.forEach(function (other) {
      var on = other === tab;
      var panel = document.getElementById(other.getAttribute("aria-controls"));
      other.setAttribute("aria-selected", on ? "true" : "false");
      if (panel) panel.hidden = !on;
    });

    if (updateHash) {
      var name = tab.id.replace(/^tab-/, "");
      history.replaceState(null, "",
        location.pathname + location.search + (name === "work" ? "" : "#" + name));
    }
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () { select(tab, true); });
  });

  document.getElementById("rail").addEventListener("keydown", function (event) {
    var i = tabs.indexOf(document.activeElement);
    if (i === -1) return;
    var next = event.key === "ArrowDown" || event.key === "ArrowRight" ? i + 1
             : event.key === "ArrowUp"   || event.key === "ArrowLeft"  ? i - 1
             : -1;
    if (next === -1) return;
    event.preventDefault();
    var target = tabs[(next + tabs.length) % tabs.length];
    target.focus();
    select(target, true);
  });

  var fromHash = document.getElementById("tab-" + location.hash.replace(/^#/, ""));
  select(fromHash || tabs[0], false);
})();


/* ---------------------------------------------------------------
   The gallery filters. One kind at a time — there is no "all" — so
   the panel opens on the comics and the rest is a click away.
   --------------------------------------------------------------- */

(function () {
  "use strict";

  var filters = Array.prototype.slice.call(document.querySelectorAll(".filter[data-filter]"));
  var items   = Array.prototype.slice.call(document.querySelectorAll(".gallery li[data-kind]"));
  var gallery = document.querySelector(".gallery");
  var empty   = document.querySelector(".gallery-empty");
  if (!filters.length || !items.length) return;

  function show(kind) {
    var found = 0;

    // The kind goes on the list itself so the stylesheet can lay each one
    // out on its own terms — the comics need a wider column than the
    // illustrations do.
    if (gallery) gallery.setAttribute("data-showing", kind);

    items.forEach(function (item) {
      var on = item.getAttribute("data-kind") === kind;
      item.hidden = !on;
      if (on) found++;
    });

    // A filter with nothing behind it still has to say something, or the
    // page just looks broken below the buttons.
    if (empty) empty.hidden = found > 0;

    filters.forEach(function (button) {
      var on = button.getAttribute("data-filter") === kind;
      button.classList.toggle("is-on", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  filters.forEach(function (button) {
    button.addEventListener("click", function () {
      show(button.getAttribute("data-filter"));
    });
  });

  // Start on whichever button the markup marked, so the opening state is
  // decided in one place rather than hard-coded twice.
  var first = document.querySelector(".filter.is-on[data-filter]") || filters[0];
  show(first.getAttribute("data-filter"));
})();


/* ---------------------------------------------------------------
   The rolling half of the headline. One phrase at a time, inside a
   box the sizer holds open so the sentence never re-wraps.
   --------------------------------------------------------------- */

(function () {
  "use strict";

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var words = Array.prototype.slice.call(document.querySelectorAll(".roll-word"));
  if (words.length < 2) return;

  var i = 0;

  setInterval(function () {
    // Leaving and arriving are different states: the one going out rises as
    // it fades, the one coming in starts below. One class cannot do both.
    var out = words[i];
    out.classList.remove("is-on");
    out.classList.add("is-out");
    setTimeout(function () { out.classList.remove("is-out"); }, 400);

    i = (i + 1) % words.length;
    words[i].classList.add("is-on");
  }, 2300);
})();
