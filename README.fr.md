<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — le circuit comme donnée" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <b>Français</b> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="version 0.12.0" src="https://img.shields.io/badge/version-0.12.0-3f8f63?style=flat-square&labelColor=09130f">
  <img alt="DeepSeek Harness 0.2.2-rc.5 | 0.3.0-rc.4 | 0.4.0-rc.2" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5%20%7C%200.3.0--rc.4%20%7C%200.4.0--rc.2-173127?style=flat-square&labelColor=09130f">
  <img alt="node 22.19 ou plus récent" src="https://img.shields.io/badge/node-%E2%89%A522.19-173127?style=flat-square&labelColor=09130f">
  <img alt="42 outils" src="https://img.shields.io/badge/42-tools-a2843f?style=flat-square&labelColor=09130f">
  <img alt="licence MIT" src="https://img.shields.io/badge/license-MIT-173127?style=flat-square&labelColor=09130f">
</p>

# Protean

Un agent sait lire une fiche technique, mais il ne peut pas piloter un éditeur de schéma graphique. Les outils EDA classiques enferment les circuits derrière des pixels et des fichiers de projet binaires : l'agent ne peut ni inspecter la connectivité, ni comparer une révision, ni prouver que la netlist correspond au dessin.

**Protean transforme le circuit entier en JSON canonique et comparable** — ticks entiers, bibliothèque de symboles, fils, jonctions et étiquettes. À partir de cette source unique de vérité, **42 outils déterministes** dérivent la netlist, l'ERC, la revue d'ingénierie, la nomenclature, la simulation à quatre valeurs et horlogée, un PCB deux couches routé en traversant, ainsi qu'EDIF 2.0.0 OrCAD et les scripts ADI vérifiés dans Proteus 9 — avec **448 tests unitaires**, **52 vérifications de bout en bout** et **6 exemples de circuits exécutables**.

## Fonctionnalités

- **Une source unique de vérité.** Netlist, ERC, nomenclature, SVG, diff de révisions et export EDIF sont des fonctions pures du même document JSON canonique.
- **Géométrie entière exacte.** Les coordonnées vivent sur une grille de ticks entiers de 0,01 pouce : l'identité d'un point est une clé de chaîne déterministe et des conceptions identiques se sérialisent octet pour octet.
- **Des contrôles d'ingénieur avant la fabrication.** L'ERC strict attrape les broches non connectées, les conflits de sortie et les collisions d'étiquettes et d'alimentation ; la revue vérifie le découplage, la limitation de courant des LED, les entrées flottantes et les broches inutilisées.
- **Vérification à quatre valeurs et horlogée.** Évalue la logique `0/1/X/Z`, échantillonne les fronts d'horloge discrets de `74HC74/161/595` et verrouille la CI sur 6 exemples de bancs de test versionnés.
- **PCB deux couches complet.** Pastilles traversantes à perçage métallisé, DRC géométrique exact, routage A* et par arbre couvrant minimal compatible vias, et contrôle de complétude `ratsnest` (`counter` routé en 26 pistes, 0 erreur DRC, 0 liaison non routée) — sur une pile d'annulation distincte du schéma.
- **Échange réel avec Proteus 9.** Exporte EDIF 2.0.0 graphique OrCAD 9.2 et des scripts d'affectation de modèles ADI vérifiés directement dans Proteus 9 Professional.

## De plus près

<table width="100%">
  <tr>
    <td width="50%"><img src="docs/images/showcase/counter-schematic.svg" alt="Schéma du compteur rendu par renderSvg depuis examples/counter"><br><sub><b>Compteur — schéma.</b> Rendu moteur par <code>renderSvg</code> depuis <code>examples/counter</code> : un 74HC74 et un 74HC86 sur une paire d'alimentation commune.</sub></td>
    <td width="50%"><img src="docs/images/showcase/counter-pcb.svg" alt="PCB du compteur importé avec pcbFromDesign et routé avec routeAllPcb"><br><sub><b>Compteur — PCB.</b> Importé avec <code>pcbFromDesign</code>, routé avec <code>routeAllPcb</code>, contrôlé avec <code>checkPcb</code> : 26 pistes, 0 erreur DRC, 0 connexion non routée.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/showcase/decoder-schematic.svg" alt="Schéma du décodeur 74HC138 rendu par renderSvg depuis examples/decoder"><br><sub><b>Décodeur — schéma.</b> Rendu moteur par <code>renderSvg</code> depuis <code>examples/decoder</code> : un décodeur 3 vers 8 74HC138, tous les chemins d'activation inclus.</sub></td>
    <td width="50%"><img src="docs/images/proteus-majority.png" alt="La conception majority importée dans Proteus 9 Professional et simulée"><br><sub><b>Majority — import réel dans Proteus 9.</b> <code>examples/majority</code> importé dans Proteus 9 Professional avec le script ADI appliqué : <code>Y = AB + AC + BC</code>.</sub></td>
  </tr>
