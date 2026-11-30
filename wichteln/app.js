// Wichtelstube – geheimes Wichteln ohne Server.
//
// Ablauf:
//  1. "Runde erstellen": Namen eingeben → zufällige Zuordnung (niemand zieht sich selbst).
//     Für jede Person wird ein zufälliger Loscode erzeugt. Der Name der beschenkten Person
//     wird mit einem aus diesem Code abgeleiteten Schlüssel (PBKDF2 + AES-GCM) verschlüsselt.
//  2. Der Familienlink enthält im #-Teil nur die Teilnehmerliste und die verschlüsselten Lose.
//     Der #-Teil wird nie an einen Server geschickt.
//  3. "Los ziehen": Mit dem eigenen Code lässt sich genau ein Los entschlüsseln.

(() => {
  const $ = (id) => document.getElementById(id);
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // ohne 0/O, 1/I
  const CODE_LENGTH = 10;
  const PBKDF2_ITERATIONS = 150000;

  // ---------- Hilfsfunktionen ----------
  const b64u = {
    encode(bytes) {
      let s = "";
      bytes.forEach((b) => (s += String.fromCharCode(b)));
      return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    },
    decode(str) {
      const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
      return Uint8Array.from(s, (c) => c.charCodeAt(0));
    },
  };

  function randomInt(max) {
    // gleichverteilt in [0, max)
    const limit = Math.floor(0x100000000 / max) * max;
    const buf = new Uint32Array(1);
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % max;
  }

  function makeCode() {
    let c = "";
    for (let i = 0; i < CODE_LENGTH; i++) c += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    return c.slice(0, 5) + "-" + c.slice(5);
  }

  const normalizeCode = (c) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

  // Sattolo-Algorithmus: ein einziger Kreis, also zieht sich niemand selbst
  // und es gibt keine "Ich beschenke dich, du mich"-Pärchen (ab 3 Personen).
  function derangement(n) {
    const p = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) {
      const j = randomInt(i);
      [p[i], p[j]] = [p[j], p[i]];
    }
    return p;
  }

  async function deriveKey(code, salt) {
    const base = await crypto.subtle.importKey("raw", enc.encode(normalizeCode(code)), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function seal(code, text) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(code, salt);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(text)));
    const out = new Uint8Array(salt.length + iv.length + ct.length);
    out.set(salt, 0); out.set(iv, 16); out.set(ct, 28);
    return b64u.encode(out);
  }

  async function open(code, sealed) {
    const bytes = b64u.decode(sealed);
    const key = await deriveKey(code, bytes.slice(0, 16));
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(16, 28) }, key, bytes.slice(28));
      return dec.decode(pt);
    } catch {
      return null;
    }
  }

  function shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------- Runde im Link ----------
  function readRound() {
    const hash = location.hash.slice(1);
    if (!hash.startsWith("r=")) return null;
    try {
      const data = JSON.parse(dec.decode(b64u.decode(hash.slice(2))));
      if (data.v !== 1 || !Array.isArray(data.n) || !Array.isArray(data.t)) return null;
      return data;
    } catch {
      return null;
    }
  }

  function roundLink(data) {
    const base = location.href.split("#")[0];
    return base + "#r=" + b64u.encode(enc.encode(JSON.stringify(data)));
  }

  function applyRoundInfo(round) {
    if (!round) return;
    if (round.title) {
      $("brand-name").textContent = round.title;
      document.title = round.title + " · Familienwichteln";
    }    if (round.b) $("rule-budget").textContent = round.b + " € pro Geschenk";
    const list = $("roster-names");
    list.replaceChildren(...round.n.map((name) => Object.assign(document.createElement("li"), { textContent: name })));
    $("roster").hidden = false;
  }

  // ---------- Tabs ----------
  function showTab(which) {
    const draw = which === "draw";
    $("draw-tab").setAttribute("aria-pressed", draw);
    $("setup-tab").setAttribute("aria-pressed", !draw);
    $("draw-panel").hidden = !draw;
    $("setup-panel").hidden = draw;
  }
  $("draw-tab").addEventListener("click", () => showTab("draw"));
  $("setup-tab").addEventListener("click", () => showTab("setup"));

  // ---------- Los ziehen ----------
  $("draw").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("draw-message");
    msg.className = "message";
    const round = readRound();
    if (!round) {
      msg.textContent = "Öffne zuerst den Familienlink, den du bekommen hast – dort steckt die Auslosung drin.";
      return;
    }
    const code = $("code").value;
    if (normalizeCode(code).length !== CODE_LENGTH) {
      msg.textContent = "Ein Loscode hat 10 Zeichen, z. B. ABCDE-23456.";
      return;
    }
    msg.textContent = "Das Los wird geöffnet …";
    for (const ticket of round.t) {
      const name = await open(code, ticket);
      if (name !== null) {
        msg.textContent = "";
        $("recipient").textContent = name;
        $("draw").hidden = true;
        $("result").hidden = false;
        return;
      }
    }
    msg.textContent = "Dieser Code passt zu keinem Los dieser Runde. Prüfe die Schreibweise und den Link.";
  });

  $("hide").addEventListener("click", () => {
    $("result").hidden = true;
    $("recipient").textContent = "";
    $("code").value = "";
    $("draw").hidden = false;
  });

  // ---------- Runde erstellen ----------
  let lastTickets = [];

  $("setup").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("setup-message");
    msg.className = "message";
    const names = $("names").value.split("\n").map((n) => n.trim()).filter(Boolean);
    const unique = new Set(names.map((n) => n.toLocaleLowerCase("de")));
    if (names.length < 2 || names.length > 40) {
      msg.textContent = "Es können 2 bis 40 Personen mitmachen.";
      return;
    }
    if (unique.size !== names.length) {
      msg.textContent = "Jeder Name darf nur einmal vorkommen – nimm bei gleichen Vornamen Spitznamen.";
      return;
    }
    if (names.some((n) => n.length > 60)) {
      msg.textContent = "Bitte höchstens 60 Zeichen pro Name.";
      return;
    }
    msg.textContent = "Die Lose werden gemischt …";

    const perm = derangement(names.length);
    const codes = names.map(() => makeCode());
    const sealed = await Promise.all(names.map((_, i) => seal(codes[i], names[perm[i]])));

    const budget = parseInt($("budget").value, 10);
    const title = $("round-name").value.trim();
    const data = { v: 1, n: names, t: shuffled(sealed) };
    if (title) data.title = title;
    if (budget > 0) data.b = budget;

    const link = roundLink(data);
    $("family-link").value = link;
    lastTickets = names.map((name, i) => ({ name, code: codes[i] }));

    $("tickets").replaceChildren(
      ...lastTickets.map(({ name, code }) => {
        const li = document.createElement("li");
        const label = document.createElement("span");
        label.textContent = name + ": ";
        const c = document.createElement("code");
        c.textContent = code;
        label.append(c);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "Kopieren";
        btn.addEventListener("click", () =>
          copy(`Hallo ${name}! 🎁\n\nDein persönlicher Loscode fürs Wichteln an Heiligabend: ${code}\n\nHier ziehst du dein Los:\n${link}\n\nPsst, nicht weitersagen! ✨`, btn));
        li.append(label, btn);
        return li;
      })
    );

    $("setup").hidden = true;
    $("sharing").hidden = false;
    msg.className = "message ok";
    msg.textContent = "Fertig! Die Codes werden nicht gespeichert – jetzt kopieren und verteilen.";
    history.replaceState(null, "", link);
    applyRoundInfo(data);
  });

  async function copy(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      const old = btn.textContent;
      btn.textContent = "Kopiert ✓";
      setTimeout(() => (btn.textContent = old), 1500);
    } catch {
      prompt("Zum Kopieren markieren:", text);
    }
  }

  function invitation() {
    const round = readRound() || {};
    const title = round.title || "Olivias Wichtelstube";
    const budget = round.b || 15;
    return `🎄 Willkommen in ${title}!

Ihr Lieben,

die Lose fürs Wichteln an Heiligabend liegen bereit! Öffnet die Wichtelstube und zieht euer Los mit eurem persönlichen Code. Dann erfahrt ihr, wen ihr beschenkt. Psst, das bleibt bis zur Bescherung geheim!

👉 Hier geht’s zur Wichtelstube
${$("family-link").value}

Das Wichtelbudget beträgt ${budget} €. Wenn ihr beim Auspacken für ein bisschen Verwirrung sorgen möchtet, verpackt euer Geschenk in mehreren Lagen und schreibt auf jede einen anderen Namen. Außen steht zum Beispiel „Für Mia“, darunter „Für Max“. Erst auf der innersten Lage steht der Name der Person, die ihr gezogen habt. 🎁

Viel Spaß beim Losziehen, Einpacken und Wichteln! ✨`;
  }

  $("copy-invite").addEventListener("click", (e) => copy(invitation(), e.currentTarget));
  $("copy-link").addEventListener("click", (e) => copy($("family-link").value, e.currentTarget));
  $("copy-all").addEventListener("click", (e) =>
    copy(
      "Familienlink: " + $("family-link").value + "\n\n" +
        lastTickets.map(({ name, code }) => `${name}: ${code}`).join("\n"),
      e.currentTarget
    ));

  // ---------- Start ----------
  const round = readRound();
  applyRoundInfo(round);
  if (!round) showTab("setup");
  window.addEventListener("hashchange", () => applyRoundInfo(readRound()));
})();
