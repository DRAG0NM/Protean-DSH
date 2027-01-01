<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — Schaltungsentwurf als Daten" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.fr.md">Français</a> · <b>Deutsch</b>
</p>

<p align="center">
  <img alt="Version 0.12.0" src="https://img.shields.io/badge/version-0.12.0-3f8f63?style=flat-square&labelColor=09130f">
  <img alt="DeepSeek Harness 0.2.2-rc.5 | 0.3.0-rc.4 | 0.4.0-rc.2" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5%20%7C%200.3.0--rc.4%20%7C%200.4.0--rc.2-173127?style=flat-square&labelColor=09130f">
  <img alt="node 22.19 oder neuer" src="https://img.shields.io/badge/node-%E2%89%A522.19-173127?style=flat-square&labelColor=09130f">
  <img alt="42 Werkzeuge" src="https://img.shields.io/badge/42-tools-a2843f?style=flat-square&labelColor=09130f">
  <img alt="Lizenz MIT" src="https://img.shields.io/badge/license-MIT-173127?style=flat-square&labelColor=09130f">
</p>

# Protean

Ein Agent kann ein Datenblatt lesen, aber keinen GUI-Schaltplaneditor bedienen. Herkömmliche EDA-Werkzeuge sperren Schaltungen hinter Pixeln und binären Projektdateien; ein Agent kann weder die Konnektivität prüfen, eine Revision diffen noch beweisen, dass eine Netzliste zur Zeichnung passt.

**Protean verwandelt die gesamte Schaltung in kanonisches, diffbares JSON** — ganzzahlige Ticks, eine Symbolbibliothek, Leitungen, Verbindungspunkte und Etiketten. Aus dieser einen Quelle der Wahrheit leiten **42 deterministische Werkzeuge** die Netzliste, ERC, technische Prüfung, Stückliste, vierwertige und getaktete Simulation, eine zweilagige Platine mit Durchkontaktierungs-Routing sowie OrCAD EDIF 2.0.0 und ADI-Skripte ab, die in Proteus 9 verifiziert wurden — gestützt auf **448 Unit-Tests**, **52 End-to-End-Smoke-Prüfungen** und **6 ausführbare Schaltungsbeispiele**.

## Funktionen

- **Eine Quelle der Wahrheit.** Netzliste, ERC, Stückliste, SVG, Revisionsdiff und EDIF-Export sind reine Funktionen desselben kanonischen JSON-Dokuments.
- **Exakte ganzzahlige Geometrie.** Koordinaten liegen auf einem ganzzahligen 0,01-Zoll-Tickraster, sodass Punktidentität ein deterministischer String-Schlüssel ist und identische Entwürfe byteweise identisch serialisiert werden.
- **Ingenieurmäßige Prüfungen vor der Fertigung.** Ein strenger ERC fängt unverbundene Pins, Treiberkonflikte und Etiketten- sowie Versorgungskollisionen; die Entwurfsprüfung kontrolliert Abblockkondensatoren, LED-Strombegrenzung, schwebende Eingänge und ungenutzte Pins.
- **Vierwertige und getaktete Verifikation.** Wertet `0/1/X/Z`-Logik aus, tastet diskrete Taktflanken über `74HC74/161/595` ab und sichert die CI über 6 eingecheckte Testbench-Beispiele ab.
- **Zweilagige Platine mit vollständigem Abschluss.** Durchsteckpads mit durchkontaktierten Bohrungen, exakte geometrische DRC, via-fähiges A*- und MST-Routing sowie `ratsnest`-Vollständigkeitsprüfungen (`counter` in 26 Leiterbahnen geroutet, 0 DRC-Fehler, 0 ungeroutete Luftlinien) — auf einem vom Schaltplan getrennten Undo-Stapel.
- **Echter Proteus-9-Austausch.** Exportiert grafisches OrCAD-9.2-EDIF 2.0.0 plus ADI-Modellzuweisungsskripte, die direkt in Proteus 9 Professional verifiziert wurden.

## Ein genauerer Blick

