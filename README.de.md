<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — Schaltungen als Daten" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.fr.md">Français</a> · <b>Deutsch</b>
</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-0.10.0-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="DeepSeek Harness" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="node" src="https://img.shields.io/badge/node-%E2%89%A522.19-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-3a3a3a?style=flat-square&labelColor=1b1b1b">
</p>

Protean gibt einem DeepSeek-Harness-Agenten (DSH) eine Schaltung, die er lesen, ändern und prüfen kann. Der Schaltplan liegt als einfaches JSON-Dokument vor — ganzzahlige Rasterkoordinaten, eine Symbolbibliothek, Leitungen, Knotenpunkte und Netzetiketten — und Netzliste, elektrische Regelprüfung, Stückliste und Zeichnung werden alle daraus abgeleitet.

Die Engine hängt weder vom Harness noch von einem Editor ab. Das DSH-Plugin ist eine Tür hinein, ein Model-Context-Protocol-Server die andere. Nichts hier öffnet eine GUI, also ist jeder Vorgang testbar, diffbar und in einer normalen Codereview prüfbar.

## Was heute funktioniert

| Bereich | Abgedeckt |
|---|---|
| Schaltplan | Symbolbibliothek, Platzierung, Drehung und Spiegelung, orthogonale Verdrahtung, Knotenpunkte, Netzetiketten |
| Konnektivität | Netzlisten-Ableitung mit T-Anschlüssen, Knotenpunkten, Kreuzungsregeln und Erkennung verwaister Pins |
| Prüfungen | Unverbundene Pins, Ausgangskonflikte, widersprüchliche Etiketten und Versorgungsnamen, Netze mit einem Pin und leere Netze, Pins außerhalb des Blatts |
| Review | Abblockkondensatoren, LED-Strombegrenzung, schwebende Eingänge, ungenutzte IC-Pins, unbenannte Netze, Bauteile ohne Wert |
| Layout | Überlappungsfreie Rasterplatzierung, hindernisvermeidende orthogonale Verdrahtung und ein Aufruf, der einen Satz Verbindungen verdrahtet |
| PCB | Dokument für Platine, Footprint, Pad, Leiterbahn und Via; eine Gehäusebibliothek (DIP-8/14/16, SOIC-8, SOT-23, 0603, 0805, THT-2, TO-92) mit metallisierten Durchkontaktierungen und ihren Bohrungen, aus dem Schaltplan zugeordnet; jedes Pad und jede Leiterbahn kann ihr Netz tragen; zweilagige Darstellung |
| PCB-Prüfungen | Abstand, Kurzschluss, Leiterbahnbreite, Via- und Pad-Bohrung, Kupfer außerhalb der Platine, offene Leiterbahnenden, dazu eine geometrische Konnektivitätsprüfung, die je unverbundenem Pad-Paar eine Luftlinie ausgibt |
| PCB-Routing | Hindernisvermeidendes Routing von Pad zu Pad auf einer gewählten Lage oder über Vias, und Routing aller Pads eines Netzes entlang eines minimalen Spannbaums; Verschieben und Drehen von Footprints; eine vom Schaltplan getrennte Undo-Historie |
| Diff | Zwei Revisionen vergleichen: Bauteile hinzugefügt, entfernt, verschoben oder neu bewertet, und Pins, die zwischen Netzen wechseln |
| Simulation | Vierwertige Auswertung: Netpegel, Gate-Ausgänge, Konflikte, schwebende Eingänge und Schwingung; getaktete Abtastung in eine Wellenform über N Zyklen; eingebaute Modelle für die Proteus-Primitive und für `74HC00/02/04/08/32/74/86/138/161/595` |
| Verifikation | Eine Testbench-Datei: Anregungszustände und erwartete Netpegel, kombinatorisch oder nach N Taktflanken, fallweise gemeldet und als CI-Exitcode; sechs eingecheckte Beispiele laufen bei jeder Prüfung |
| Ausgabe | Stückliste als Tabelle oder CSV, eigenständige SVG-Darstellung, kanonischer JSON-Export |
| Austausch | Ein grafisches EDIF-2.0.0-Dokument im OrCAD-9.2-Dialekt, das Proteus über `File > Import ECAD Files` importiert, mit Symbolen, Platzierung, Leitungen und Netzliste, dazu das ASCII-Data-Import-Skript, das den importierten Bauteilen die mitgelieferten Proteus-Simulationsmodelle zuweist |
| Bearbeitung | Unveränderliche Edits, Undo und Redo über ganze Dokumente (Schaltplan und PCB mit getrennten Historien), Import und Export |

