# Bildprompts für Konzepte und Assets

Ich kann hier keine Bilder generieren. Diese Prompts sind für ein Bildwerkzeug deiner Wahl gedacht.
Alle beginnen mit demselben **Stilblock**, damit die Ergebnisse zusammenpassen.
Im Spiel stecken bereits eigene, prozedural gebaute Platzhalter im selben Stil (siehe `src/models/`).

**Stilblock (immer voranstellen):**
> Original stylized 3D anime adventure game art, cel-shaded with three light steps and dark outlines,
> bright sunny palette (turquoise sea #3FE0D0, sand #F4D9A0, grass #6CCB5F, warm sun), clean readable
> silhouettes, low-poly friendly shapes, soft rounded forms, colorful but not neon, consistent art style,
> no existing anime characters, no logos, no text unless requested.

**Negativ-Prompt:**
> One Piece, Blox Fruits, straw hat, existing characters, brand logos, watermark, photorealistic, gritty, gore

---

1. **Hauptmenü + Logo** – Title screen for "Legends of the Lost Seas": golden italic logo with orange gradient and dark brown outline, small caps "LEGENDS OF THE" above, behind it a sunlit tropical harbor island at golden hour, small sailboat with a teal compass-rose sail, seagulls, wide 16:9 composition, logo centered upper third.
2. **Hauptcharakter** – Character turnaround sheet (front, side, back, T-pose) of a young adventurer, 4.5 heads tall, big expressive eyes, spiky dark-brown hair with an orange headband, teal long coat with golden trim, flowing orange scarf, dark pants, brown boots, short sword in right hand, neutral background.
3. **Startinsel „Morgenriff“** – Tropical starter island seen from a slight aerial angle: harbor village with half-timbered houses (red and teal roofs), central well, market stall, wooden pier reaching into turquoise shallows, natural stone arch on the west beach, palm trees, flower bushes, small hill with a stone shrine and floating violet crystal.
4. **Waldinsel „Smaragdhain“** – Dense emerald forest island with round-canopy trees and pines, hidden path, a giant ancient tree as landmark, light shafts, mossy rocks, river.
5. **Vulkaninsel „Glutschlund“** – Volcanic island with a tall cone and crater glowing orange, dark basalt slopes, lava streams, dead trees, ash in the air, dramatic but still colorful.
6. **Eisinsel „Frostwacht“** – Snowy mountain island with a small walled village, snow-tipped pine trees, glacier fortress on a cliff, pale blue ice rocks, clear sky.
7. **Drei Kräfte (VFX-Sheet)** – Effect sheet on a dark grid floor: (a) Ember – fireball with yellow core and orange flames plus a ring of fire, (b) Frost – ice shards bursting from the ground with snowflakes, (c) Storm – violet-yellow zigzag lightning strikes with spark bursts. Same camera angle for all three.
8. **Normaler Gegner „Golemling“** – Small stocky stone golem, blue-grey faceted rock body, tiny head with glowing yellow eyes, oversized fists, cyan crystals growing from its back, cute but threatening.
9. **Boss „Brakka, der Kristallkoloss“** – Huge crystal colossus, dark slate rock body, crown of glowing pink crystals, red eyes, massive fists, standing in a circular ruin arena with crystal pillars, menacing low angle.
10. **Schiff „Möwenschwinge“** – Small wooden sailboat, dark hull with teal trim, single cream sail with a teal compass-rose emblem, orange pennant, lantern at the stern, cutting through turquoise waves with white foam.
11. **HUD / UI** – Game UI mockup over a blurred island scene: top-left round gold level medal with pink HP bar and cyan energy bar, top-right gold and pearl counters, right side quest tracker card, bottom center four rounded square ability icons with cooldown overlays and key labels Q E R F, thin golden XP bar, navy panels with gold borders, no emojis.
12. **Weltkarte** – Stylized parchment-free sea map in top view: three concentric sea regions (inner turquoise "Azurgürtel", middle stormy "Sturmweite", outer dark "Abyssale Krone"), dashed storm wall ring, six small islands with distinct biomes (tropical, crystal, forest, desert, snow, volcano), compass in the corner.

---

## Wo kommen fertige Dateien hin?

| Asset | Pfad | Hinweis |
|---|---|---|
| 3D-Modelle (GLB) | `public/models/` | Loader in Phase 7 (AssetManager), ersetzt die prozeduralen Modelle |
| Texturen | `public/textures/` | KTX2 bevorzugt |
| Sounds/Musik | `public/audio/` | OGG + M4A, Musik gestreamt laden |
| Logo / Cover | `public/branding/` | Cover-Bilder werden zusätzlich im CrazyGames Developer Portal hochgeladen |
