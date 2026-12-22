# **EyeSpiraling — Game Design Bible**

**Scope:** This file is lore and design canon. Runtime mechanics, configuration, active UI behavior, and balance values are defined by `src/config/GameConfig.ts`, the live engines, and the current mechanics documents. Narrative examples below do not override those sources.

# **1\. Core Concept & Visual Identity**

* **Title:** EyeSpiraling  
* **Genre:** Overstimulating I-Spy Roguelite with Round Timers  
* **Art Direction:** Cutesy chibi character sprites and ritual background CGs paired with standardized OpenMoji (SVG/PNGs) emojis—locked in for cross-OS visual uniformity while excluding branded/copyrighted icons—representing all intruders, ambient non-intruder spirits, and auxiliary UI icons.  
* **Premise:** You play as a blackhat exorcist hired under contractual duress by six competing cosmic cults to stabilize their unholy rituals. Your task is to excise interfering spirits, non-humans, and wayward humans while ignoring innocuous ambient spirits and surviving compounding roguelite hazards.

# **2\. Core Gameplay Loop & Rules**

## **Objective & Round Flow**

Survive until the ritual round timer reaches zero by excising mandated intruder targets, managing board hazards, and gathering Souls for upgrades.

## **Hitbox Integrity vs. Visual Decay**

Target intruders spawn onto the field and visually shrink over their active lifespan to manufacture urgency. To preserve input fairness in high-density fields, their clickable hitboxes remain locked at full spawn size until their timer fully lapses.

## **Hearts & Failure Rules (Default: 3 Hearts Max)**

* **Excising the Active Target:** Awards \+1 Soul (subject to active cult modifiers and boons) and advances the target queue immediately.  
* **Target Shrink Timer Expires:** Inflicts \-1 Heart penalty unless mitigated by a defensive Boon.  
* **Clicking Non-Intruders / Decoys:** Misclicking an ambient spirit, decoy emoji, or invalid candidate inflicts \-1 Heart penalty.  
* **Clicking Empty Canvas:** 0 Damage (safe whiffing permitted; no penalty for misclicks on blank backgrounds).  
* **0 Hearts Remaining:** Immediate ritual collapse triggering the current cult's specific Bad End cinematic.

## **HUD & Scanner System**

The bottom-right Intruder Scanner displays the immediate target profile or compact, color-coded scannable badges across visual categories, enabling high-speed identification amidst dense screen clutter.

## **Intermission Shop: Nyarlethotep**

Surviving a standard round opens the contract shop managed by your patron god's cynical messenger, Nyarlethotep. Banked Souls are exchanged for stackable Boons. Concurrently, players must draft 1 or more escalating Hazards per visit (ranging from minor nuisances to run-ending debuffs).

The `💤 Nya-rcoleptic Shop` Boon opens a paused, fresh Boon-only shop during active play. It has no Hazard offers or required Hazard picks. At `x1 / x2 / x3`, it provides `1 / 2 / 3` Heart Recovery offer slots. Each slot costs `10` Banked Souls and restores one full Heart, clears corruption, and clamps Hearts to the current run maximum. Each slot can be purchased once per shop opening; it is available only below maximum Hearts and with at least `10` Souls. Gameplay timers and physics resume only after closing the shop.

# **3\. Emoji Tagging & Category Architecture**

## **OpenMoji Import Filter Rules**

* **Asset Pack:** OpenMoji SVG/PNGs (excluding `extras-openmoji/brand` and any copyrighted/trademarked brand icons).  
* **Extras Inclusion:** Include `extras-openmoji` items whose `group` or `subgroups` name overlaps with mapped OpenMoji categories (e.g., `climate-environment`, `gardening`, `healthcare`, `technology`, `ui-element`).

## **Primary Categories (9 — Texting-Picker Order)**