Die Gehäusebibliothek ist ein fester Satz von Standardgehäusen, keine Herstellerbibliothek. Durchsteckgehäuse tragen ein metallisiertes Loch mit ausdrücklichem Bohrdurchmesser, sodass die Platine eine Bohrtabelle hat und die Regelprüfung sie durchsetzen kann; die Landmuster bleiben generisch, keine eines Herstellers. Die Engine importiert keine Bauteilbibliothek aus einer Hersteller-`.LIB` und liest kein Proteus-Projekt zurück. Sie schreibt ein EDIF-Dokument, das Proteus öffnet — und Proteus vergleicht die Netzliste des importierten Schaltplans mit der in der Datei — plus ein ADI-Skript, das den importierten Bauteilen die Modelle gibt, die Proteus für `LOGICSTATE`, `LOGICPROBE` und die primitiven Gatter bereits mitbringt. Hersteller-IC-Gehäuse brauchen weiterhin ein echtes Modell in Proteus; die Brücke behauptet nichts anderes. Die getaktete Simulation bleibt diskret: keine Signallaufzeiten, keine Vorhalte- und Haltezeiten, ein unbekannter Pegel breitet sich als `X` aus statt geraten zu werden, und ein ungenutztes Gatter in einem Mehrfachgehäuse wird als unverbunden gemeldet, weil die Regeln noch keinen No-Connect-Begriff haben. Die PCB-Seite ist ein Arbeitsdokument und eine Regelprüfung, keine Fertigungsfreigabe: Bestückungsdruck, Lötstoppmaske und Nutzenbildung gibt es nicht. Das sind die nächsten Schritte, keine Behauptungen.

## Installation

Protean ist noch nicht auf npm. Aus einem Checkout installieren:

```sh
git clone https://github.com/DRAG0NM/Protean.git
cd Protean
npm ci
npm run build
dsh plugin --profile web add .
```

Das Profil neu starten (`dsh web` oder die Desktop-App), damit der Host das gebaute Plugin lädt. Die Werkzeuge erscheinen in der nächsten Sitzung als `protean_*`.

Das Paket deklariert `dsh.bundle.patch`, daher behandelt `dsh plugin add` es als Bundle. Die importierten Harness-Pakete sind absichtlich Peer-Dependencies: eine zweite physische Kopie von `@deepseek-ai/dsh-tools` würde die laufende Harness-Kopie überdecken und die Werkzeugregistrierung teilen.

## Werkzeuge

