<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — le circuit comme donnée" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <b>Français</b> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-0.10.0-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="DeepSeek Harness" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="node" src="https://img.shields.io/badge/node-%E2%89%A522.19-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-3a3a3a?style=flat-square&labelColor=1b1b1b">
</p>

Protean donne à un agent DeepSeek Harness (DSH) un circuit qu'il peut lire, modifier et vérifier. Le schéma est un simple document JSON — coordonnées entières sur une grille, bibliothèque de symboles, fils, jonctions et étiquettes de net — et la netlist, le contrôle des règles électriques, la nomenclature et le dessin en sont tous dérivés.

Le moteur ne dépend ni du Harness ni d'un éditeur. Le plugin DSH en est une porte, un serveur Model Context Protocol l'autre. Rien ici n'ouvre d'interface graphique, donc chaque opération est testable, comparable et relisible dans une revue de code ordinaire.

## Ce que fait Protean aujourd'hui

| Domaine | Couvert |
|---|---|
| Schéma | Bibliothèque de symboles, placement, rotation et miroir, câblage orthogonal, jonctions, étiquettes de net |
| Connectivité | Dérivation de la netlist avec jonctions en T, points de jonction, règles de croisement et détection de broches orphelines |
| Vérifications | Broches non connectées, sorties en conflit, étiquettes et noms d'alimentation conflictuels, nets à une broche ou vides, broches hors de la feuille |
| Revue | Condensateurs de découplage, limitation du courant des LED, entrées flottantes, broches d'IC inutilisées, nets sans nom, composants sans valeur |
| Placement | Disposition sur grille sans chevauchement, routage orthogonal évitant les obstacles, et un appel qui route un lot de connexions |
| PCB | Document carte, empreinte, pastille, piste et via ; bibliothèque d'empreintes (DIP-8/14/16, SOIC-8, SOT-23, 0603, 0805, THT-2, TO-92) avec trous métallisés et leur perçage, déduite du schéma ; chaque pastille et chaque piste peut porter son net ; rendu deux couches |
| Vérifications PCB | Dégagement, courts-circuits, largeur de piste, perçage des vias et des pastilles, cuivre hors carte, extrémités de piste en l'air, plus un contrôle de connectivité géométrique qui liste un fil volant par paire de pastilles non routée |
| Routage PCB | Routage pastille à pastille évitant les obstacles sur une couche choisie ou par vias, et routage par lot de toutes les pastilles d'un net le long d'un arbre couvrant minimal ; déplacement et rotation d'empreinte ; un historique d'annulation distinct de celui du schéma |
| Diff | Comparer deux révisions : composants ajoutés, supprimés, déplacés ou revalorisés, et broches passant d'un net à un autre |
| Simulation | Évaluation à quatre valeurs : niveaux des nets, sorties de portes, conflits, entrées flottantes et oscillation ; échantillonnage horlogé en forme d'onde sur N cycles ; modèles intégrés pour les primitives Proteus et pour `74HC00/02/04/08/32/74/86/138/161/595` |
| Vérification | Un fichier de banc de test : états de stimulus et niveaux attendus, combinatoires ou après N fronts d'horloge, rapportés cas par cas et en code de sortie CI ; six exemples versionnés tournent à chaque vérification |
| Sortie | Nomenclature en tableau ou CSV, rendu SVG autonome, export JSON canonique |
| Échange | Un document EDIF 2.0.0 graphique au dialecte OrCAD 9.2 que Proteus importe par `File > Import ECAD Files`, portant symboles, placement, fils et netlist, plus le script ASCII Data Import qui attache aux composants importés les modèles de simulation fournis par Proteus |
| Édition | Éditions immuables, annulation et rétablissement sur des documents entiers (le schéma et le PCB gardent des historiques indépendants), import et export |

