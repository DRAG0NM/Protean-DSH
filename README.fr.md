<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — le circuit comme donnée" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <b>Français</b> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="version 0.10.0" src="https://img.shields.io/badge/version-0.10.0-3f8f63?style=flat-square&labelColor=09130f">
  <img alt="DeepSeek Harness 0.2.2-rc.5" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-173127?style=flat-square&labelColor=09130f">
  <img alt="node 22.19 ou plus récent" src="https://img.shields.io/badge/node-%E2%89%A522.19-173127?style=flat-square&labelColor=09130f">
  <img alt="42 outils" src="https://img.shields.io/badge/42-tools-a2843f?style=flat-square&labelColor=09130f">
  <img alt="licence MIT" src="https://img.shields.io/badge/license-MIT-173127?style=flat-square&labelColor=09130f">
</p>

Un agent sait lire une fiche technique, mais il ne peut pas ouvrir un éditeur de schématique. L'EDA reste une interface graphique enveloppant un fichier de projet binaire : le circuit n'existe qu'en pixels et dans une base propriétaire, si bien qu'un agent ne peut ni l'inspecter, ni comparer une modification, ni prouver que la netlist correspond toujours au dessin. Faire une capture d'écran de la feuille et demander à un modèle de la décrire jette la seule chose qui compte — la connectivité exacte.

Protean conserve le circuit sous forme de document JSON canonique — ticks entiers, bibliothèque de symboles, fils, jonctions et étiquettes — et en dérive toutes les autres vues : netlist, contrôle des règles électriques, revue d'ingénierie, nomenclature, simulation à quatre valeurs, bancs de test, PCB deux couches, et EDIF 2.0.0 plus le script de modèles ADI que Proteus importe. Le moteur n'effectue aucune écriture de fichier implicite, chaque outil renvoie du texte, et le schéma et le PCB sont des documents distincts dotés d'historiques indépendants et réversibles.

## Points forts

- **Un seul document, toutes les vues.** Netlist, ERC, nomenclature, SVG et diff sont des fonctions du même document JSON ; aucune n'est une seconde source de vérité.
- **La connectivité est exacte.** Des ticks entiers de 0,01 pouce font du « même point » une clé de chaîne, et la sérialisation canonique fait que la même conception produit toujours les mêmes octets.
- **Contrôlé comme le ferait un ingénieur.** L'ERC couvre les broches non connectées, les conflits de sortie, les collisions d'étiquettes et de noms d'alimentation, les nets à une seule broche et les nets flottants ; la revue y ajoute le découplage, le courant des LED, les entrées flottantes et les broches d'IC inutilisées.
- **Simulé avant d'être fabriqué.** Évaluation combinatoire à quatre valeurs, formes d'onde horlogées et bancs de test qui rapportent chaque cas et font échouer la CI quand un circuit cesse de correspondre.
- **Atteint Proteus sans capture d'écran.** Un document EDIF 2.0.0 au dialecte OrCAD 9.2 transporte les symboles, le placement, les fils et la netlist ; un script ADI attache aux composants importés les modèles primitifs propres à Proteus.
- **Un document PCB, pas une image.** Deux couches de cuivre, pastilles traversantes avec perçages, contrôles de dégagement et de connectivité, analyse des liaisons non routées et routage par arbre couvrant minimal — avec un historique PCB distinct de celui du schéma.

## De plus près

<table width="100%">
  <tr>
    <td width="50%"><img src="docs/images/showcase/counter-schematic.svg" alt="Schéma du compteur rendu par renderSvg depuis examples/counter"><br><sub><b>Compteur — schéma.</b> Rendu moteur par <code>renderSvg</code> depuis <code>examples/counter</code> : un 74HC74 et un 74HC86 sur une paire d'alimentation commune.</sub></td>
    <td width="50%"><img src="docs/images/showcase/counter-pcb.svg" alt="PCB du compteur importé avec pcbFromDesign et routé avec routeAllPcb"><br><sub><b>Compteur — PCB.</b> Importé avec <code>pcbFromDesign</code>, routé avec <code>routeAllPcb</code>, contrôlé avec <code>checkPcb</code> : 26 pistes, 0 erreur DRC, 0 connexion non routée.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/showcase/decoder-schematic.svg" alt="Schéma du décodeur 74HC138 rendu par renderSvg depuis examples/decoder"><br><sub><b>Décodeur — schéma.</b> Rendu moteur par <code>renderSvg</code> depuis <code>examples/decoder</code> : un décodeur 3 vers 8 74HC138, chemins d'activation compris.</sub></td>
    <td width="50%"><img src="docs/images/proteus-majority.png" alt="La conception majority importée dans Proteus 9 Professional et simulée"><br><sub><b>Majority — import réel.</b> <code>examples/majority</code> ouvert dans Proteus 9 Professional avec le script ADI appliqué : trois NAND à deux entrées et un NAND à trois entrées, <code>Y = AB + AC + BC</code>.</sub></td>
  </tr>