| Werkzeug | Aufgabe |
|---|---|
| `protean_library` | Die platzierbaren Schaltplansymbole mit Pinzahl auflisten |
| `protean_package_list` | Die Footprints der PCB-Gehäusebibliothek mit Padzahl auflisten |
| `protean_new` | In dieser Sitzung einen leeren Schaltplan beginnen |
| `protean_status` | Den Blattinhalt und die Verfügbarkeit von Undo/Redo melden |
| `protean_add_part` | Ein Bauteil platzieren und sein Referenzkennzeichen zurückgeben |
| `protean_update_part` | Ein platziertes Bauteil verschieben, drehen, spiegeln oder neu bewerten |
| `protean_delete_part` | Ein Bauteil und die an seinen Pins endenden Leitungen entfernen |
| `protean_connect` | Zwei Pins verdrahten und nötige Knotenpunkte ergänzen |
| `protean_wire` | Orthogonale Leitungen zwischen zwei Punkten zeichnen |
| `protean_junction` | Einen Knotenpunkt setzen, damit sich kreuzende oder überlappende Leitungen verbinden |
| `protean_label` | Ein Netz benennen |
| `protean_netlist` | Die Netze ableiten und die Pins je Netz auflisten |
| `protean_check` | Die elektrische Regelprüfung ausführen |
| `protean_bom` | Die Bauteile zu einer Stückliste zusammenfassen, als Tabelle oder CSV |
| `protean_review` | Den Entwurf wie ein Ingenieur prüfen: Abblockung, LED-Strom, schwebende Eingänge |
| `protean_digest` | Den Schaltplan als maschinenlesbares JSON zusammenfassen |
| `protean_simulate` | Das Logiknetz auswerten und Pegel und Konflikte jedes Netzes melden |
| `protean_simulate_clocked` | Die Schaltung Takt für Takt durchlaufen und eine Wellenform aufzeichnen |
| `protean_testbench` | Erwartete Netpegel gegen den Schaltplan laufen lassen und Erfolg oder Fehler melden |
| `protean_autoplace` | Die Bauteile überlappungsfrei auf einem Raster anordnen |
| `protean_route` | Eine Verbindung um Symbolkörper herum führen |
| `protean_route_all` | Einen Satz Verbindungen in einem Aufruf um Symbolkörper herum führen |
| `protean_pcb_check` | Die Designregelprüfung für die Sitzungsplatine oder ein gegebenes Dokument ausführen |
| `protean_pcb_render` | Ein PCB-Dokument als eigenständiges SVG darstellen |
| `protean_pcb_from_design` | Aus den Netzen des Schaltplans und der Gehäusebibliothek eine Platine bauen |
| `protean_pcb_status` | Platine, Regelübersicht, Luftlinien und PCB-Undo-Status melden |
| `protean_pcb_ratsnest` | Je unverbundenem Pad-Paar eine Luftlinie für jedes Mehr-Pad-Netz auflisten |
| `protean_pcb_move_footprint` | Einen Footprint an eine absolute Position auf der Platine verschieben |
| `protean_pcb_rotate_footprint` | Einen Footprint um 90, 180 oder 270 Grad um seinen Ursprung drehen |
| `protean_pcb_route` | Ein Pad-zu-Pad-Verbindung routen, abseits anderer Netze, optional über Vias |
| `protean_pcb_route_all` | Alle Pads der gewählten Netze entlang eines minimalen Spannbaums routen |
| `protean_pcb_undo` | Die Platine einen Schritt zurücksetzen, ohne die Schaltplanhistorie zu berühren |
| `protean_pcb_redo` | Einen rückgängig gemachten PCB-Schritt wiederholen |
| `protean_pcb_export` | Die Platine als kanonischen JSON-Text zurückgeben |
| `protean_diff` | Zwei Revisionen vergleichen und Dokument- von Konnektivitätsänderungen trennen |
| `protean_render` | Das Blatt als eigenständiges SVG-Dokument darstellen |
| `protean_export` | Das ganze Design als kanonischen JSON-Text zurückgeben |
| `protean_export_edif` | Das Blatt als OrCAD-kompatibles grafisches EDIF 2.0.0 für den Proteus-Import schreiben |
| `protean_export_adi` | Das Proteus-ASCII-Data-Import-Skript schreiben, das den importierten Bauteilen Simulationsmodelle zuweist |
| `protean_import` | Das offene Design durch ein exportiertes Dokument ersetzen |
| `protean_undo` | Den Schaltplan einen Schritt zurücksetzen |
| `protean_redo` | Einen rückgängig gemachten Schaltplan-Schritt wiederholen |

Zweiundvierzig Werkzeuge, alle über dieselbe Engine. Designs liegen im Speicher, je Sitzung. Protean schreibt keine Dateien: `protean_export`, `protean_pcb_export`, `protean_render` und `protean_export_edif` geben Text zurück, und der Agent speichert ihn mit seinem eigenen Dateisystemwerkzeug, sodass jedes Schreiben unter der Sandbox-Richtlinie des Harness bleibt statt daneben.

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