La bibliothèque d'empreintes est un jeu fixe de boîtiers standard, pas une bibliothèque de fabricant. Les boîtiers traversants portent un trou métallisé et un diamètre de perçage explicite : la carte a donc une table de perçages que le contrôle des règles peut faire respecter ; les motifs restent génériques, pas ceux d'un fournisseur. Le moteur n'importe pas de bibliothèque de composants depuis un `.LIB` de fabricant et ne relit pas un projet Proteus. Il écrit un document EDIF que Proteus ouvre — et Proteus compare la netlist du schéma importé à celle du fichier — plus un script ADI qui donne aux composants importés les modèles déjà fournis pour `LOGICSTATE`, `LOGICPROBE` et les portes primitives. Les boîtiers d'IC de fabricant demandent encore un vrai modèle assigné dans Proteus ; le pont ne prétend pas le contraire. La simulation horlogée reste discrète : pas de délais de propagation ni de fenêtres d'établissement et de maintien, un niveau inconnu se propage en `X` au lieu d'être deviné, et une porte inutilisée dans un boîtier multi-portes est signalée non connectée car les règles n'ont pas encore de notion de no-connect. Le côté PCB est un document de travail et un contrôle de règles, pas un dossier de fabrication : pas de sérigraphie, de masque de soudure ni de panélisation. Ce sont les prochaines étapes, pas des promesses.

## Installation

Protean n'est pas encore sur npm. Installez-le depuis un clone :

```sh
git clone https://github.com/DRAG0NM/Protean.git
cd Protean
npm ci
npm run build
dsh plugin --profile web add .
```