</table>

Chaque image de vitrine est une sortie du moteur, régénérée par `npm run showcase` ; le panneau Proteus est une capture d'écran d'un import réel, pas une maquette. Les règles visuelles qui sous-tendent la bannière et les rendus sont dans [docs/design-language.md](docs/design-language.md).

## Installation

Protean n'est pas encore sur npm. Compilez-le depuis un clone, puis ajoutez le dossier comme plugin :

```sh
git clone https://github.com/DRAG0NM/Protean-DSH.git
cd Protean-DSH
npm ci
npm run build
dsh plugin add .
```

Le dépôt GitHub s'appelle `Protean-DSH` ; le paquet npm s'appelle `@drag0nm/protean`.

Redémarrez le profil (`dsh web`, ou l'application de bureau) pour que le Host charge le plugin compilé. Les outils apparaissent en `protean_*` dans la session suivante.

Le paquet déclare `dsh.bundle.patch`, donc `dsh plugin add` le traite comme un bundle. Les paquets Harness qu'il importe sont **volontairement des peer dependencies** : une seconde copie physique de `@deepseek-ai/dsh-tools` masquerait la copie du Harness en cours d'exécution et scinderait le registre d'outils en deux. Installez ce paquet à côté du Harness ; n'ajoutez pas une seconde copie de ces paquets Harness dans le même espace de travail.

## Outils

Les outils suivent le flux de travail plutôt que l'arborescence des sources. Six étapes couvrent l'édition, l'analyse, la simulation, le placement, le PCB et l'échange ; la référence complète se trouve dans le bloc repliable juste en dessous.

| Étape | Question à laquelle elle répond | Périmètre |
|---|---|---|
| **Éditer** | Qu'y a-t-il sur la feuille, et comment est-ce connecté ? | 13 outils — symboles, composants, fils, jonctions, étiquettes, annulation et rétablissement |
| **Analyser** | Le dessin signifie-t-il ce qu'il en a l'air ? | 6 outils — netlist, ERC, nomenclature, revue d'ingénierie, résumé, diff de révisions |
| **Simuler** | Que fait-il, à l'instant et dans le temps ? | 3 outils — évaluation combinatoire, forme d'onde horlogée, banc de test |
| **Placer** | Où vont les composants, et comment les fils les atteignent-ils ? | 3 outils — placement sur grille, un routage, un lot de routages |
| **PCB** | La carte peut-elle être vérifiée, modifiée et exportée ? | 12 outils — import, état, DRC, liaisons non routées, déplacement, rotation, routage, rendu, export, annulation et rétablissement |
| **Transmettre** | Comment la conception sort-elle du moteur ? | 5 outils — SVG, JSON canonique, EDIF, ADI, import |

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

Les conceptions vivent en mémoire, indexées par session. Protean n'écrit pas de fichiers : `protean_export`, `protean_pcb_export`, `protean_render` et `protean_export_edif` renvoient du texte, et l'agent l'enregistre avec son propre outil de système de fichiers, si bien que chaque écriture reste sous la politique de bac à sable du Harness au lieu de la contourner.

## Invariants de conception et frontières de confiance

- **Aucune E/S de fichier implicite.** Les fonctions du moteur et des outils renvoient des données ; aucun chemin n'est ouvert, écrit ni supprimé. Le seul moyen pour un document d'atteindre le disque est que l'appelant enregistre le texte renvoyé.
- **Une seule copie du Harness, par contrat.** Les peer dependencies tiennent une seconde copie de `@deepseek-ai/dsh-tools` hors de l'arbre ; scinder le registre d'outils est la défaillance que cette conception refuse de livrer.
- **Aucune exemption pour les nets inconnus.** Une pastille ou une piste sans net connu est traitée comme du cuivre bloquant par le DRC et le routage, jamais comme « probablement le même net ».
- **Un net absent fait échouer un banc de test.** Si la conception n'a pas ce net, le cas rapporte `(missing)` et échoue ; il n'est pas lu silencieusement comme `Z`.
- **Les composants non pris en charge sont nommés, pas devinés.** Un composant pour lequel le simulateur n'a pas de modèle — `NE555` est le cas versionné — rapporte `unsupported-part` au lieu de flotter silencieusement.
- **La recherche est bornée.** Le routage reste dans le cadre de la carte, et le routeur s'arrête à la limite de son treillis de recherche, `maxNodes` (250 000 par défaut) plutôt que de renvoyer un chemin qui traverse du cuivre.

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

Les coordonnées sont des ticks entiers de 0,01 pouce. Les entiers gardent la connectivité exacte : une jonction et une extrémité de fil au même endroit partagent une clé, sans tolérance à virgule flottante à régler. La sérialisation est canonique — composants, fils, jonctions et étiquettes sont triés et normalisés — donc le même schéma produit toujours les mêmes octets et un diff veut dire quelque chose.

Le format et les décisions qui le sous-tendent sont dans [docs/design.md](docs/design.md).

### Vérifier une conception

Les six exemples versionnés contiennent chacun tout le flux de travail dans un répertoire : un schéma, un banc de test à côté, le même schéma exporté pour Proteus avec le script de modèles, et une commande.

| Exemple | Ce que c'est |
|---|---|
| `nand` | Une porte NAND 74HC00 attaquée par deux états logiques ; vérifie la table de vérité |
| `toggle` | Un 74HC74 rebouclé sur lui-même ; vérifie Q après un, deux et quatre fronts montants |
| `majority` | Le classique `Y = AB + AC + BC` en NAND seuls, bâti sur les primitives du simulateur Proteus |
| `half-adder` | Un 74HC08 et un 74HC86 ; couvre toute la table de vérité |
| `counter` | Un 74HC74 et un 74HC86 sur une paire d'alimentation commune ; un cas d'alimentation et quatre fronts montants |
| `decoder` | Un 74HC138 ; la table 3 vers 8 et tous les chemins de désactivation |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
npm run showcase       # régénérer docs/images/showcase/*.svg depuis le compteur et le décodeur
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` exécute le banc de test de chaque exemple et imprime ses cas ; il sort avec un code non nul quand un circuit cesse de correspondre à ses attentes, ce qui permet de relire un schéma en CI comme n'importe quel autre artefact. `npm run verify:edif` vérifie que chaque `design.edf` et `design.adi` versionné correspond toujours octet pour octet à la sortie du moteur et a la forme que Proteus attend. `npm run verify:pack` demande à `npm pack --dry-run` ce qui serait publié et échoue quand un fichier nécessaire au consommateur manque ou que de l'état du dépôt s'est glissé dans le paquet. `npm run showcase` produit le rendu du schéma du compteur, du PCB du compteur routé et du schéma du décodeur ; il s'interrompt à la moindre erreur DRC ou connexion non routée, et l'exécuter deux fois doit laisser l'arbre inchangé.

## Ouvrir la feuille dans Proteus

Les mêmes données de conception peuvent quitter le moteur sous forme de document EDIF 2.0.0 au dialecte OrCAD Capture 9.2, celui que Labcenter documente pour `File > Import ECAD Files` dans Proteus. Le fichier exporté porte le dessin des symboles, le placement, les fils et la netlist ; Proteus reconstruit le schéma puis compare sa propre netlist à celle du fichier.

L'import n'est que la première moitié. Proteus crée des composants de bibliothèque ordinaires à partir des symboles EDIF — le dessin et la connectivité sont corrects, mais le modèle de simulation intégré ne fait pas partie d'un symbole importé. Le moteur écrit donc aussi un script ASCII Data Import à côté de la feuille (`protean_export_adi`, `design.adi`), qui attache le modèle primitif Proteus correspondant par nom de composant :

1. `File > Import ECAD Files` → choisir `design.edf`, cliquer sur **Continue**.
2. Fermer l'onglet ECAD Importer pour que le projet soit transmis.
3. `Tools > ASCII Data Import Tool` → choisir `design.adi`.
4. Lancer la simulation (**F12**) ; cliquer sur un `LOGICSTATE` pour le basculer.

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# ou, depuis une session d'agent : protean_export_edif et protean_export_adi,
# puis enregistrer le texte renvoyé en design.edf et design.adi
```

Le script couvre les composants dont Proteus définit lui-même les noms — `LOGICSTATE`, `LOGICPROBE`, `NOT`, `AND_2`, `OR_2`, `NAND_2`, `NOR_2`, `XOR_2`, `AND_3`, `OR_3`, `NAND_3`, `NOR_3` — donc une conception bâtie sur ces composants simule sans aucune assignation manuelle de modèle. Les circuits intégrés de fabricant comme `74HC00` sont un autre problème : Proteus n'a pas de primitive pour eux, il leur faut un vrai modèle de composant, et le pont ne prétend pas le contraire pour l'instant.

Deux règles de disposition comptent pour l'import, et les exemples les respectent : une broche ne porte qu'un seul fil (Proteus supprime une broche sur laquelle aboutissent deux fils lors de l'import du document), et les fils ne doivent pas être tracés à travers le corps d'un symbole.

Les six exemples livrent chacun un `design.edf` et un `design.adi` à côté du JSON, et `npm run verify:edif` vérifie que les fichiers versionnés correspondent toujours au moteur octet pour octet.

## Model Context Protocol

Les clients qui parlent MCP peuvent utiliser le même moteur via un serveur stdio :

```json
{
  "mcpServers": {
    "protean": {
      "command": "node",
      "args": ["D:\\path\\to\\Protean-DSH\\bin\\protean-mcp.js"]
    }
  }
}
```

Le serveur répond à `initialize`, `tools/list` et `tools/call`, et un processus détient une seule conception.

## Développement

La chaîne d'outils est testée sur Node 24 ; le `dist` publié est du JavaScript pur et tourne sur Node 22.19 ou plus récent.

```sh
npm ci
npm run build      # tsc : src/*.ts -> dist/*.js avec imports .js réécrits
npm run typecheck
npm test           # tests unitaires, exécutés directement depuis TypeScript
npm run verify     # vérifications de bout en bout sur dist, canal MCP inclus
npm run verify:design  # le banc de test de chaque exemple
npm run verify:edif    # les EDIF et ADI de chaque exemple face au moteur
npm run verify:pack    # les fichiers que npm publierait
npm run examples   # régénérer les fichiers JSON, SVG, EDF et ADI des exemples
npm run showcase   # régénérer les SVG de vitrine rendus par le moteur pour le README
npm run check      # typecheck, tests, build, smoke et les six exemples
```

Les tests unitaires importent directement les sources TypeScript : Node retire les types, donc il n'y a pas d'étape de build entre une modification et un résultat. Ils tournent avec `--test-isolation=none`, ce qui garde le lanceur dans un seul processus — c'est indispensable dans les bacs à sable qui refusent de lancer des sous-processus, et c'est plus rapide partout.

Le packaging, l'entrée d'index du plugin et la liste de contrôle de publication sont dans [docs/publishing.md](docs/publishing.md).

## Feuille de route

- Bibliothèques de composants : lire un `.LIB` de fabricant dans le modèle de symboles, avec correspondance des broches et propriétés.
- Sémantique no-connect : marquer une broche de porte inutilisée comme volontairement non connectée pour que le contrôle des règles reste silencieux à son sujet.
- Édition de PCB : le placement d'empreintes est scriptable (déplacer, tourner, routage par lot), mais il n'y a que deux couches de cuivre ; sérigraphie, masque de soudure, couches supplémentaires et passation en fabrication ne sont pas encore construits.
- Assistance au placement : un placement qui raisonne sur le coût de routage, et un routage qui évite les fils existants ainsi que les corps de symboles et les broches.
- Micrologiciel : un aller-retour de compilation, pour qu'un programme puisse piloter les nets simulés.
- Modèles Proteus pour les IC de fabricant : les portes primitives et les stimuli interactifs emportent déjà leurs modèles de simulateur, mais un `74HC00` ou un `74HC74` demande encore un vrai modèle de composant assigné dans Proteus.
- Échange inverse : relire un EDIF OrCAD ou un projet/netlist Proteus dans le document de conception.

## Licence

MIT, voir [LICENSE](LICENSE). Les notes sur les tiers sont dans [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Ressources officielles DSH

- [Dépôt DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)
- [Premier guide de plugin](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [Empaqueter et installer un plugin](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