</table>

Chaque SVG de vitrine est une sortie réelle du moteur, régénérée par `npm run showcase` ; le panneau Proteus est une capture d'une exécution réelle de Proteus 9 Professional. Les conventions visuelles sont documentées dans [docs/design-language.md](docs/design-language.md).

## Démarrage rapide

Clonez le dépôt, compilez le bundle et enregistrez-le auprès de DeepSeek Harness :

```sh
git clone https://github.com/DRAG0NM/Protean-DSH.git
cd Protean-DSH
npm ci
npm run build
dsh plugin add .
```

Le dépôt GitHub est `Protean-DSH` ; le paquet npm s'appelle `@drag0nm/protean`.

Redémarrez le profil (`dsh web`, ou l'application de bureau) pour que le Host charge le plugin compilé. Tous les outils `protean_*` apparaissent dans la session suivante.

Comme le paquet déclare `dsh.bundle.patch`, `dsh plugin add` le traite comme un bundle. Il prend en charge DeepSeek Harness `0.2.2-rc.5`, `0.3.0-rc.4` et `0.4.0-rc.2` (les outils déclarent `host: 'independent'` pour les sessions multi-hôtes), et DSH `0.3.0-rc.4` / `0.4.0-rc.2` exigent Node `^24.22.3 || >=26.13.1`. `@deepseek-ai/cordis` et `@deepseek-ai/dsh-tools` restent volontairement dans `peerDependencies` pour qu'une seconde copie physique ne masque jamais le registre Harness en cours d'exécution.

## Outils

Les 42 outils couvrent un flux de travail matériel complet en six étapes ; dépliez la référence ci-dessous pour chaque commande.

| Étape | Livrable principal | Périmètre |
|---|---|---|
| **Écrire** | Schéma canonique et éditions réversibles | 13 outils — symboles, composants, fils, jonctions, étiquettes, annulation et rétablissement |
| **Analyser** | Netlist vérifiée, règles, nomenclature et diff | 6 outils — netlist, ERC, nomenclature, revue d'ingénierie, résumé, diff de révisions |
| **Simuler** | Tables de vérité et formes d'onde horlogées | 3 outils — évaluation combinatoire, échantillonnage horlogé, banc de test |
| **Placer** | Placement sans chevauchement et câblage orthogonal | 3 outils — placement sur grille, routage simple, routage par lot avec obstacles |
| **PCB** | Routage deux couches, DRC et liaisons non routées | 12 outils — import, état, DRC, ratsnest, déplacement, rotation, routage, rendu, export, annulation et rétablissement |
| **Livrer** | SVG autonome, JSON, EDIF et texte ADI | 5 outils — SVG, JSON canonique, EDIF 2.0.0, script ADI, import |

<details>
<summary>Référence complète des outils (42 outils)</summary>

### Édition du schéma et historique

| Outil | Ce qu'il fait |
|---|---|
| `protean_library` | Lister les symboles de schéma plaçables, avec leur nombre de broches |
| `protean_package_list` | Lister les empreintes de la bibliothèque de boîtiers PCB, avec leur nombre de pastilles |
| `protean_new` | Démarrer un schéma vide dans cette session |
| `protean_status` | Rapporter le contenu de la feuille et la disponibilité de l'annulation ou du rétablissement |
| `protean_add_part` | Placer un composant et renvoyer son repère de référence |
| `protean_update_part` | Déplacer, tourner, mettre en miroir ou revaloriser un composant placé |
| `protean_delete_part` | Supprimer un composant et les fils qui aboutissaient à ses broches |
| `protean_connect` | Relier deux broches, en ajoutant des jonctions là où il en faut |
| `protean_wire` | Tracer des fils orthogonaux entre deux points |
| `protean_junction` | Ajouter une jonction pour que des fils qui se croisent ou se superposent se rejoignent |
| `protean_label` | Nommer un net |
| `protean_undo` | Reculer le schéma d'une édition |
| `protean_redo` | Avancer le schéma d'une édition annulée |

### Analyse et revue

| Outil | Ce qu'il fait |
|---|---|
| `protean_netlist` | Dériver les nets et lister les broches de chacun |
| `protean_check` | Lancer le contrôle des règles électriques |
| `protean_bom` | Regrouper les composants en nomenclature, en tableau ou en CSV |
| `protean_review` | Relire la conception comme un ingénieur : découplage, courant des LED, entrées flottantes, broches d'IC inutilisées, nets sans étiquette, composants sans valeur |
| `protean_digest` | Résumer le schéma en JSON lisible par machine |
| `protean_diff` | Comparer deux révisions, en séparant les changements de document des changements de connectivité |

### Simulation et vérification

| Outil | Ce qu'il fait |
|---|---|
| `protean_simulate` | Évaluer le réseau logique et rapporter le niveau de chaque net et les conflits |
| `protean_simulate_clocked` | Faire avancer le circuit cycle par cycle et enregistrer une forme d'onde |
| `protean_testbench` | Exécuter des niveaux de net attendus sur le schéma et rapporter succès ou échec |

### Placement et routage

| Outil | Ce qu'il fait |
|---|---|
| `protean_autoplace` | Disposer les composants sur une grille sans chevauchement des corps |
| `protean_route` | Router une connexion en contournant les corps de symboles |
| `protean_route_all` | Router un lot de connexions en contournant les corps de symboles en un seul appel |

### PCB

| Outil | Ce qu'il fait |
|---|---|
| `protean_pcb_from_design` | Construire un PCB à partir des nets du schéma, en utilisant la bibliothèque de boîtiers |
| `protean_pcb_status` | Rapporter la carte, le résumé de ses règles, ses liaisons non routées et l'état d'annulation du PCB |
| `protean_pcb_check` | Lancer le contrôle des règles de conception sur la carte de la session ou sur un document donné |
| `protean_pcb_ratsnest` | Lister une liaison non routée par paire de pastilles non connectées, pour chaque net multi-pastilles |
| `protean_pcb_move_footprint` | Déplacer une empreinte vers une position absolue sur la carte |
| `protean_pcb_rotate_footprint` | Tourner une empreinte de 90, 180 ou 270 degrés autour de son origine |
| `protean_pcb_route` | Router une connexion pastille à pastille, à l'écart des autres nets, éventuellement par vias |
| `protean_pcb_route_all` | Router toutes les pastilles des nets sélectionnés le long d'un arbre couvrant minimal |
| `protean_pcb_render` | Produire un document PCB en SVG autonome |
| `protean_pcb_export` | Renvoyer la carte en texte JSON canonique |
| `protean_pcb_undo` | Reculer le PCB d'une édition, sans toucher à l'historique du schéma |
| `protean_pcb_redo` | Avancer le PCB d'une édition annulée |

### Documents et échange

| Outil | Ce qu'il fait |
|---|---|
| `protean_render` | Produire la feuille en document SVG autonome |
| `protean_export` | Renvoyer toute la conception en texte JSON canonique |
| `protean_export_edif` | Écrire la feuille en EDIF 2.0.0 graphique compatible OrCAD, importable par Proteus |
| `protean_export_adi` | Écrire le script Proteus ASCII Data Import qui attache les modèles de simulateur aux composants importés |
| `protean_import` | Remplacer la conception ouverte par un document exporté |

</details>

Les conceptions vivent en mémoire, indexées par session. Protean n'écrit rien sur disque : `protean_export`, `protean_pcb_export`, `protean_render`, `protean_pcb_render`, `protean_export_edif` et `protean_export_adi` renvoient du texte, et l'agent écrit les fichiers avec son propre outil de système de fichiers, sous la politique de bac à sable du Harness.

## Invariants de conception et frontières de confiance

- **Aucune E/S de fichier implicite.** Les fonctions du moteur et des outils renvoient des données ; rien n'ouvre, n'écrit ni ne supprime un chemin. Une écriture disque n'a lieu que lorsque l'appelant enregistre explicitement le texte renvoyé.
- **Une seule copie du Harness, par contrat.** Les dépendances de pair tiennent une seconde copie de `@deepseek-ai/dsh-tools` hors de l'arbre, pour que le registre d'outils du Harness reste unifié.
- **Règles prudentes pour les nets inconnus.** Une pastille ou une piste sans net déclaré agit comme du cuivre bloquant dans le DRC et le routage, jamais comme supposée identique au cuivre voisin.
- **Couverture stricte des bancs de test.** Un net cible absent rapporte `(missing)` et fait échouer le cas au lieu de se résoudre silencieusement en `Z`.
- **Périmètre numérique déterministe.** Les composants numériques modélisés donnent des niveaux à quatre valeurs déterministes ; les dispositifs analogiques ou mixtes non modélisés sont explicitement signalés `unsupported-part` plutôt que devinés.
- **Recherche bornée.** Le routage reste dans le contour de la carte et s'arrête proprement au budget de treillis `maxNodes` (250 000 par défaut) au lieu de renvoyer des chemins qui violent le cuivre.

## Le document de conception

```json
{
  "version": 1,
  "sheet": { "width": 1100, "height": 850 },
  "parts": [
    { "ref": "R1", "symbol": "R", "at": { "x": 100, "y": 140 }, "rotation": 0, "mirror": "none", "value": "10k", "properties": {} }
  ],
  "wires": [{ "id": "w1", "a": { "x": 100, "y": 100 }, "b": { "x": 100, "y": 120 } }],
  "junctions": [],
  "labels": [{ "net": "OUT", "at": { "x": 100, "y": 160 } }]
}
```

Les coordonnées sont des ticks entiers de 0,01 pouce : la connectivité est exacte et la sérialisation canonique produit des octets identiques pour des conceptions identiques. Les décisions d'architecture sont documentées dans [docs/design.md](docs/design.md).

### Vérifier une conception

Chacun des six exemples versionnés empaquette un flux de travail complet — schéma JSON, attentes du banc de test et exports EDIF et ADI Proteus identiques octet pour octet :

| Exemple | Ce que c'est |
|---|---|
| `nand` | Une porte NAND 74HC00 attaquée par deux états logiques ; vérifie la table de vérité |
| `toggle` | Un 74HC74 rebouclé sur lui-même ; vérifie Q après un, deux et quatre fronts montants |
| `majority` | Le classique `Y = AB + AC + BC` en NAND seuls, bâti sur les primitives du simulateur Proteus |
| `half-adder` | Un 74HC08 et un 74HC86 ; couvre toute la table de vérité |
| `counter` | Un 74HC74 et un 74HC86 sur une paire d'alimentation commune ; contrôle d'alimentation plus quatre fronts montants |
| `decoder` | Un 74HC138 ; table 3 vers 8 complète plus les trois chemins de désactivation |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
npm run showcase       # régénérer docs/images/showcase/*.svg depuis counter et decoder
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` exécute le banc de test de chaque exemple et sort en erreur au moindre écart. `npm run verify:edif` vérifie que chaque `design.edf` et `design.adi` versionné correspond octet pour octet au moteur. `npm run verify:pack` contrôle `npm pack --dry-run` pour garantir que les fichiers de publication requis sont présents, sans fuite de sources ni de fichiers temporaires. `npm run showcase` rend le schéma du compteur, le PCB du compteur routé et le schéma du décodeur ; il échoue à la moindre erreur DRC ou connexion non routée.

## Ouvrir la feuille dans Proteus

Protean exporte un EDIF 2.0.0 graphique au dialecte OrCAD Capture 9.2 (`File > Import ECAD Files` dans Proteus), en portant les symboles, le placement, les fils et la netlist pour la vérification de netlist intégrée à Proteus.

À côté de `design.edf`, `protean_export_adi` génère un script ASCII Data Import (`design.adi`) qui lie les modèles primitifs Proteus correspondants par nom de composant :

1. `File > Import ECAD Files` → choisir `design.edf`, cliquer sur **Continue**.
2. Fermer l'onglet ECAD Importer pour que le projet soit transmis.
3. `Tools > ASCII Data Import Tool` → choisir `design.adi`.
4. Lancer la simulation (**F12**) ; cliquer sur un `LOGICSTATE` pour le basculer.

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# ou, depuis une session d'agent : protean_export_edif et protean_export_adi,
# puis enregistrer le texte renvoyé en design.edf et design.adi
```

Les portes primitives et les stimuli interactifs (`LOGICSTATE`, `LOGICPROBE`, `NOT`, `AND_2`, `OR_2`, `NAND_2`, `NOR_2`, `XOR_2`, `AND_3`, `OR_3`, `NAND_3`, `NOR_3`) s'importent prêts à simuler directement ; les composants de la série 74HC exportent des symboles et des netlists complets, afin que Proteus lie de vrais modèles de composants à la demande.

Deux règles de disposition préservent une reconstruction propre de la netlist à l'import : chaque broche ne porte qu'un seul fil (le fan-out passe par des jonctions en T sur l'intérieur des fils), et les fils restent à l'extérieur des corps de symboles. Les six exemples livrent des fichiers `design.edf` et `design.adi` correspondants, vérifiés octet pour octet par `npm run verify:edif`.

## Configuration et Model Context Protocol

Les clients MCP peuvent exécuter le même moteur de 42 outils via stdio :

```json
{
  "mcpServers": {
    "protean": {
      "command": "node",
      "args": ["/path/to/Protean-DSH/bin/protean-mcp.js"]
    }
  }
}
```

Le serveur implémente `initialize`, `tools/list` et `tools/call`, en maintenant une session de conception par processus.

## Développement

Vérifié sur Node 24 ; la sortie compilée `dist` est du JavaScript pur ciblant Node 22.19 ou plus récent.

```sh
npm ci
npm run build         # tsc : src/*.ts -> dist/*.js avec imports .js réécrits
npm run typecheck
npm test              # 448 tests unitaires exécutés directement depuis TypeScript
npm run verify        # 52 vérifications de bout en bout sur dist, canal MCP inclus
npm run verify:design # les six bancs de test d'exemple
npm run verify:edif   # les six exports EDIF et ADI face au moteur
npm run verify:pack   # vérifie le contenu du tarball npm
npm run check:readmes # vérifie que les six README correspondent aux 42 outils
npm run examples      # régénère les fichiers JSON, EDF et ADI des exemples
npm run showcase      # régénère les SVG de vitrine rendus par le moteur
npm run check         # typecheck, tests, build, smoke et les six exemples
```

Les tests unitaires importent directement les sources TypeScript via le retrait des types de Node avec `--test-isolation=none`, et tournent proprement dans des bacs à sable mono-processus sans étape de build préalable. Les détails de packaging et de publication sont dans [docs/publishing.md](docs/publishing.md).

## Feuille de route

L'évolution active se concentre sur l'import de composants `.LIB` de fabricant, une sémantique explicite de broche non connectée, les exports de couches de fabrication et l'import EDIF inverse — voir [docs/roadmap.md](docs/roadmap.md) pour les jalons prévus et les limites techniques.

## Autres projets de DRAG0NM

- [Pare-DSH](https://github.com/DRAG0NM/Pare-DSH) — Plugin DeepSeek Harness qui intègre à DSH l'enquête disque IA en lecture seule de Pare et son nettoyage par quarantaine réversible soumis à approbation.
- [Bridge-DSH](https://github.com/DRAG0NM/Bridge-DSH) — Panneau de contrôle de délégation visuel et pont MCP à certificat TLS épinglé pour DeepSeek Harness (Web et bureau).
- [Matlab-DSH](https://github.com/DRAG0NM/Matlab-DSH) — Exécuter MATLAB / GNU Octave en local depuis DeepSeek Harness, ou piloter une session MATLAB Online déjà connectée.
- [astro-theme-interleaf](https://github.com/DRAG0NM/astro-theme-interleaf) — Thème de blog Astro multilingue pensé pour une lecture calme, une typographie soignée et une esthétique japonaise discrète.
- [Pare](https://github.com/DRAG0NM/Pare) — Enquêteur disque IA autonome pour Windows, en version bureau et CLI, avec des plans de nettoyage révisables et une quarantaine réversible.
- [heartwork](https://github.com/DRAG0NM/heartwork) — Canevas de santé local-first mesuré à votre propre référence, avec un coach IA conditionné par les preuves.
- [SiteMind](https://github.com/DRAG0NM/SiteMind) — Multi-agent cognitif pour les actifs immobiliers qui transforme manuels, procédures, tarifs et bons de travail en décisions traçables.

## Licence

MIT, voir [LICENSE](LICENSE). Les notes sur les tiers sont dans [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Ressources officielles DSH

- [Dépôt DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)
- [Premier guide de plugin](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [Empaqueter et installer un plugin](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