<table width="100%">
  <tr>
    <td width="50%"><img src="docs/images/showcase/counter-schematic.svg" alt="Von renderSvg aus examples/counter gerenderter Zähler-Schaltplan"><br><sub><b>Zähler — Schaltplan.</b> Engine-Rendering von <code>renderSvg</code> aus <code>examples/counter</code>: ein 74HC74 und ein 74HC86 an einem gemeinsamen Versorgungspaar.</sub></td>
    <td width="50%"><img src="docs/images/showcase/counter-pcb.svg" alt="Mit pcbFromDesign importierte und mit routeAllPcb geroutete Zählerplatine"><br><sub><b>Zähler — Platine.</b> Mit <code>pcbFromDesign</code> importiert, mit <code>routeAllPcb</code> geroutet, mit <code>checkPcb</code> geprüft: 26 Leiterbahnen, 0 DRC-Fehler, 0 ungeroutete Verbindungen.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/showcase/decoder-schematic.svg" alt="Von renderSvg aus examples/decoder gerenderter 74HC138-Decoder-Schaltplan"><br><sub><b>Decoder — Schaltplan.</b> Engine-Rendering von <code>renderSvg</code> aus <code>examples/decoder</code>: ein 74HC138-3-zu-8-Decoder einschließlich aller Freigabepfade.</sub></td>
    <td width="50%"><img src="docs/images/proteus-majority.png" alt="Das majority-Design, in Proteus 9 Professional importiert und simuliert"><br><sub><b>Majority — echter Import in Proteus 9.</b> <code>examples/majority</code> mit angewendetem ADI-Skript in Proteus 9 Professional importiert: <code>Y = AB + AC + BC</code>.</sub></td>
  </tr>
</table>

Jedes Showcase-SVG ist echte Engine-Ausgabe, neu erzeugt durch `npm run showcase`; das Proteus-Panel ist ein Mitschnitt eines echten Laufs in Proteus 9 Professional. Die visuellen Konventionen stehen in [docs/design-language.md](docs/design-language.md).

## Schnellstart

Das Repository klonen, das Bundle bauen und bei DeepSeek Harness registrieren:

```sh
git clone https://github.com/DRAG0NM/Protean-DSH.git
cd Protean-DSH
npm ci
npm run build
dsh plugin add .
```

Das GitHub-Repository heißt `Protean-DSH`; das npm-Paket heißt `@drag0nm/protean`.

Das Profil neu starten (`dsh web` oder die Desktop-App), damit der Host das gebaute Plugin lädt. In der nächsten Sitzung erscheinen alle `protean_*`-Werkzeuge.

Da das Paket `dsh.bundle.patch` deklariert, behandelt `dsh plugin add` es als Bundle. Es unterstützt DeepSeek Harness `0.2.2-rc.5`, `0.3.0-rc.4` und `0.4.0-rc.2` (die Werkzeuge deklarieren `host: 'independent'` für Multi-Host-Sitzungen); DSH `0.3.0-rc.4` und `0.4.0-rc.2` erfordern Node `^24.22.3 || >=26.13.1`. `@deepseek-ai/cordis` und `@deepseek-ai/dsh-tools` bleiben bewusst in `peerDependencies`, damit eine zweite physische Kopie nie die laufende Harness-Registrierung überdeckt.

## Werkzeuge

Die 42 Werkzeuge folgen einem vollständigen Hardware-Arbeitsablauf über sechs Stufen; die Referenz unten lässt sich für jeden Befehl aufklappen.

| Stufe | Zentrales Ergebnis | Umfang |
|---|---|---|
| **Erstellen** | Kanonischer Schaltplan und umkehrbare Bearbeitungen | 13 Werkzeuge — Symbole, Bauteile, Leitungen, Verbindungspunkte, Etiketten, Undo und Redo |
| **Analysieren** | Geprüfte Netzliste, Regeln, Stückliste und Diff | 6 Werkzeuge — Netzliste, ERC, Stückliste, technische Prüfung, Digest, Revisionsdiff |
| **Simulieren** | Logik-Wahrheitstabellen und getaktete Wellenformen | 3 Werkzeuge — kombinatorische Auswertung, getaktete Abtastung, Testbench |
| **Layout** | Überlappungsfreie Platzierung und orthogonales Routing | 3 Werkzeuge — Rasterplatzierung, eine Route, Hindernis-Routing im Satz |
| **PCB** | Zweilagiges Board-Routing, DRC und Luftlinien | 12 Werkzeuge — Import, Status, DRC, Luftlinien, Verschieben, Drehen, Routen, Rendern, Export, Undo/Redo |
| **Übergabe** | Eigenständiges SVG, JSON, EDIF und ADI-Text | 5 Werkzeuge — SVG, kanonisches JSON, EDIF 2.0.0, ADI-Skript, Import |