Redémarrez le profil (`dsh web`, ou l'application de bureau) pour que le Host charge le plugin compilé. Les outils apparaissent en `protean_*` dans la session suivante.

Le paquet déclare `dsh.bundle.patch`, donc `dsh plugin add` le traite comme un bundle. Les paquets Harness qu'il importe sont volontairement des peerDependencies : une seconde copie physique de `@deepseek-ai/dsh-tools` masquerait celle du Harness en cours et scinderait le registre d'outils.

## Outils

| Outil | Rôle |
|---|---|
| `protean_library` | Lister les symboles plaçables avec leur nombre de broches |
| `protean_package_list` | Lister les empreintes de la bibliothèque PCB avec leur nombre de pastilles |
| `protean_new` | Démarrer un schéma vide dans cette session |
| `protean_status` | Rapporter le contenu de la feuille et la disponibilité de l'annulation |
| `protean_add_part` | Placer un composant et renvoyer son repère |
| `protean_update_part` | Déplacer, tourner, mettre en miroir ou revaloriser un composant placé |
| `protean_delete_part` | Supprimer un composant et les fils qui aboutissaient à ses broches |
| `protean_connect` | Relier deux broches, en ajoutant les jonctions nécessaires |
| `protean_wire` | Tracer des fils orthogonaux entre deux points |
| `protean_junction` | Ajouter une jonction pour réunir des fils qui se croisent ou se superposent |
| `protean_label` | Nommer un net |
| `protean_netlist` | Dériver les nets et lister les broches de chacun |
| `protean_check` | Lancer le contrôle des règles électriques |
| `protean_bom` | Regrouper les composants en nomenclature, en tableau ou en CSV |
| `protean_review` | Relire le design comme un ingénieur : découplage, courant des LED, entrées flottantes |
| `protean_digest` | Résumer le schéma en JSON lisible par machine |
| `protean_simulate` | Évaluer le réseau logique et rapporter le niveau de chaque net et les conflits |
| `protean_simulate_clocked` | Faire avancer le circuit cycle par cycle et enregistrer une forme d'onde |
| `protean_testbench` | Exécuter des niveaux attendus sur le schéma et rapporter succès ou échec |
| `protean_autoplace` | Disposer les composants sur une grille sans chevauchement des corps |
| `protean_route` | Router une connexion en contournant les corps de symbole |
| `protean_route_all` | Router un lot de connexions en un seul appel, en contournant les corps |
| `protean_pcb_check` | Lancer le contrôle des règles sur la carte de la session ou un document donné |
| `protean_pcb_render` | Rendre un document PCB en SVG autonome |
| `protean_pcb_from_design` | Construire un PCB à partir des nets du schéma et de la bibliothèque d'empreintes |
| `protean_pcb_status` | Rapporter la carte, le résumé des règles, les fils volants et l'état d'annulation PCB |
| `protean_pcb_ratsnest` | Lister un fil volant par paire de pastilles non connectée, pour chaque net multi-pastilles |
| `protean_pcb_move_footprint` | Déplacer une empreinte vers une position absolue sur la carte |
| `protean_pcb_rotate_footprint` | Tourner une empreinte de 90, 180 ou 270 degrés autour de son origine |
| `protean_pcb_route` | Router une connexion pastille à pastille, à l'écart des autres nets, éventuellement par vias |
| `protean_pcb_route_all` | Router toutes les pastilles des nets choisis le long d'un arbre couvrant minimal |
| `protean_pcb_undo` | Revenir d'une édition PCB sans toucher à l'historique du schéma |
| `protean_pcb_redo` | Rétablir une édition PCB annulée |
| `protean_pcb_export` | Renvoyer la carte en JSON canonique |
| `protean_diff` | Comparer deux révisions, en séparant changements de document et de connectivité |
| `protean_render` | Rendre la feuille en document SVG autonome |
| `protean_export` | Renvoyer tout le design en JSON canonique |
| `protean_export_edif` | Écrire la feuille en EDIF 2.0.0 graphique compatible OrCAD, importable par Proteus |
| `protean_export_adi` | Écrire le script ASCII Data Import qui attache les modèles de simulation aux composants importés |
| `protean_import` | Remplacer le design ouvert par un document exporté |
| `protean_undo` | Revenir d'une édition du schéma |
| `protean_redo` | Rétablir une édition annulée du schéma |

Quarante-deux outils, tous sur le même moteur. Les designs vivent en mémoire, par session. Protean n'écrit pas de fichiers : `protean_export`, `protean_pcb_export`, `protean_render` et `protean_export_edif` renvoient du texte, et l'agent l'enregistre avec son propre outil de fichiers, si bien que chaque écriture passe par la politique de bac à sable du Harness au lieu de la contourner.

## Le document de design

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

Les coordonnées sont des ticks entiers de 0,01 pouce. L'entier rend la connectivité exacte : une jonction et une extrémité de fil au même endroit partagent une clé, sans tolérance flottante à régler. La sérialisation est canonique — composants, fils, jonctions et étiquettes sont triés et normalisés — donc le même schéma produit toujours les mêmes octets, et un diff veut dire quelque chose.

### Vérifier un design

Les six exemples versionnés contiennent chacun tout le flux de travail dans un répertoire : un schéma, un banc de test à côté, le même schéma exporté pour Proteus avec le script de modèles, et une commande.

| Exemple | Contenu |
|---|---|
| `nand` | Une porte NAND 74HC00 attaquée par deux états logiques ; vérifie la table de vérité |
| `toggle` | Un 74HC74 rebouclé sur lui-même ; vérifie Q après un, deux et quatre fronts montants |
| `majority` | Le classique `Y = AB + AC + BC` en NAND seuls, bâti sur les primitives de simulation Proteus |
| `half-adder` | Un 74HC08 et un 74HC86 ; couvre toute la table de vérité |
| `counter` | Un 74HC74 et un 74HC86 sur une paire d'alimentation commune ; un cas d'alimentation et quatre fronts montants |
| `decoder` | Un 74HC138 ; la table 3 vers 8 et tous les chemins d'inhibition |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` exécute le banc de test de chaque exemple et imprime ses cas ; il sort en code non nul quand le circuit cesse de tenir ses promesses, ce qui permet de relire un schéma en CI comme n'importe quel autre artefact. `npm run verify:edif` vérifie que chaque `design.edf` et `design.adi` versionné correspond toujours octet pour octet à la sortie du moteur et a la forme attendue par Proteus. `npm run verify:pack` demande à `npm pack --dry-run` ce qui serait publié et échoue si un fichier nécessaire au consommateur manque ou si de l'état du dépôt s'est glissé dans le paquet.

Le format et les décisions qui le sous-tendent sont dans [docs/design.md](https://github.com/DRAG0NM/Protean/blob/main/docs/design.md).

## Ouvrir la feuille dans Proteus

Les mêmes données peuvent quitter le moteur sous forme de document EDIF 2.0.0 au dialecte OrCAD Capture 9.2, celui que Labcenter documente pour `File > Import ECAD Files` dans Proteus. Le fichier exporté porte le dessin des symboles, le placement, les fils et la netlist ; Proteus reconstruit le schéma puis compare sa propre netlist à celle du fichier.

| | |
|---|---|
| ![La feuille majority importée dans Proteus](docs/images/proteus-majority.png) | Le design `examples/majority` importé dans Proteus 9 Professional et simulé : trois NAND à deux entrées et un NAND à trois entrées câblés en `Y = AB + AC + BC`, avec trois états logiques et une sonde. |

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# ou, depuis une session d'agent : protean_export_edif et protean_export_adi,
# puis enregistrer le texte renvoyé en design.edf et design.adi
```

L'import n'est que la première moitié. Proteus crée des composants de bibliothèque ordinaires à partir des symboles EDIF — le dessin et la connectivité sont corrects, mais le modèle de simulation intégré ne fait pas partie d'un symbole importé. Le moteur écrit donc aussi un script ASCII Data Import à côté de la feuille (`protean_export_adi`, `design.adi`), qui attache le modèle primitif Proteus correspondant par nom de composant :

1. `File > Import ECAD Files` → choisir `design.edf`, cliquer **Continue**.
2. Fermer l'onglet ECAD Importer pour livrer le projet.
3. `Tools > ASCII Data Import Tool` → choisir `design.adi`.
4. Lancer la simulation (**F12**) ; cliquer un `LOGICSTATE` pour le basculer.

Le script couvre les composants dont Proteus définit lui-même le nom — `LOGICSTATE`, `LOGICPROBE`, `NOT`, `AND_2`, `OR_2`, `NAND_2`, `NOR_2`, `XOR_2`, `AND_3`, `OR_3`, `NAND_3`, `NOR_3` — donc un design bâti sur ces composants simule sans assignation manuelle de modèle. Les boîtiers de fabricant comme `74HC00` sont un autre problème : Proteus n'a pas de primitive pour eux, il faut un vrai modèle, et le pont ne prétend pas encore le contraire.

Deux règles de disposition comptent pour l'import, et les exemples les respectent : une broche porte un seul fil (Proteus supprime une broche sur laquelle aboutissent deux fils à l'import), et les fils ne doivent pas traverser le corps d'un symbole.

Les six exemples livrent chacun un `design.edf` et un `design.adi` à côté du JSON, et `npm run verify:edif` vérifie que les fichiers versionnés correspondent toujours au moteur octet pour octet.

## Model Context Protocol

Les clients qui parlent MCP peuvent utiliser le même moteur via un serveur stdio :

```json
{
  "mcpServers": {
    "protean": {
      "command": "node",
      "args": ["D:\\path\\to\\Protean\\bin\\protean-mcp.js"]
    }
  }
}
```

Le serveur répond à `initialize`, `tools/list` et `tools/call`, et un processus détient un design.

## Développement

La chaîne d'outils est testée sur Node 24 ; le `dist` publié est du JavaScript pur et tourne sur Node 22.19 ou plus récent.

```sh
npm ci
npm run build      # tsc : src/*.ts -> dist/*.js, imports réécrits en .js
npm run typecheck
npm test           # tests unitaires, exécutés directement depuis TypeScript
npm run verify     # vérifications de bout en bout sur dist, canal MCP inclus
npm run verify:design  # le banc de test de chaque exemple
npm run verify:edif    # les EDIF et ADI de chaque exemple face au moteur
npm run verify:pack    # les fichiers que npm publierait
npm run examples   # régénérer les JSON, SVG, EDF et ADI des exemples
npm run check      # typecheck, tests, build, smoke et les six exemples
```

Les tests unitaires importent directement les sources TypeScript : Node retire les types, donc il n'y a pas d'étape de build entre une modification et un résultat. Ils tournent avec `--test-isolation=none`, qui garde le lanceur dans un seul processus — indispensable dans les bacs à sable qui refusent de lancer des sous-processus, et plus rapide partout ailleurs.

## Feuille de route

- Bibliothèques de composants : lire un `.LIB` de fabricant dans le modèle de symboles, avec correspondance des broches et propriétés.
- Sémantique no-connect : marquer une broche de porte inutilisée comme volontairement non connectée pour que le contrôle des règles reste silencieux.
- Édition PCB : le placement d'empreintes est scriptable (déplacer, tourner, router par lot), mais il n'y a que deux couches de cuivre ; sérigraphie, masque de soudure, couches supplémentaires et dossier de fabrication ne sont pas encore construits.
- Aide au placement : un placement qui raisonne sur le coût de routage, et un routage qui évite aussi les fils existants, les corps de symboles et les broches.
- Micrologiciel : un aller-retour de compilation, pour qu'un programme puisse piloter les nets simulés.
- Modèles Proteus pour les IC de fabricant : les portes primitives et les stimuli interactifs emportent déjà leurs modèles, mais un `74HC00` ou un `74HC74` demande encore un vrai modèle assigné dans Proteus.
- Échange inverse : relire un EDIF OrCAD ou un projet/netlist Proteus dans le document de design.

## Licence

MIT, voir [LICENSE](LICENSE). Les notes sur les tiers sont dans [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Ressources officielles DSH

- [Dépôt DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)
- [Premier guide de plugin](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [Empaqueter et installer un plugin](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