* **Recent (Dynamic State Tag):** Applied dynamically to any emoji present as an intruder or cluster member during the current ritual round or the immediately preceding ritual round; drops off after two consecutive rounds of absence.  
* **Humanity:** Human faces, gestures, body parts, family/people icons (excluding professions), and expressive smileys (`people-body` minus `person-role`, plus `smileys-emotion`). *(e.g., 🙂, 👶, 👋, 🧠)*  
* **Nature:** Wild animals, landscapes, weather, and raw/unprepared plants from food groups (`animals-nature` plus raw plants from `food-drink`). *(e.g., 🐺, 🌲, ⛈️, 🍓)*  
* **Food:** Prepared dishes, drinks, edible nature items (`nest with eggs`, `cactus`, `mushroom`, `sheaf of rice`), and all non-predator animals (`food-drink` plus non-predator animals from `animals-nature`). *(e.g., 🍔, 🍄, 🐔, 🐄)*  
* **Society:** Places, buildings, travel/infrastructure, and human professions (`travel-places` plus `person-role`). *(e.g., 🏥, 🗽, 👩‍⚕️, 🚒)*  
* **Activity:** Sports, games, hobbies, performing arts, and celebratory events (`activities`). *(e.g., ⚽, 🎨, 🎲, 🎭)*  
* **Object:** Everyday tools, household goods, clothing, devices, and physical items (`objects`). *(e.g., 🔑, 📱, 🎒, 🕯️)*  
* **Symbol:** Warning signs, arrows, math/currency glyphs, hearts, zodiac/religion icons, and abstract UI markers (`symbols`). *(e.g., ⚠️, ♻️, ♈, 💔)*  
* **Flag:** National, regional, signal, and special-purpose flags (`flags`). *(e.g., 🏁, 🚩, 🏳️‍🌈, 🏴‍☠️)*

## **Sub-Categories (26 Total)**

### **People, Poses & Expressions (7)**

* **Face / Emotion:** Human, animal, or non-human faces, masks, expressive facial states, and mood/feeling symbols. *(e.g., 😭, 🐶, 👹, 💢, 💔)*  
* **Parts:** Isolated anatomical body parts or detached mechanical/object components. *(e.g., 👀, 🦷, 🦴, ⚙️)*  
* **Human:** Human faces and bodies, professions, once-human undead (zombies, vampires), transformed humans (werewolves), and human-hybrids (centaurs, mermaids). *(e.g., 🧍, 🧛, 🐺, 🧜‍♀️, 🧑‍🍳)*  
* **Full-Figure:** Head-to-toe depictions of humans, creatures, or characters shown from top to bottom. *(e.g., 🏃, 💃, 🐈, 🦖)*  
* **Position:** Hand gestures and people/figures in distinct poses, stances, or body orientations. *(e.g., 👍, 🙏, 🧎, 🤸)*  
* **Occupation:** Uniformed workers, job-specific tools, and recognizable professional roles. *(e.g., 👮, 👨‍🚀, 🩺, 🧯)*  
* **Age / Era:** Babies, children, elderly figures, and ancient or prehistoric relics and creatures. *(e.g., 👶, 👵, 🐣, 🦴, 🦕)*

### **World, Setting & Lore (11)**

* **Animal:** Living non-human creatures across land, sea, or air (mammals, birds, bugs, fish, reptiles). *(e.g., 🦊, 🐙, 🐝, 🦈)*  
* **Plant:** Trees, flowers, leaves, crops, fungi, and botanical elements. *(e.g., 🌻, 🌵, 🍄, 🌿)*  
* **Sea:** Marine life, ocean environments, watercraft, and nautical or beach gear. *(e.g., 🐋, 🌊, ⛵, 🐚)*  
* **Land:** Terrestrial animals, terrain, buildings, ground vehicles, and overland scenes. *(e.g., 🏔️, 🏠, 🦌, 🚜)*  
* **Sky:** Birds, flying insects, weather phenomena, aircraft, and atmospheric icons. *(e.g., 🦅, ☁️, ✈️, 🦋)*  
* **Natural:** Unprocessed organic matter, wildlife, raw terrain, and natural phenomena. *(e.g., 🪨, 🔥, 🌺, 🐻)*  
* **Artificial:** Man-made tools, machines, buildings, processed foods, and synthetic objects. *(e.g., 🤖, 🍕, 🏢, 🪛)*  
* **Myth:** Mythological, legendary, folklore, and supernatural beings or occult artifacts. *(e.g., 🐉, 🦄, 👻, 🔱, 👿)*  
* **Fable:** Fairy-tale, storybook, and classic fantasy tropes, characters, and magic. *(e.g., 🧙, 🧚, 🪄, 🏰, 🔮)*  
* **Space/Sci-fi:** Celestial bodies, spacecraft, aliens, robots, and futuristic technology. *(e.g., 🚀, 👽, 🪐, 🛸)*  
* **Seasonal:** Emojis tied to specific seasons or holidays and festive occasions. *(e.g., ❄️, 🎃, 🌸, 🎄, 🎆)*