Koordinaten sind ganzzahlige Ticks von 0,01 Zoll. Ganzzahlen halten die Konnektivität exakt: ein Knotenpunkt und ein Leitungsende am selben Ort teilen sich einen Schlüssel, ohne zu justierende Gleitkommatoleranz. Die Serialisierung ist kanonisch — Bauteile, Leitungen, Knotenpunkte und Etiketten werden sortiert und normalisiert —, sodass derselbe Schaltplan immer dieselben Bytes ergibt und ein Diff etwas bedeutet.

### Ein Design verifizieren

Alle sechs eingecheckten Beispiele enthalten den ganzen Arbeitsablauf in je einem Verzeichnis: einen Schaltplan, eine Testbench daneben, denselben Schaltplan für Proteus exportiert samt Modellskript und einen Befehl.

| Beispiel | Inhalt |
|---|---|
| `nand` | Ein 74HC00-NAND-Gatter mit zwei Logikzuständen als Eingang; prüft die Wahrheitstabelle |
| `toggle` | Ein auf sich selbst zurückgekoppelter 74HC74; prüft Q nach einer, zwei und vier steigenden Flanken |
| `majority` | Das Lehrbuch-`Y = AB + AC + BC` nur aus NANDs, auf Proteus-Simulationsprimitiven aufgebaut |
| `half-adder` | Ein 74HC08 und ein 74HC86; deckt die ganze Wahrheitstabelle ab |
| `counter` | Ein 74HC74 und ein 74HC86 an einem gemeinsamen Versorgungspaar; ein Versorgungsfall und vier steigende Flanken |
| `decoder` | Ein 74HC138; die 3-zu-8-Wahrheitstabelle und alle Sperrpfade |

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

`npm run verify:design` führt die Testbench jedes Beispiels aus und gibt ihre Fälle aus; es endet mit einem Fehlercode, wenn eine Schaltung ihre Erwartungen nicht mehr erfüllt — das erlaubt es, einen Schaltplan in der CI wie jedes andere Artefakt zu prüfen. `npm run verify:edif` prüft, dass jedes eingecheckte `design.edf` und `design.adi` noch byteweise der Engine-Ausgabe entspricht und die von Proteus erwartete Form hat. `npm run verify:pack` fragt `npm pack --dry-run`, was ausgeliefert würde, und schlägt fehl, wenn eine für Nutzer nötige Datei fehlt oder Repository-Zustand hineingeraten ist.

