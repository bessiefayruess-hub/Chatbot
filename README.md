# Visuelles Wasserzeichen-Tool

Ein kleines Hilfstool, um Bilder direkt im Browser mit einem sichtbaren Wasserzeichen zu versehen — ohne Server-Upload, alles läuft clientseitig.

## Nutzung

`index.html` im Browser öffnen und:

1. Bild per Drag & Drop oder Dateiauswahl hochladen.
2. Wasserzeichen-Typ wählen (Text oder Logo-Bild) und Text/Schrift/Farbe/Größe/Deckkraft/Rotation einstellen.
3. Position per Voreinstellungs-Buttons wählen oder das Wasserzeichen direkt auf dem Bild verschieben (ziehen). Alternativ als Kachel-Muster über die gesamte Fläche legen.
4. Format (PNG/JPEG) wählen und Bild herunterladen.

## Dateien

- `index.html` – Struktur/Formular
- `style.css` – Layout und Styling
- `script.js` – Bildverarbeitung über `<canvas>`

---

# Wichtelstube (`wichteln/`)

Geheimes Familienwichteln für Heiligabend – ohne Server, ohne Anmeldung.

1. `wichteln/index.html` öffnen (über einen Webserver oder GitHub Pages; `crypto.subtle` braucht HTTPS oder `localhost`).
2. **Runde erstellen**: Namen eingeben (2–40), optional Rundenname und Budget → „Lose vorbereiten“.
3. Den **Familienlink** in die Gruppe teilen und jeder Person ihren **Loscode** einzeln schicken.
   „Einladung für die Gruppe kopieren“ erzeugt den fertigen Gruppentext (mit Link und Budget).
4. **Los ziehen**: Link öffnen, Code eingeben → man sieht nur, wen man selbst beschenkt.

Die Zuordnung ist ein einziger Kreis (niemand zieht sich selbst, keine Pärchen ab 3 Personen). Jedes Los ist mit dem jeweiligen Code verschlüsselt (PBKDF2 + AES-GCM) und steckt im `#`-Teil des Links, der nie an einen Server geht. Hinweis: Wer die Runde erstellt, sieht alle Codes und könnte sie theoretisch ausprobieren.

Bilder liegen in `wichteln/img/` (Olivia als Muckiwichtel, Backwichtel, Brain-Wichtel, Schlafwichtel, Handstand beim Aufdecken). Das Geschenkfoto im Hero ist aus einem Handy-Screenshot ausgeschnitten – bei Bedarf durch das Original ersetzen.