### **Signs, Actions & Gear (8)**

* **Sign:** Functional UI/info icons, buttons, arrows, punctuation, math, currency, astrology/religion, cards, placards, and hand+heart gestures. *(e.g., ☢️, ➡️, 💲, 🃏, 🫶)*  
* **Double:** Emojis depicting two identical or paired subjects in a single icon. *(e.g., 🍒, 👯, 🥢, 👥)*  
* **Sport:** Athletes, sports equipment, venues, or actions tied to competitive athletics. *(e.g., 🏀, 🏄, 🥅, 🏅)*  
* **Hazard:** Danger signs, warnings, lethal/harmful items, and risky phenomena. *(e.g., ☣️, 💣, ⚡, 🗡️, ☠️)*  
* **Wearable:** Clothing, hats, glasses, jewelry, shoes, masks, and body accessories. *(e.g., 👑, 🎩, 👓, 👟, 💍)*  
* **Container:** Vessels, bags, boxes, cups, bowls, baskets, chests, and things designed to hold or carry items. *(e.g., 🎒, 📦, ☕, 🪣, 🎁)*  
* **Vehicle / Transport:** Cars, trains, boats, aircraft, bikes, rockets, and anything built to ride or travel in. *(e.g., 🚗, 🚂, 🚲, 🚤, 🚁)*  
* **Sound / Music:** Instruments, speakers, bells, horns, musical notes, and noise-making or audio icons. *(e.g., 🎸, 🔔, 📣, 🎵, 🥁)*

## **Color Categories (12 — OpenMoji Hex Approximation)**

Matched against OpenMoji fill hex codes using perceptual color distance (ignoring standard dark outline strokes):

* **Yellow** *(e.g., 🌟, 🍋, 🐤, 🧀)*  
* **Red** *(e.g., 🍎, 🌹, ❤️, 🚒)*  
* **Green** *(e.g., 🐸, 🌲, 🥦, ♻️)*  
* **Orange** *(e.g., 🍊, 🦊, 🎃, 🏀)*  
* **Pink** *(e.g., 🌸, 🐷, 🧠, 🎀)*  
* **Blue** *(e.g., 🐳, 💧, 💎, 🧢)*  
* **Purple** *(e.g., 🍇, 👾, 🔮, 🍆)*  
* **Black** *(e.g., 🕷️, 🎩, 🎱, 🐈‍⬛)*  
* **White** *(e.g., 👻, 💀, ❄️, 🐑)*  
* **Brown** *(e.g., 🐻, 🍫, 📦, 🪵)*  
* **Grey** *(e.g., 🪨, 🐘, ⚙️, 🐺)*  
* **Multi-color** *(e.g., 🌈, 🤡, 🪀, 🎨)*

Each emoji may carry one or more categories in each dimension: primary, sub-category, and color. Multiple color tags always include `Multi-color`, while retaining the discrete color tags.

# **4\. The 6 Cults, Mechanics & Bad Ends**