Format und Entscheidungen stehen in [docs/design.md](https://github.com/DRAG0NM/Protean/blob/main/docs/design.md).

## Das Blatt in Proteus öffnen

Dieselben Designdaten können die Engine als EDIF-2.0.0-Dokument im OrCAD-Capture-9.2-Dialekt verlassen, dem von Labcenter für `File > Import ECAD Files` in Proteus dokumentierten. Die exportierte Datei trägt die Symboldarstellung, die Platzierung, die Leitungen und die Netzliste; Proteus baut den Schaltplan nach und vergleicht dann seine eigene Netzliste mit der in der Datei.

| | |
|---|---|
| ![Das importierte majority-Blatt in Proteus](docs/images/proteus-majority.png) | Das Design `examples/majority`, importiert in Proteus 9 Professional und simuliert: drei NAND mit zwei Eingängen und ein NAND mit drei Eingängen als `Y = AB + AC + BC`, mit drei Logikzuständen und einer Sonde. |

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# oder aus einer Agentensitzung: protean_export_edif und protean_export_adi,
# dann den zurückgegebenen Text als design.edf und design.adi speichern
```

Der Import ist nur die erste Hälfte. Proteus legt aus den EDIF-Symbolen einfache Bibliotheksbauteile an — Zeichnung und Konnektivität stimmen, aber das eingebaute Simulationsmodell gehört nicht zu einem importierten Symbol. Die Engine schreibt deshalb neben dem Blatt ein ASCII-Data-Import-Skript (`protean_export_adi`, `design.adi`), das dem Bauteil über seinen Namen das passende Proteus-Primitivmodell zuweist:

1. `File > Import ECAD Files` → `design.edf` wählen, **Continue** anklicken.
2. Den ECAD-Importer-Tab schließen, damit das Projekt übergeben wird.
3. `Tools > ASCII Data Import Tool` → `design.adi` wählen.
4. Die Simulation starten (**F12**); ein `LOGICSTATE` lässt sich per Klick umschalten.

Das Skript deckt die Bauteile ab, deren Namen Proteus selbst definiert — `LOGICSTATE`, `LOGICPROBE`, `NOT`, `AND_2`, `OR_2`, `NAND_2`, `NOR_2`, `XOR_2`, `AND_3`, `OR_3`, `NAND_3`, `NOR_3` —, sodass ein daraus gebautes Design ohne manuelle Modellzuweisung simuliert. Herstellergehäuse wie `74HC00` sind ein anderes Problem: Proteus hat dafür kein Primitiv, sie brauchen ein echtes Bauteilmodell, und die Brücke behauptet noch nichts anderes.

Zwei Layoutregeln zählen für den Import, und die Beispiele halten sie ein: ein Pin trägt eine Leitung (Proteus verwirft beim Import einen Pin, an dem zwei Leitungen enden), und Leitungen dürfen nicht durch einen Symbolkörper laufen.

Alle sechs Beispiele liefern je ein `design.edf` und ein `design.adi` neben dem JSON, und `npm run verify:edif` prüft, dass die eingecheckten Dateien noch byteweise zur Engine passen.

## Model Context Protocol

MCP-fähige Clients nutzen dieselbe Engine über einen stdio-Server:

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

Der Server beantwortet `initialize`, `tools/list` und `tools/call`, und ein Prozess hält ein Design.

## Entwicklung

Die Werkzeugkette wird auf Node 24 geprüft; das veröffentlichte `dist` ist reines JavaScript und läuft ab Node 22.19.

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js mit umgeschriebenen .js-Importen
npm run typecheck
npm test           # Unit-Tests, direkt aus TypeScript
npm run verify     # End-to-End-Prüfungen gegen dist, inklusive MCP-Kanal
npm run verify:design  # die Testbench jedes Beispiels
npm run verify:edif    # EDIF und ADI jedes Beispiels gegen die Engine
npm run verify:pack    # die Dateien, die npm veröffentlichen würde
npm run examples   # die JSON-, SVG-, EDF- und ADI-Dateien der Beispiele neu erzeugen
npm run check      # Typecheck, Tests, Build, Smoke und alle sechs Beispiele
```

Die Unit-Tests importieren die TypeScript-Quellen direkt: Node entfernt die Typen, also gibt es keinen Build-Schritt zwischen Änderung und Ergebnis. Sie laufen mit `--test-isolation=none`, was den Runner in einem Prozess hält — nötig in Sandboxes, die keine Unterprozesse starten dürfen, und überall sonst schneller.

## Roadmap

- Bauteilbibliotheken: eine Hersteller-`.LIB` ins Symbolmodell lesen, mit Pinzuordnung und Eigenschaften.
- No-Connect-Semantik: einen ungenutzten Gatter-Pin als bewusst unverbunden markieren, damit die Regelprüfung dazu schweigt.
- PCB-Authoring: skriptgesteuerte Footprint-Platzierung gibt es (verschieben, drehen, Routing im Satz), aber es gibt nur zwei Kupferlagen; Bestückungsdruck, Lötstoppmaske, weitere Lagen und Fertigungsdaten fehlen noch.
- Layout-Unterstützung: Platzierung, die Routingkosten bedenkt, und Routing, das auch bestehende Leitungen sowie Symbolkörper und Pins meidet.
- Firmware: ein Compiler-Rundlauf, damit ein Programm die simulierten Netze treiben kann.
- Proteus-Modelle für Hersteller-ICs: primitive Gatter und interaktive Anregungen bringen ihre Modelle schon mit, aber ein `74HC00` oder `74HC74` braucht in Proteus weiterhin ein echtes Bauteilmodell.
- Rückwärts-Austausch: ein OrCAD-EDIF oder ein Proteus-Projekt/-Netzliste zurück ins Design-Dokument lesen.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Hinweise zu Dritten stehen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Offizielle DSH-Ressourcen

- [DeepSeek-Harness-Repository](https://github.com/deepseek-ai/deepseek-harness)
- [Erste Plugin-Anleitung](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [Plugin paketieren und installieren](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