<details>
<summary>Vollständige Werkzeugreferenz (42 Werkzeuge)</summary>

### Schaltplanerstellung und Historie

| Werkzeug | Aufgabe |
|---|---|
| `protean_library` | Die platzierbaren Schaltplansymbole mit ihren Pinzahlen auflisten |
| `protean_package_list` | Die Footprints der PCB-Gehäusebibliothek mit ihren Padzahlen auflisten |
| `protean_new` | In dieser Sitzung einen leeren Schaltplan beginnen |
| `protean_status` | Melden, was auf dem Blatt steht, und ob Undo oder Redo verfügbar ist |
| `protean_add_part` | Ein Bauteil platzieren und sein Referenzkennzeichen zurückgeben |
| `protean_update_part` | Ein platziertes Bauteil verschieben, drehen, spiegeln oder neu bewerten |
| `protean_delete_part` | Ein Bauteil und die an seinen Pins endenden Leitungen entfernen |
| `protean_connect` | Zwei Pins verbinden und nötige Verbindungspunkte ergänzen |
| `protean_wire` | Orthogonale Leitungen zwischen zwei Punkten zeichnen |
| `protean_junction` | Einen Verbindungspunkt setzen, damit sich kreuzende oder überlappende Leitungen verbinden |
| `protean_label` | Ein Netz benennen |
| `protean_undo` | Den Schaltplan um einen Bearbeitungsschritt zurücksetzen |
| `protean_redo` | Den Schaltplan um einen rückgängig gemachten Bearbeitungsschritt vorwärts setzen |

### Analyse und Prüfung

| Werkzeug | Aufgabe |
|---|---|
| `protean_netlist` | Die Netze ableiten und die Pins je Netz auflisten |
| `protean_check` | Den Electrical Rules Check (ERC) ausführen |
| `protean_bom` | Die Bauteile zu einer Stückliste zusammenfassen, als Tabelle oder CSV |
| `protean_review` | Den Entwurf wie ein Ingenieur prüfen: Abblockkondensatoren, LED-Strom, schwebende Eingänge, ungenutzte IC-Pins, unbeschriftete Netze, Bauteile ohne Wert |
| `protean_digest` | Den Schaltplan als maschinenlesbares JSON zusammenfassen |
| `protean_diff` | Zwei Revisionen vergleichen und Dokumentänderungen von Konnektivitätsänderungen trennen |

### Simulation und Verifikation

| Werkzeug | Aufgabe |
|---|---|
| `protean_simulate` | Das Logiknetz auswerten und Pegel und Konflikt jedes Netzes melden |
| `protean_simulate_clocked` | Die Schaltung Takt für Takt durchlaufen und eine Wellenform aufzeichnen |
| `protean_testbench` | Erwartete Netzpegel gegen den Schaltplan laufen lassen und Erfolg oder Fehler melden |

### Layout und Routing

| Werkzeug | Aufgabe |
|---|---|
| `protean_autoplace` | Die Bauteile überlappungsfrei auf einem Raster anordnen |
| `protean_route` | Eine Verbindung um Symbolkörper herum routen |
| `protean_route_all` | Einen Satz Verbindungen in einem Aufruf um Symbolkörper herum routen |

### PCB