| Cult Name | Aesthetic & Lore | Core Mechanic | Bad End Description |
| :---- | :---- | :---- | :---- |
| **The Lambs of Lilith** | Chibi cultists clad in crimson and charcoal robes with glowing dot-eyes beneath deep hoods. | **Fecundity:** Duplicates target intruders into paired copies. Both must be cleared within the window. Missing either revokes souls earned for the pair and subtracts \-1 Heart. | Swarms of tiny chibi demons erupt from the ground, devouring all cultists and tearing directly through the fourth wall. |
| **The Concubines of Cthulhu** | Blood-soaked femcore; pink and lavender garments, decorative bows, exaggerated eyelashes, writhing tentacles. | **Girly-Pop:** Targets require a double-tap. Hit 1 plays a bubble pop SFX, encloses the icon in a sphere (+1 Soul). Hit 2 bursts the sphere and purges the target (+1 Soul). | The cult turns, pointing in unison while chanting "Perv\!" as a chibi police officer presses open handcuffs against the screen. |
| **Theocracy of Technology** | Cybernetic and steampunk chibi zealots worshipping the God-Machine via prosthetics and brass augmentations. | **Spot the Difference:** Screen bisects; the target scanner illuminates for only 0.25s. Players must locate anomalies between two crowded fields from memory. | The cultists gather to doomscroll alongside the fourth wall, seething over forum posts claiming AI will never amount to anything. |
| **The Court of Hastur** | Brilliant yellow robes; unnervingly cheerful and informal zealots who address the exorcist as "Ex-Comrade." | **OddOut:** Intruders spawn in clusters sharing traits except for one anomaly. Scanner states the shared tag; excise the single outlier. | Cultists gently pat your back, offering warm tea and telling you to try again whenever you feel ready. Canonically occurred to the protagonist. The only canon bad end. Only bad end where you see character sprite |
| **The Brotherhood** | Prismatic robes capped with erratic cone headwear (traffic cones, wizard caps, party hats, ice cream cones). | **Pinball:** Adds an active pinball game to the HUD. Ball launches on round start; draining ball costs \-1 Heart (3s cooldown). Controls: Left/Right or A/D. 1,000 pts \= \+1 Soul. | A misdirected ritual transforms the entire cult into women; most descend into panic, while a select few appear quietly euphoric. |
| **Nyarlethotep Nation** | Chibi primitivists clad strictly in foliage; radical technophobes waging war against all automated contrivances. | **e👁esp👁:** Scanner reveals only Main Category. Failure adds 1/3 Heart Corruption and gives Sub-Category; failure again adds 2/3 Corruption and gives Color; 3/3 Corruption consumes 1 Heart. | Cultists tie the exorcist down, forcing them to write angry forum posts insisting that advanced machinery is completely useless. |

# **5\. Cult Campaign Structure & Boss Fights**

## **Campaign Progression & Hazard Draft**

* **Round Structure:** 5 Standard Rounds (48s round limit) culminating in 1 God Boss Encounter (100s round limit). Runtime target windows are authoritative in GameConfig: standard 10s, campaign boss 7s, Homecoming Gauntlet 5s, and Azathoth 8s (7s boss base + 1s bonus). The Bible records lore and design intent; these runtime values are maintained in GAME_SYSTEMS_AND_MECHANICS.md and src/config/GameConfig.ts.
* **Hazard Scaling Table:**  
  * Round 1: 0 Hazards (launches immediately).  
  * Round 2: \+1 Hazard (1 total).  
  * Round 3: \+2 Hazards (3 total).  
  * Round 4: \+3 Hazards (6 total).  
  * Round 5: \+4 Hazards (10 total).  
  * Round 6 (Boss): 0 Drafted Hazards (shop access permitted).  
* **Pool Refill Rule:** When drafting multiple hazards during an intermission shop visit, the available card pool replenishes immediately after every individual selection, enabling instant stacking of duplicate hazards.  
* **Good Endings:** Subduing an elder deity allows the respective cult to harness them, unlocking a character portrait reveal of the protagonist.

## **God Boss Encounters**

