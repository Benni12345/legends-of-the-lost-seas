# Art Direction – „Sunlit Toon Seas“

Visuelles Grundkonzept für **Legends of the Lost Seas**. Abgeleitet aus deinen Referenzen
(tropische Inseln, Hafendorf, Schneeinsel, Vulkan, stilisierte Helden, Kristallgolems,
Element-Effekte, Schiffe, Weltkarte), aber eigenständig: keine Figuren, Logos oder Designs
aus Blox Fruits, One Piece oder anderen Spielen.

**Grundsatz:** Ein Pinsel für alles. Alle Modelle bestehen aus wenigen, klaren Formen,
haben Cel-Shading mit 3 Lichtstufen und eine dunkle Outline. Dadurch passen Held, NPCs,
Gegner, Boot und Inseln zusammen – egal ob prozedural gebaut oder später als echtes 3D-Modell.

Alle Farbwerte stehen im Code in `src/config/art.ts` (eine Quelle für alles).

---

## 1. Farben

| Bereich | Farben | Regel |
|---|---|---|
| Himmel | `#3D9BE9` oben → `#CDEEFF` Horizont | immer hell und freundlich, Sonne warm `#FFF3D6` |
| Meer | Tief `#0B5E8C`, Mitte `#1FA4C9`, Flachwasser `#3FE0D0`, Schaum `#EAFCFF` | Türkis nur an Küsten (Meeresboden scheint durch) |
| Land | Sand `#F4D9A0`, Gras `#6CCB5F`/`#3E9E4F`, Fels `#B79B7E` | gesättigt, aber nie neon |
| Dorf | Holz `#A0643A`, Wände `#FFF2DC`, Dächer Rot `#D9534F` / Petrol `#2BB3A8` | Dächer sind die Farbakzente im Grün |
| Held | Mantel Petrol `#1F7A8C`, Gold `#FFC94A`, Schal Orange `#FF7A3D` | Orange = Erkennungsfarbe des Helden |
| Gegner | Stein `#6B7A8F`, Kristall Cyan `#5FF2FF` / Pink `#FF5FA2` | Gegner tragen leuchtende Kristalle = „gefährlich“ |
| Gefahr | Telegraph Rot `#FF3B4E` | Rot am Boden bedeutet IMMER „hier kommt ein Angriff“ |
| UI | Marine `#0E1E33`, Gold `#FFC94A`, HP `#FF4D6D`, Energie `#3FD0FF` | dunkle Paneele, goldene Ränder |

**Elementfarben (Kräfte):**
- Glut (Feuer): Kern `#FFD23F` → `#FF7A1A` → `#D8321E`
- Frost (Eis): Kern `#FFFFFF` → `#8FE3FF` → `#3B8FD9`
- Sturm (Blitz): Kern `#FFF27A` → `#B98CFF` → `#6A3DF0`

Jedes Element hat genau drei Töne (Kern, Mitte, Schatten). Neue Elemente (Wind, Erde,
Schatten, Licht …) bekommen ebenfalls drei Töne und dürfen sich nicht mit den bestehenden überschneiden.

**Seltenheiten:** Gewöhnlich Grau · Ungewöhnlich Grün · Selten Blau · Episch Violett · Legendär Orange · Mythisch Rot.

## 2. Charaktere

- **Proportionen:** ca. 4,5 Köpfe hoch, großer Kopf, kurze Beine, breite Schultern → lesbar auch auf dem Handy.
- **Gesicht:** große, hohe Augen mit Glanzpunkt, kein Mund im Prototyp (Anime-Minimalismus).
- **Silhouette zuerst:** Jede Figur hat ein Erkennungsmerkmal, das man als Schatten erkennt
  (Held: stachelige Haare + Stirnband + flatternder Schal; Mira: lange Haare; Okko: Glatze + Bandana).
- **Kleidung:** Mantel mit goldenem Saum, Gürtel, Stiefel. Maximal 4 Hauptfarben pro Figur.
- **Held „Abenteurer“:** Petrolfarbener Mantel, orangefarbener Schal, dunkle Hose, Schwert in der Hand.
  Bewusst anders als bekannte Piraten-Anime-Helden (kein Strohhut, keine rote Weste).