| Werkzeug | Aufgabe |
|---|---|
| `protean_pcb_from_design` | Aus den Netzen des Schaltplans und der Gehäusebibliothek eine Platine bauen |
| `protean_pcb_status` | Die Platine, ihre Regelübersicht, ihre Luftlinien und den PCB-Undo-Status melden |
| `protean_pcb_check` | Die Designregelprüfung (DRC) für die Sitzungsplatine oder ein gegebenes Dokument ausführen |
| `protean_pcb_ratsnest` | Für jedes unverbundene Pad-Paar eines Mehr-Pad-Netzes eine Luftlinie auflisten |
| `protean_pcb_move_footprint` | Einen Footprint an eine absolute Position auf der Platine verschieben |
| `protean_pcb_rotate_footprint` | Einen Footprint um 90, 180 oder 270 Grad um seinen Ursprung drehen |
| `protean_pcb_route` | Eine Pad-zu-Pad-Verbindung routen, abseits anderer Netze, optional über Vias |
| `protean_pcb_route_all` | Alle Pads der gewählten Netze entlang eines minimalen Spannbaums routen |
| `protean_pcb_render` | Ein PCB-Dokument als eigenständiges SVG-Dokument rendern |
| `protean_pcb_export` | Die Platine als kanonischen JSON-Text zurückgeben |
| `protean_pcb_undo` | Die Platine um einen Bearbeitungsschritt zurücksetzen, ohne die Schaltplanhistorie zu berühren |
| `protean_pcb_redo` | Die Platine um einen rückgängig gemachten Bearbeitungsschritt vorwärts setzen |

### Dokumente und Austausch

| Werkzeug | Aufgabe |
|---|---|
| `protean_render` | Das Blatt als eigenständiges SVG-Dokument rendern |
| `protean_export` | Das gesamte Design als kanonischen JSON-Text zurückgeben |
| `protean_export_edif` | Das Blatt als OrCAD-kompatibles grafisches EDIF 2.0.0 für den Import in Proteus schreiben |
| `protean_export_adi` | Das Proteus-ASCII-Data-Import-Skript schreiben, das den importierten Bauteilen Simulator-Modelle zuweist |
| `protean_import` | Das geöffnete Design durch ein exportiertes Dokument ersetzen |

</details>

Designs liegen im Speicher, je Sitzung. Protean schreibt nichts auf die Festplatte: `protean_export`, `protean_pcb_export`, `protean_render`, `protean_pcb_render`, `protean_export_edif` und `protean_export_adi` geben Text zurück, und der Agent schreibt Dateien mit seinem eigenen Dateisystemwerkzeug unter der Sandbox-Richtlinie des Harness.

## Designinvarianten und Vertrauensgrenzen

- **Keine impliziten Datei-E/A.** Engine- und Werkzeugfunktionen geben Daten zurück; nichts öffnet, schreibt oder löscht einen Pfad. Auf die Festplatte geschrieben wird nur, wenn der Aufrufer den zurückgegebenen Text ausdrücklich speichert.
- **Eine Kopie des Harness, per Vertrag.** Peer-Abhängigkeiten halten eine zweite Kopie von `@deepseek-ai/dsh-tools` aus dem Baum, damit die Werkzeugregistrierung des Harness einheitlich bleibt.
- **Konservative Regeln für unbekannte Netze.** Ein Pad oder eine Leiterbahn ohne deklariertes Netz wirkt bei DRC und Routing als blockierendes Kupfer und wird nie als gleich mit benachbartem Kupfer angenommen.
- **Strikte Testbench-Abdeckung.** Fehlt ein Zielnetz, meldet der Fall `(missing)` und schlägt fehl, statt stillschweigend als `Z` aufgelöst zu werden.
- **Deterministischer digitaler Bereich.** Modellierte digitale Bauteile liefern deterministische vierwertige Pegel; nicht modellierte analoge oder Mixed-Signal-Bauteile werden ausdrücklich als `unsupported-part` gekennzeichnet statt geraten.
- **Begrenzte Suche.** Das Routing bleibt innerhalb des Boardumrisses und stoppt sauber am `maxNodes`-Gitterbudget (standardmäßig 250.000), statt kupferverletzende Pfade zurückzugeben.

## Das Design-Dokument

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