| Entity / Cult | Phase 1 Mechanic (0–10 Intruders) | Phase 2 Mechanic (Post-10 Intruders) | Good Ending Outcome |
| :---- | :---- | :---- | :---- |
| **Lilith** | Mirror-casts 1 known Hazard per active intruder against the player. | Concurrently casts 2 random Hazards per target intruder. | Demon hordes still breach the floor, but remain friendly to the player, escorting them safely from the premises. |
| **Cthulhu** | Ensnares intruders in tentacles. Clicking one transfers the tentacle to a Heart container; clicking again while bound destroys that Heart. | Clicking any tentacle-bound intruder immediately consumes one full Heart. | Cultists discover Cthulhu demanded male sacrifices because Cthulhu is gay, rebranding into the Yanderes of Yaoi/Yuri. |
| **The God-Machine** | Drains all color from the ritual display; all identification tags switch strictly to Color-based requirements. | Layers heavy visual gaussian blur directly over the desaturated monochrome board. | The machine order concludes that forcing technological supremacy is inefficient, opting for moderate, balanced tech integration. |
| **Hastur** | Scanner displays an emoji matching the cluster category, prioritizing icons absent from the active cluster. | Reduces scanner window to a strict 1.0s flash before masking completely. | Hastur and his assembly cordially thank the exorcist and bid farewell before initiating mass group departure in his honor. |
| **Dagon** *(The Brotherhood)* | Grants \+100 pinball points per excise, but induces \-50 pts/sec passive pinball score drain (affects all active minigames). | Increases passive score drain to \-100 pts/sec; doubles drain penalties across all HUD minigames. | Witnessing Dagon's pathetic, fragile tantrums convinces the cultists to renounce misogyny, rebranding as The Siblinghood. |
| **Nyarlathotep** | Strips banked Souls and active Hazards back to base state, grants bonus budget, forces 10 hazard picks (pool refilling per pick), and heals to full. | Scrambles and shuffles all active Boons and drafted Hazards continuously after 10 intruders are cleared. | The primitivists logically assess that religion qualifies as organizational technology—then immediately discard logic and keep hating tech. |

# **6\. Final Stage: 6-Round Stacked Gauntlet**

## **Gauntlet Mechanics**

The Final Stage comprises 6 consecutive 100-second encounters (5s per target). Each round permanently cements that cult's base mechanic for the rest of the run, simultaneously running their God Boss encounter rules, with dynamic Boss Overdrive buffs triggering during the final 10 intruders of each round.

## **Permanent Mechanics Stacking Order**

* **Round 1 (Lilith):** Activates Fecundity (dual target copies).  
* **Round 2 (+ Cthulhu):** Stacks Girly-Pop (2-click requirement per target) on top of Fecundity.  
* **Round 3 (+ God-Machine):** Introduces bisected Spot the Difference layout atop Fecundity and Girly-Pop.  
* **Round 4 (+ Hastur):** OddOut logic scatters cluster members across both halves of the split canvas (unmirrored). Fecundity forces the OddOut cluster to duplicate on both screen halves, while the single target outlier only spawns on one side twice.  
* **Round 5 (+ Brotherhood):** Embeds the active Pinball module onto the UI, running concurrently with all split-screen search tasks.  
* **Round 6 (+ Nyarlathotep):** Synthesizes OddOut with e👁esp👁: one cluster entity acts as a secondary Impostor that matches the primary cluster. The initial clue provided deliberately excludes the secondary impostor, and subsequent clues follow the standard e👁esp👁 progression (Main \-\> Sub \-\> Color) while bypassing previously revealed types.

## **Final 10 Intuders: Boss Overdrive Buffs**

* **Lilith:** Rolls 2 random hazards per target; rolled hazards become permanent fixtures for the remainder of the gauntlet.  
* **Cthulhu:** Spawns interconnected webs of tentacles linking ambient spirits. Clicking any connected spirit snares a Heart; clicking a bound intruder claims a full Heart instantly.  
* **God-Machine:** Cuts and jumbles the viewport into a sliding puzzle. Target icons remain clickable in this state; dragging tiles near their anchors grants generous auto-snapping.  
* **Hastur:** Shuts down the scanner HUD completely, requiring visual deduction of both the shared category and the odd target.  
* **Dagon:** Amplifies HUD pinball point drain to \-200 pts/sec and quadruples score loss across any secondary HUD units.  
* **Nyarlathotep:** Forces an immediate re-draft of all inherited Lilith hazards and boons, rapidly scrambles boons/hazards on every target spawn during the final 10s, and restores player Souls/Hazards upon conclusion prior to the Azathoth encounter.

