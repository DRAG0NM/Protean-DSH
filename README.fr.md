<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — la conception de circuits comme données" width="100%">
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

Protean donne à un agent DeepSeek Harness (DSH) un circuit qu'il peut lire, modifier et vérifier. Le schéma est conservé sous la forme d'un simple document JSON — coordonnées entières sur une grille, bibliothèque de symboles, fils, jonctions et étiquettes de nets — et la netlist, la vérification des règles électriques, la nomenclature et le dessin sont tous dérivés de ce document.

Le moteur ne dépend ni du Harness ni d'un éditeur. Le plugin DSH est une porte d'entrée ; un serveur Model Context Protocol est l'autre. Rien ici n'ouvre d'interface graphique : chaque opération est donc testable, comparable par diff et relisible dans une revue de code normale.

## Ce que l'outil fait aujourd'hui

| Domaine | Couvert |
|---|---|
| Schéma | Bibliothèque de symboles, placement, rotation et miroir, câblage orthogonal, jonctions, étiquettes de nets |
| Connectivité | Dérivation de la netlist avec jonctions en T, jonctions, règles de croisement et détection de broches orphelines |
| Vérifications | Broches non connectées, conflits de sortie, étiquettes et noms d'alimentation en conflit, nets à une seule broche et nets flottants, broches hors de la feuille |
| Revue | Condensateurs de découplage, limitation du courant des LED, entrées flottantes, broches d'IC inutilisées, nets sans étiquette, composants sans valeur |
| Mise en page | Placement sur grille sans chevauchements, routage orthogonal évitant les obstacles |
| PCB | Document de carte, d'empreintes, de pastilles, de pistes et de vias ; une bibliothèque de boîtiers (DIP, SOIC, SOT-23, 0603, 0805, TO-92) issue du schéma ; routage tenant compte des nets et vérification des dégagements ; rendu sur deux couches |
| Diff | Compare deux révisions : composants ajoutés, supprimés, déplacés ou dont la valeur a changé, et broches passant d'un net à l'autre |
| Simulation | Évaluation à quatre valeurs : niveaux des nets, sorties de portes, contention, entrées flottantes et oscillation ; échantillonnage cadencé sur N cycles pour produire une forme d'onde |
| Vérification | Un fichier de banc de test : états de stimulus et niveaux de nets attendus, combinatoires ou après N fronts d'horloge, rapportés par cas et par un code de sortie CI |
| Sortie | Nomenclature (BOM) sous forme de tableau ou de CSV, rendu SVG autonome, export JSON canonique |
| Édition | Modifications immuables, annuler/rétablir sur des documents entiers, import et export |

La bibliothèque de boîtiers est un ensemble fixe de boîtiers standard, et non une bibliothèque de fabricant ; un composant à trous traversants est modélisé par des pastilles de couche supérieure, car le document n'a pas encore de table de perçage. Le moteur n'importe pas de bibliothèque de composants depuis un fichier `.LIB` de fabricant et ne pilote pas de suite EDA commerciale. La simulation cadencée est discrète : il n'y a ni délais de propagation ni fenêtres de setup et hold, et un composant sans modèle logique est signalé plutôt que deviné. Ce sont les prochaines étapes, pas des fonctionnalités acquises.

## Installation

Protean n'est pas encore publié sur npm. Installez-le depuis un checkout :

```sh
git clone https://github.com/DRAG0NM/Protean.git
cd Protean
npm ci
npm run build
dsh plugin --profile web add .
```