Koordinaten sind ganzzahlige Ticks von 0,01 Zoll, daher ist die Konnektivität exakt, und die kanonische Serialisierung liefert für identische Entwürfe identische Bytes. Die Architekturentscheidungen sind in [docs/design.md](docs/design.md) dokumentiert.

### Ein Design verifizieren

Jedes der sechs eingecheckten Beispiele bündelt einen vollständigen Arbeitsablauf — Schaltplan-JSON, Testbench-Erwartungen und byteweise identische Proteus-EDIF- und ADI-Exporte:

| Beispiel | Inhalt |
|---|---|
| `nand` | Ein 74HC00-NAND-Gatter mit zwei Logikzuständen; prüft die Wahrheitstabelle |
| `toggle` | Ein 74HC74 auf sich selbst zurückgekoppelt; prüft Q nach einer, zwei und vier steigenden Flanken |
| `majority` | Das Lehrbuch-`Y = AB + AC + BC` nur aus NAND-Gattern, aus Proteus-Simulatorprimitiven aufgebaut |
| `half-adder` | Ein 74HC08 und ein 74HC86; deckt die gesamte Wahrheitstabelle ab |
| `counter` | Ein 74HC74 und ein 74HC86 an einem gemeinsamen Versorgungspaar; Versorgungsprüfung plus vier steigende Flanken |
| `decoder` | Ein 74HC138; vollständige 3-zu-8-Wahrheitstabelle plus alle drei Sperrpfade |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
npm run showcase       # docs/images/showcase/*.svg aus counter und decoder neu erzeugen
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` führt jede Beispiel-Testbench aus und endet bei Abweichung mit einem Exitcode ungleich null. `npm run verify:edif` prüft, dass jede eingecheckte `design.edf` und `design.adi` byteweise zur Engine passt. `npm run verify:pack` prüft `npm pack --dry-run` und stellt sicher, dass die nötigen Release-Dateien vorhanden sind und weder Quellen noch temporäre Dateien durchsickern. `npm run showcase` rendert den Zähler-Schaltplan, die geroutete Zählerplatine und den Decoder-Schaltplan und bricht bei jedem DRC-Fehler oder jeder ungerouteten Verbindung ab.

## Das Blatt in Proteus öffnen

Protean exportiert grafisches EDIF 2.0.0 im OrCAD-Capture-9.2-Dialekt (`File > Import ECAD Files` in Proteus) und trägt dabei Symbole, Platzierung, Leitungen und Netzliste für die integrierte Netzlistenprüfung von Proteus.

Neben `design.edf` erzeugt `protean_export_adi` ein ASCII-Data-Import-Skript (`design.adi`), das passende Proteus-Primitivmodelle über den Bauteilnamen bindet:

1. `File > Import ECAD Files` → `design.edf` wählen, **Continue** anklicken.
2. Den ECAD-Importer-Tab schließen, damit das Projekt übergeben wird.
3. `Tools > ASCII Data Import Tool` → `design.adi` wählen.
4. Die Simulation starten (**F12**); ein `LOGICSTATE` lässt sich per Klick umschalten.

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# oder aus einer Agentensitzung: protean_export_edif und protean_export_adi,
# dann den zurückgegebenen Text als design.edf und design.adi speichern
```

Primitive Gatter und interaktive Anregungen (`LOGICSTATE`, `LOGICPROBE`, `NOT`, `AND_2`, `OR_2`, `NAND_2`, `NOR_2`, `XOR_2`, `AND_3`, `OR_3`, `NAND_3`, `NOR_3`) lassen sich direkt simulationsbereit importieren; Bauteile der 74HC-Serie exportieren vollständige Symbole und Netzlisten, sodass Proteus bei Bedarf echte Bauteilmodelle binden kann.

Zwei Layoutregeln erhalten beim Import eine saubere Netzlistenrekonstruktion: Jeder Pin trägt genau eine Leitung (Fan-out läuft über T-Verbindungspunkte im Leiterbahninneren), und Leitungen bleiben außerhalb der Symbolkörper. Alle sechs Beispiele liefern passende `design.edf`- und `design.adi`-Dateien, die `npm run verify:edif` byteweise verifiziert.