## **Final Stage Narrative Hooks**

The stacked pilgrimage is framed as a progression from intimate cult ritual to machine-scale convergence: every inherited mechanic becomes part of one increasingly unstable ceremony, while the exorcist's growing familiarity gives the player a narrative foothold amid rising pressure. This section is narrative canon; encounter timings and mechanics follow the live runtime configuration.


# **7\. Final Boss: Azathoth & The Two True Endings**

* **Total Encounter Duration:** 3 Minutes (180 Seconds)  
* **Intruder Window:** 8 seconds per target (7-second boss base + 1-second configured Azathoth bonus; modifiers may alter this runtime value)
* **Baseline State:** All 6 cult mechanics operate concurrently from start to finish.

## **Phase Progression**

* **Phase 1 (3:00 – 2:00):** Rotates randomly through Phase 1 versions of the previous 6 God Boss encounters. Shuffling into Nyarlathotep immediately fires the complete reset/rebuy shop loop (resetting spent Souls and Hazards, granting Souls to rebuy/restock Boons, forcing the 10-hazard pick loop with pool refills, and healing to full hearts).  
* **Phase 2 (2:00 – 1:00):** Simultaneously pairs and runs 2 God Boss Phase 2 profiles, cycling throughout the minute.  
* **Phase 3 (1:00 – 0:00):** Runs 3 concurrent God Boss encounters with enhanced Phase 2 parameters. Buffed Nyarlathotep events can now selectively downgrade active Boons or escalate draft tiers of player Hazards (including persistent Lilith hazards).

## **True Endings**

* **True Good Ending:** Azathoth takes a liking to the exorcist's tenacity, drifting away with all of its cosmic progeny. The protagonist achieves genuine self-validation and escapes the contract.  
* **True Bad Ending:** Mirroring the good ending narrative framing, Azathoth finds the exorcist annoying, decides they are a "stinky poopy head," and wakes up abruptly. Reality unspools instantly, leaving the protagonist completely invalidated.

# **8\. Technical & Implementation Guardrails**

## **Input Handling & Priority Rules**

* **Hitbox Z-Index Sorting:** Active target intruders are registered at highest cursor raycast priority, preventing misclicks when targets overlap dense fields of non-intruder ambient spirits.  
* **Input Grace Buffers:** Excising Phase 1 of a Girly-Pop target or clearing Copy \#1 of a Fecundity pair applies a \~0.20-second click absorption buffer to prevent double-click bleed-through from striking ambient spirits behind the cleared target.

## **Architecture & System Integration**

* **Shared HUD Minigame Interface:** The Pinball score container and any subsequent HUD minigames must inherit from a unified `IMinigameDrain` interface, allowing Dagon's score siphon debuffs to scale uniformly across all minigame components.  
* **Intermission Timer Decoupling:** All visual shrinkage interpolation, physics updates, and round timers must fully halt during Nyarlathotep shop interactions, draft phases, and reset intervals.  
* **Impostor / Target Refresh Pause Behavior:** For however long it takes for a new intruder to refresh or transition in, the round timer and only the shrink timer of the specific intruder slot being refreshed/regenerated freeze, while any other active intruders' shrink timers and HUD minigame physics (such as Pinball) continue running without freezing.

## **Development Roadmap & Open Records**

* Nyarlathotep's Boon & Hazard Master Catalog.  
* Master Tagged Emoji Database Schema (JSON data mapping the 9x26x12 OpenMoji categories).  
* Scripting for Final Stage Nyarlathotep entity-wipe narrative sequence.