## 3. Inseln

- **Aufbau:** Strandring → Grasland/Biom → Hügel oder Gipfel. Jede Insel hat eine Landmarke, die man vom Meer aus sieht.
- **Biome erkennbar an einer Hauptfarbe:** Tropisch (Grün + Palmen), Wald (Dunkelgrün + runde Bäume),
  Wüste (Ocker + Kakteen), Schnee (Weiß + Tannen mit Schneespitzen), Vulkan (Dunkelbraun + Lava), Kristall (Violett-Grau + leuchtende Kristalle).
- **Low-Poly mit weichen Hängen:** Gelände ist glatt schattiert, Props sind facettiert.
- **Dörfer:** Fachwerkhäuser mit Satteldach, Laternen, Fässer, Marktstände – Türen zeigen zum Dorfplatz.

## 4. Gegner

- **Normale Gegner:** kompakt, breit, kleiner Kopf, große Fäuste. Material Stein + leuchtende Kristalle.
- **Lesbarkeit:** Kristalle leuchten heller, kurz bevor der Gegner zuschlägt (+ roter Kreis am Boden).
- **Varianten über Farbe/Größe** (Golemling grau-cyan, Moosgolem grün-pink), Bosse 3× so groß mit Kristallkrone und roten Augen.
- **Boss-Regel:** Jeder Angriff hat eine sichtbare Vorbereitung (Ausholen, Telegraph, Brüllen).

## 5. Spezialeffekte

- **Formensprache:** Kreise/Ringe (Flächenangriffe), Kugeln mit Spur (Projektile), Splitter (Eis/Kristall), Zickzack (Blitz).
- **Additiv leuchtend, kurz:** Effekte leben 0,2–1 s. Keine dauerhaften Partikelwolken.
- **Budget:** max. ~900 Partikel gleichzeitig (1 Draw Call). Auf „Niedrig“ wird die Partikelzahl halbiert.
- **Treffer-Feedback:** weißes Aufblitzen des Ziels, Schadenszahl, kurzer Hitstop, Kamerawackeln bei Krit/Boss.

## 6. HUD

- **Oben links:** Level-Medaille (Gold), HP-Balken (Pink-Rot), Energie (Cyan), aktive Essenz.
- **Oben rechts:** Gold, Perlen, Knöpfe für Menü, Karte, Einstellungen.
- **Rechts:** verfolgte Quest mit Fortschritt.
- **Unten Mitte:** 4 Fähigkeiten (Q/E/R/F) mit Cooldown-Kreis + Energiekosten, Heiltrank, darunter XP-Balken.
- **Keine Emojis**, nur eigene SVG-Icons. Schrift fett und abgerundet, immer mit Schatten über der 3D-Welt.
- **Mobil:** Joystick links, Kamera rechts wischen, große runde Knöpfe rechts unten.

## 7. Technische Regeln für Assets (Browser/CrazyGames)

| Asset | Budget |
|---|---|
| Spielercharakter | ≤ 5 000 Dreiecke, 1 Material + Outline |
| NPC / normaler Gegner | ≤ 3 000 Dreiecke |
| Boss | ≤ 10 000 Dreiecke |
| Props (Baum, Fels) | ≤ 500 Dreiecke, immer instanziert |
| Texturen | Farbpaletten-Textur (z. B. 256×256) statt Einzeltexturen; komprimiert (KTX2/Basis) |
| Format | glTF/GLB mit Draco- oder Meshopt-Kompression |
| Animationen | max. 30 fps gebacken, nur benötigte Clips |
| Gesamt-Download bis Spielstart | Ziel < 20 MB (Voraussetzung für die CrazyGames-Mobile-Startseite) |

Wiederverwendbare Materialien: Alle Welt-Props teilen sich ein Vertex-Color-Toon-Material.
Neue Modelle sollen ebenfalls Vertex-Farben oder eine gemeinsame Palettentextur nutzen.
