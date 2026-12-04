# Legends of the Lost Seas

Ein eigenständiges 3D-Anime-Abenteuer-RPG für den Browser (CrazyGames).
Three.js + TypeScript + Vite. Keine Roblox-APIs, keine fremden Assets.

## Schnellstart

Voraussetzung: **Node.js 20 oder neuer** (https://nodejs.org).

```bash
npm install
npm run dev
```

Dann im Browser öffnen: **http://localhost:5173**
(Auf dem Handy im selben WLAN: die „Network“-Adresse, die Vite im Terminal anzeigt.)

Produktions-Build für CrazyGames:

```bash
npm run build      # Typprüfung + Build nach dist/
npm run preview    # Build lokal testen
```

Den **Inhalt** von `dist/` (nicht den Ordner selbst) als ZIP im CrazyGames Developer Portal hochladen.

## Auf Fly.io veröffentlichen (zum Testen und Teilen)

```bash
fly apps create lost-seas-benni   # nur beim ersten Mal; bei "name taken" anderen Namen wählen und in fly.toml eintragen
fly deploy
```

Danach läuft das Spiel unter `https://lost-seas-benni.fly.dev`. Fly baut das Projekt selbst (Dockerfile + nginx),
lokal muss nichts installiert sein außer `flyctl`. Die Maschine stoppt automatisch, wenn niemand spielt.

## Steuerung

| Aktion | Desktop | Mobil |
|---|---|---|
| Bewegen | WASD | Joystick links |
| Kamera | Maus (Klick ins Spiel sperrt den Zeiger) | rechts wischen |
| Springen / Sprinten | Leertaste / Shift | Knopf |
| Angriff (3er-Kombo) | Linksklick | großer Knopf |
| Schwerer Angriff | Rechtsklick | Knopf |
| Ausweichen | C | Knopf |
| Fähigkeiten | Q / E / R / F | 4 Knöpfe |
| Interagieren / Boot | G | Hinweis antippen |
| Heiltrank | H | Knopf |
| Charaktermenü / Karte / Einstellungen | Tab / M / O | Knöpfe oben rechts |

Alle Tasten sind in den Einstellungen (O) frei belegbar.

## Technische Entscheidung

**Three.js** statt Babylon.js:
- deutlich kleinerer Download (wichtig für das 20-MB-Ziel der CrazyGames-Mobile-Startseite),
- volle Kontrolle über Toon-Shader, Wasser und Partikel,
- deine bisherigen Browser-Projekte nutzen bereits Three.js + Vite.

**Architektur:**
- **Datengetrieben:** Inseln, Gegner, Items, Quests, NPCs und Kräfte sind reine Daten in `src/data/`. Neue Inhalte = neue Einträge, kein neuer Systemcode.
- **EventBus:** Systeme sprechen über Ereignisse (Gegner besiegt → Quest, XP, Sound, UI).
- **Reine Logik getrennt von Grafik:** `PlayerStats`, `Inventory`, `QuestManager`, `Shop`, `SaveManager` haben keine Three.js-Abhängigkeit → später 1:1 auf einem Server nutzbar.
- **Plattform-Schicht:** `src/platform/` kapselt das CrazyGames-SDK. Ohne SDK läuft das Spiel lokal ganz normal.
- **Zentrales Balancing:** `src/config/balance.ts` (XP-Kurve, Schadensformeln, Cooldowns, Preise).
- **Zentrale Farben:** `src/config/art.ts` + `docs/ART_DIRECTION.md`.

## Projektstruktur

```
src/
  main.ts                 Einstieg: Plattform, Laden, Titelbildschirm
  config/                 art.ts (Palette), balance.ts (alle Spielwerte/Formeln)
  core/                   Game (Spielschleife), EventBus, InputManager, Settings, Random/Noise
  render/                 Renderer, Toon-Materialien+Outline, Wasser, Himmel, VFX, Kamera
  models/                 Held/NPC-Rig, Golem, Schiff, Props (alles prozedural, eigener Stil)
  world/                  Terrain (Inselgenerator), World (Dorf, Steg, Landmarken, Kollision), Boat
  player/                 Player (Bewegung), PlayerCombat (Kombo, Heavy, Fernkampf), PlayerStats
  combat/                 CombatSystem (Treffer, Projektile, Schaden)
  abilities/              AbilitySystem (Q/E/R/F, Cooldowns, Energie, Effekte)
  enemies/                Enemy (KI-Zustände), Boss (Phasen), EnemyManager (Spawns, Beute)
  npc/                    Npc
  quests/                 QuestManager
  inventory/              Inventory, Shop
  save/                   SaveManager (austauschbares Backend)
  platform/               Platform (lokal), CrazyGamesPlatform (SDK v3)
  audio/                  AudioManager (prozedurale Sounds, iOS-Audio-Fix)
  ui/                     HUD, Menüs, Shop, Karte, Einstellungen, Dialoge, Touch-Steuerung
  data/                   islands, enemies, items, essences, quests, npcs
docs/                     ART_DIRECTION.md, ASSET_PROMPTS.md
```

## Stand: erste spielbare Version

Phase 1 komplett, dazu die Kerninhalte aus Phase 2–6 als spielbarer Prototyp:

- **Welt:** 6 Inseln im ersten Meer (Morgenriff mit Dorf, Steg, Steinbogen und Schrein; Kristallklippe mit Boss-Arena; 4 weitere Biom-Inseln begehbar, Inhalte folgen), Wasser-Shader, Himmel, Wolken, Sturmwand als Grenze.
- **Held:** Laufen, Sprinten, Springen, Fallen, Schwimmen, Ausweichen mit Unverwundbarkeit, Tod und Respawn.
- **Kampf:** 3er-Kombo, schwerer Angriff, Fernkampfwaffe, Zielhilfe, Krits, Rückstoß, Hitstop, Schadenszahlen.
- **3 Essenzen** (Glut, Frost, Sturm) mit je 4 Fähigkeiten und Mastery-Freischaltung.
- **Gegner:** Golemling, Moosgolem mit KI (IDLE/PATROL/CHASE/ATTACK/RETURN/DEAD) und sichtbarer Angriffsvorbereitung.
- **Boss:** Brakka mit 4 Angriffen, 2 Phasen, Arena-Logik, Boss-Lebensbalken, Beute.
- **Systeme:** Level/XP/Statuspunkte, Inventar, Händler, 4 Quests, Gold + Perlen, Speichern.
- **Boot:** Ein-/Aussteigen, Beschleunigen, Bremsen, Lenken, Wellenbewegung, Kollision mit Land.
- **UI:** komplettes HUD, Charaktermenü, Karte, Einstellungen mit Tastenbelegung, Touch-Steuerung.

### So testest du es

1. Titelbildschirm → „Abenteuer beginnen“.
2. Zu **Saya** auf den Hügel nördlich des Dorfes → Essenz wählen.
3. Mit **Mira** sprechen (Markierung **!**) → Golemlinge besiegen → zurück zu Mira (**?**).
4. Bei **Okko** Ausrüstung kaufen, im Menü (Tab) Statuspunkte verteilen.
5. Am Steg mit **G** ins Boot steigen, zur Kristallklippe im Südosten segeln (Karte: M).
6. Brakka besiegen, Kristallklinge aufheben.

**Entwickler-Cheats** (nur bei `npm run dev`): F7 Bossinsel · F8 Mastery · F9 +1000 XP · F10 +1000 Gold.
In der Browser-Konsole ist das Spiel als `window.__game` erreichbar.

## CrazyGames-Integration

Umgesetzt nach der offiziellen Doku (docs.crazygames.com), nur dokumentierte Funktionen:

| Anforderung | Umsetzung |
|---|---|
| SDK v3 laden + `SDK.init()` | `index.html`, `createPlatform()` mit Timeout und Fallback |
| `environment` (`local`/`crazygames`/`disabled`) | bei `disabled` lokaler Modus |
| `loadingStart` / `loadingStop` | Beginn/Ende des Ladebildschirms |
| `gameplayStart` / `gameplayStop` | Spielstart, Menüs, Dialoge, Tod/Respawn |
| `happytime()` | nur beim Bosssieg |
| Data Module (`data.getItem/setItem`) | Spielstand, < 1 MB, Migration aus localStorage |
| Midgame-Werbung | nur beim Respawn, max. alle 3 Min., Ton aus + Pause während der Werbung |
| `settings.muteAudio` + Listener | hat Vorrang vor der In-Game-Lautstärke |
| Gerätetyp | `user.systemInfo.device.type` statt Touch-Erkennung |
| Relative Pfade | `base: './'` in `vite.config.ts` |
| Keine Textauswahl / Doppeltipp-Zoom | `user-select: none` am `body` |
| iOS-Audio | AudioContext bei jeder Geste fortsetzen |
| Fortschritt | `reportGameCompletedPercentage` anhand abgeschlossener Quests |

Beim Hochladen im Portal: Orientierung Querformat, „Progress Save“ aktivieren (sonst ist das Data Module aus).
Basic Launch: keine Werbung (Fehler werden abgefangen). Full Launch: SDK, Gameplay-Events und Speichern sind Pflicht – alles vorbereitet.

## Multiplayer (später)

Aktuell reiner Einzelspieler. Der Spielstand liegt beim Client und ist damit manipulierbar.
Für Koop, PvP, Handel und Ranglisten braucht es einen **autoritativen Server** (z. B. Colyseus auf Fly.io),
der Schaden, Beute, XP und Inventar berechnet. Die reinen Logik-Module sind dafür bereits vom Rendering getrennt.

## Bekannte Grenzen

- Modelle sind prozedurale Platzhalter im finalen Stil – echte GLB-Modelle kommen in Phase 7.
- Keine Musik, nur prozedurale Soundeffekte und Meeresrauschen.
- Charaktere bestehen aus vielen Einzelteilen (Draw Calls). Für Mobilgeräte werden sie in Phase 7 zusammengeführt bzw. durch GLB ersetzt.
- Die 4 äußeren Inseln sind begehbar, haben aber noch keine NPCs/Gegner.
