# 🎄 adventwinner (Adventsbot)

Füllt Adventskalender-Gewinnspiele **vor**. Abschicken tust du selbst.

Das Tool öffnet jeden Kalender in einem echten Browser, der im Docker-Container auf dem NAS läuft. Sobald ein Teilnahmeformular erscheint, trägt es deine Daten ein und markiert die Felder grün. Das funktioniert auch, wenn das Formular erst nach dem Klick aufs Türchen oder in einem iframe erscheint.

**Bewusst nicht automatisiert:** Häkchen bei Teilnahmebedingungen und Newsletter, CAPTCHAs, Lösungswörter, Passwörter und der Klick auf „Absenden“. So nimmst du selbst teil und bleibst gewinnberechtigt.

## Einrichtung auf der Synology

GitHub Actions baut bei jedem Push auf `main` automatisch das Image `ghcr.io/intracy/adventwinner:latest`. Das NAS baut nichts selbst, es lädt nur das fertige Image.

Auf dem NAS brauchst du einen Ordner, z. B. `/volume1/docker/adventwinner`, mit diesen Dateien:

- `docker-compose.yml` aus diesem Repo
- `.env` mit `AGENTMAIL_API_KEY=...` (Vorlage: `.env.example`)
- `data/config.yaml` mit deinen Daten (Vorlage: `data/config.example.yaml`)

`data/kalender.yaml` wird beim ersten Start automatisch angelegt.

So startest du:

- **Container Manager:** Projekt → Erstellen → Pfad auswählen → vorhandene `docker-compose.yml` verwenden.
- **Per SSH:** `sudo docker compose up -d`

Ein Update holst du in Container Manager mit Projekt → Aktion → „Erstellen“ bzw. neu bauen, per SSH mit `sudo docker compose pull && sudo docker compose up -d`.

Danach öffnest du das Panel unter `http://<NAS-IP>:8080`.

## Tagesablauf

1. Ab 10 Uhr zeigt das Panel die Kalender für heute. Mit `NTFY_URL` bekommst du dazu eine Push-Nachricht.
2. **Nächster Kalender ▶** öffnet den Kalender rechts im Browser.
3. Klick das Türchen. Die Daten werden eingefüllt, und unten rechts erscheint „Adventsbot: X Felder ausgefüllt“.
4. Prüfe die Felder, setze die Häkchen, löse das Quiz bzw. CAPTCHA und schick das Formular ab.
5. **✓ Erledigt** speichert den Status und öffnet direkt den nächsten Kalender. **Überspringen** geht auch.
6. Ist das Formular erst später erschienen und leer geblieben, klick **Neu ausfüllen**.

Unten links im Panel stehen die **Bestätigungsmails** aus `tobias.lindner@agentmail.to`. Mit **Im Browser öffnen** lädt der Link rechts im Browser. Viele Links bestätigen schon beim Öffnen, deshalb fragt das Panel vorher nach.

Die Browser-Logins bleiben in `data/browser-profil` gespeichert. Wo ein Konto nötig ist (z. B. bei BILD, FOCUS oder t-online), meldest du dich einmal an und bist dann für alle Tage eingeloggt.

## Kalender bearbeiten

Im Panel blendest du einen Kalender mit **✕** dauerhaft aus, er taucht dann an keinem Tag mehr auf. Unter **„Ausgeblendete anzeigen“** am Ende der Liste holst du ihn wieder zurück. Gespeichert wird das in `data/status.json`.


`data/kalender.yaml` enthält 70 Kalender, aktiv sind 68. Die Liste stammt von adventskalender-gewinnspiele.de und einfach-sparsam.de, Duplikate sind schon entfernt.

- Einen Kalender schaltest du mit `aktiv: false` ab.
- Neue Kalender hängst du einfach unten an, z. B. die von mein-adventskalender.de.
- Wenn zwei Einträge auf derselben Zielseite landen, markiert das Panel das ab dem ersten Öffnen als **Duplikat**.

Änderungen gelten sofort, ein Neustart ist nicht nötig. Nur nach Änderungen an `docker-compose.yml` musst du den Container neu starten.

## Sicherheit

Panel und Browser sind ohne Passwort erreichbar. Gib die Ports 8080 und 6080 deshalb **nicht ins Internet frei**. Für unterwegs nutzt du VPN oder Tailscale. Mit `VNC_PASSWORD` schützt du zusätzlich die Browser-Ansicht.