Redémarrez le profil (`dsh web`, ou l'application Desktop) pour que le Host charge le plugin compilé. Les outils apparaissent sous le nom `protean_*` à la session suivante.

Le paquet déclare `dsh.bundle.patch`, donc `dsh plugin add` le traite comme un bundle. Les paquets Harness qu'il importe sont volontairement déclarés comme peer dependencies (`peerDependencies`) : une seconde copie physique de `@deepseek-ai/dsh-tools` masquerait la copie du Harness en cours d'exécution et couperait le registre d'outils en deux.

## Outils

| Outil | Rôle |
|---|---|
| `protean_library` | Liste les symboles plaçables et leur nombre de broches |
| `protean_new` | Crée un schéma vide dans cette session |
| `protean_status` | Indique ce que contient la feuille et si annuler/rétablir est disponible |
| `protean_add_part` | Place un composant et renvoie sa référence |
| `protean_update_part` | Déplace, fait tourner, miroite ou change la valeur d'un composant placé |
| `protean_delete_part` | Supprime un composant et les fils qui aboutissaient sur ses broches |
| `protean_connect` | Relie deux broches et ajoute des jonctions si nécessaire |
| `protean_wire` | Trace des fils orthogonaux entre deux points |
| `protean_junction` | Ajoute une jonction pour relier des fils qui se croisent ou se superposent |
| `protean_label` | Nomme un net |
| `protean_netlist` | Dérive les nets et liste les broches de chacun |
| `protean_check` | Lance la vérification des règles électriques |
| `protean_simulate` | Évalue le réseau logique et signale le niveau et la contention de chaque net |
| `protean_simulate_clocked` | Fait progresser le circuit au fil des cycles d'horloge et enregistre une forme d'onde |
| `protean_testbench` | Exécute les niveaux de nets attendus sur le schéma et signale la réussite ou l'échec |
| `protean_review` | Revoit la conception comme un ingénieur : découplage, courant des LED, entrées flottantes |
| `protean_digest` | Résume le schéma en JSON exploitable par une machine |
| `protean_autoplace` | Dispose les composants sur une grille sans chevauchement des corps |
| `protean_route` | Route une connexion autour des corps de symboles |
| `protean_bom` | Regroupe les composants en nomenclature, en tableau ou en CSV |
| `protean_render` | Rend la feuille sous la forme d'un document SVG autonome |
| `protean_package_list` | Liste les empreintes de la bibliothèque de boîtiers du PCB |
| `protean_pcb_from_design` | Construit un PCB à partir des nets du schéma, avec la bibliothèque de boîtiers |
| `protean_pcb_status` | Signale la carte construite dans cette session |
| `protean_pcb_route` | Route une connexion pastille à pastille sur la carte, à l'écart des autres nets |
| `protean_pcb_check` | Lance la vérification des règles de conception sur la carte de la session ou sur un document donné |
| `protean_pcb_render` | Rend un document PCB sous forme de document SVG autonome |
| `protean_pcb_export` | Renvoie la carte sous forme de texte JSON canonique |
| `protean_diff` | Compare deux révisions en séparant les changements de document des changements de connectivité |
| `protean_export` | Renvoie toute la conception sous forme de texte JSON canonique |
| `protean_import` | Remplace la conception ouverte par un document exporté |
| `protean_undo`, `protean_redo` | Parcourent l'historique des modifications |

Les conceptions vivent en mémoire, indexées par session. Protean n'écrit pas de fichiers : `protean_export` et `protean_render` renvoient du texte, et l'agent l'enregistre avec son propre outil de système de fichiers. Chaque écriture reste ainsi sous la politique de sandbox du Harness au lieu de passer à côté.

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

Les coordonnées sont des ticks entiers de 0,01 pouce. Les entiers gardent une connectivité exacte : une jonction et l'extrémité d'un fil au même endroit partagent une clé, sans tolérance de virgule flottante à régler. La sérialisation est canonique — composants, fils, jonctions et étiquettes sont triés et normalisés — si bien qu'un même schéma produit toujours les mêmes octets et qu'un diff veut dire quelque chose.

### Vérifier une conception

`examples/nand` et `examples/toggle` sont chacun tout le workflow dans un seul répertoire : un schéma, un banc de test à côté, et une seule commande.

```sh
npm run build
npm run verify:design
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

L'exemple `toggle` fait de même pour un circuit cadencé : ses cas vérifient Q après un, deux et quatre fronts montants, sur un 74HC74 rebouclé sur lui-même.

La même commande renvoie un code non nul lorsque le circuit cesse de correspondre aux attentes, ce qui permet de relire un schéma en CI comme n'importe quel autre artefact.

Le format et les décisions qui le sous-tendent sont décrits dans [docs/design.md](https://github.com/DRAG0NM/Protean/blob/main/docs/design.md).

## Model Context Protocol

Les clients qui parlent MCP peuvent utiliser le même moteur par le biais d'un serveur stdio :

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

Le serveur répond à `initialize`, `tools/list` et `tools/call`, et un processus détient une conception.

## Développement

La chaîne d'outils est testée sous Node 24 ; le `dist` publié est du JavaScript simple et tourne sous Node 22.19 ou plus récent.

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js with rewritten .js imports
npm run typecheck
npm test           # unit tests, run straight from TypeScript
npm run verify     # end-to-end checks against dist, including the MCP channel
npm run check      # all of the above
```

Les tests unitaires importent directement les sources TypeScript : Node retire les types, il n'y a donc aucune étape de build entre une modification et un résultat. Ils tournent avec `--test-isolation=none`, ce qui garde le runner dans un seul processus — c'est nécessaire dans les sandboxes qui refusent de lancer des sous-processus, et c'est plus rapide partout ailleurs.

## Feuille de route

- Bibliothèques de composants : lire un `.LIB` de fabricant dans le modèle de symboles, avec mappage des broches et propriétés.
- Création de PCB : placement interactif des empreintes, vias et routage multicouche par-dessus la vérification des règles actuelle.
- Aide à la mise en page : placement tenant compte de la connectivité, et routage qui évite aussi les autres broches et les fils existants.
- Firmware : un aller-retour avec le compilateur, pour qu'un programme puisse piloter les nets simulés.
- Un pont natif vers la suite Proteus (Labcenter), pour qu'une feuille dessinée ici puisse être ouverte, simulée et fabriquée là-bas.

## Licence

MIT, voir [LICENSE](LICENSE). Les mentions de tiers figurent dans [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Ressources officielles DSH

- [Dépôt DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)
- [Guide du premier plugin](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [Packager et installer un plugin](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)