## Konfiguration und Model Context Protocol

MCP-Clients können dieselbe Engine mit 42 Werkzeugen über stdio ausführen:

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

Der Server implementiert `initialize`, `tools/list` und `tools/call` und hält eine Design-Sitzung pro Prozess.

## Entwicklung

Verifiziert auf Node 24; die kompilierte `dist`-Ausgabe ist reines JavaScript für Node 22.19 oder neuer.

```sh
npm ci
npm run build         # tsc: src/*.ts -> dist/*.js mit umgeschriebenen .js-Importen
npm run typecheck
npm test              # 448 Unit-Tests, direkt aus TypeScript ausgeführt
npm run verify        # 52 End-to-End-Prüfungen gegen dist, inklusive MCP
npm run verify:design # alle sechs Beispiel-Testbenches
npm run verify:edif   # alle sechs EDIF/ADI-Exporte gegen die Engine
npm run verify:pack   # Inhalt des npm-Tarballs prüfen
npm run check:readmes # alle sechs README an den 42 Werkzeugen prüfen
npm run examples      # Beispiel-JSON-, EDF- und ADI-Dateien neu erzeugen
npm run showcase      # engine-gerenderte Showcase-SVGs des README neu erzeugen
npm run check         # Typecheck, Tests, Build, Smoke und alle sechs Beispiele
```

Unit-Tests importieren TypeScript-Quellen direkt über Node Type Stripping mit `--test-isolation=none` und laufen ohne vorgelagerten Build-Schritt sauber in Einzelprozess-Sandboxes. Details zu Paketierung und Release stehen in [docs/publishing.md](docs/publishing.md).

## Roadmap

Die aktive Weiterentwicklung konzentriert sich auf den Import von Hersteller-`.LIB`-Bauteilen, eine ausdrückliche No-Connect-Pin-Semantik, Fertigungslayer-Exporte und den umgekehrten EDIF-Import — geplante Meilensteine und technische Grenzen stehen in [docs/roadmap.md](docs/roadmap.md).

## Weitere Projekte von DRAG0NM

- [Pare-DSH](https://github.com/DRAG0NM/Pare-DSH) — DeepSeek-Harness-Plugin, das Pares schreibgeschützte KI-Datenträgeruntersuchung und die genehmigungsgesteuerte, umkehrbare Quarantäne-Bereinigung in DSH einbindet.
- [Bridge-DSH](https://github.com/DRAG0NM/Bridge-DSH) — Visuelles Delegations-Kontrollpanel und MCP-Brücke mit festgepinntem TLS-Zertifikat für DeepSeek Harness (Web und Desktop).
- [Matlab-DSH](https://github.com/DRAG0NM/Matlab-DSH) — MATLAB / GNU Octave lokal aus DeepSeek Harness ausführen oder eine angemeldete MATLAB-Online-Sitzung steuern.
- [astro-theme-interleaf](https://github.com/DRAG0NM/astro-theme-interleaf) — Mehrsprachiges Astro-Blogtheme für ruhiges Lesen, feine Typografie und eine zurückhaltende japanische Ästhetik.
- [Pare](https://github.com/DRAG0NM/Pare) — Eigenständiger KI-Datenträger-Ermittler für Windows als Desktop- und CLI-Version, mit überprüfbaren Plänen und umkehrbarer Quarantäne.
- [heartwork](https://github.com/DRAG0NM/heartwork) — Local-first-Gesundheitscanvas im Vergleich zur eigenen Baseline, mit einem evidenzgesteuerten KI-Coach.
- [SiteMind](https://github.com/DRAG0NM/SiteMind) — Kognitiver Multi-Agent für Anlagen und Assets, der Handbücher, SOPs, Tarife und Arbeitsaufträge in nachvollziehbare Entscheidungen verwandelt.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Hinweise zu Dritten stehen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Offizielle DSH-Ressourcen

- [DeepSeek-Harness-Repository](https://github.com/deepseek-ai/deepseek-harness)
- [Erste Plugin-Anleitung](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [Plugin paketieren und installieren](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
