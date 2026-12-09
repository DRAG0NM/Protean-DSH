<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — Schaltungsentwurf als Daten" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.fr.md">Français</a> · <b>Deutsch</b>
</p>

<p align="center">
  <img alt="Version 0.10.0" src="https://img.shields.io/badge/version-0.10.0-3f8f63?style=flat-square&labelColor=09130f">
  <img alt="DeepSeek Harness 0.2.2-rc.5" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-173127?style=flat-square&labelColor=09130f">
  <img alt="node 22.19 oder neuer" src="https://img.shields.io/badge/node-%E2%89%A522.19-173127?style=flat-square&labelColor=09130f">
  <img alt="42 Werkzeuge" src="https://img.shields.io/badge/42-tools-a2843f?style=flat-square&labelColor=09130f">
  <img alt="Lizenz MIT" src="https://img.shields.io/badge/license-MIT-173127?style=flat-square&labelColor=09130f">
</p>

Ein Agent kann ein Datenblatt lesen, aber keinen Schaltplaneditor öffnen. EDA ist noch immer eine GUI um eine binäre Projektdatei herum: Die Schaltung existiert als Pixel und als proprietäre Datenbank, sodass ein Agent sie weder einsehen noch eine Änderung an ihr diffen noch beweisen kann, dass die Netzliste noch zur Zeichnung passt. Einen Screenshot des Blatts zu machen und ein Modell zu bitten, ihn zu beschreiben, wirft das Einzige weg, worauf es ankommt — die exakte Konnektivität.

Protean hält die Schaltung als kanonisches JSON-Dokument — ganzzahlige Ticks, eine Symbolbibliothek, Leitungen, Verbindungspunkte und Etiketten — und leitet jede andere Ansicht daraus ab: Netzliste, Electrical Rules Check (ERC), technische Prüfung, Stückliste, vierwertige Simulation, Testbenches, eine zweilagige Platine sowie EDIF 2.0.0 und das ADI-Modellskript, das Proteus importiert. Die Engine führt keine impliziten Dateischreibvorgänge aus, jedes Werkzeug gibt Text zurück, und Schaltplan und PCB sind getrennte Dokumente mit unabhängigen, umkehrbaren Historien.

## Highlights

- **Ein Dokument, jede Ansicht.** Netzliste, ERC, Stückliste, SVG und Diff sind Funktionen desselben JSON-Dokuments; keine davon ist eine zweite Quelle der Wahrheit.
- **Konnektivität ist exakt.** Ganzzahlige Ticks von 0,01 Zoll machen „derselbe Punkt“ zu einem String-Schlüssel, und die kanonische Serialisierung sorgt dafür, dass dasselbe Design jedes Mal dieselben Bytes ergibt.
- **Geprüft wie ein Ingenieur.** Der ERC deckt unverbundene Pins, Ausgangskonflikte, Etiketten- und Versorgungskollisionen sowie Netze mit nur einem Pin und schwebende Netze ab; die Prüfung nimmt zusätzlich Abblockkondensatoren, LED-Strom, schwebende Eingänge und ungenutzte IC-Pins in den Blick.
- **Simuliert, bevor gefertigt wird.** Vierwertige kombinatorische Auswertung, getaktete Wellenformen und Testbenches, die jeden Fall melden und die CI fehlschlagen lassen, wenn eine Schaltung nicht mehr zu ihren Erwartungen passt.
- **Erreicht Proteus ohne Screenshot.** Ein EDIF-2.0.0-Dokument im OrCAD-9.2-Dialekt trägt Symbole, Platzierung, Leitungen und Netzliste; ein ADI-Skript hängt die primitiven Modelle von Proteus an die importierten Bauteile.
- **Ein PCB-Dokument, kein Bild.** Zwei Kupferlagen, Durchsteckpads mit Bohrungen, Abstands- und Konnektivitätsprüfungen, Luftlinienanalyse und Routing entlang eines minimalen Spannbaums — mit einer vom Schaltplan getrennten PCB-Historie.

## Ein genauerer Blick

<table width="100%">
  <tr>
    <td width="50%"><img src="docs/images/showcase/counter-schematic.svg" alt="Von renderSvg aus examples/counter gerenderter Zähler-Schaltplan"><br><sub><b>Zähler — Schaltplan.</b> Engine-Rendering von <code>renderSvg</code> aus <code>examples/counter</code>: ein 74HC74 und ein 74HC86 an einem gemeinsamen Versorgungspaar.</sub></td>
    <td width="50%"><img src="docs/images/showcase/counter-pcb.svg" alt="Mit pcbFromDesign importierte und mit routeAllPcb geroutete Zählerplatine"><br><sub><b>Zähler — Platine.</b> Mit <code>pcbFromDesign</code> importiert, mit <code>routeAllPcb</code> geroutet, mit <code>checkPcb</code> geprüft: 26 Leiterbahnen, 0 DRC-Fehler, 0 ungeroutete Verbindungen.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/showcase/decoder-schematic.svg" alt="Von renderSvg aus examples/decoder gerenderter 74HC138-Decoder-Schaltplan"><br><sub><b>Decoder — Schaltplan.</b> Engine-Rendering von <code>renderSvg</code> aus <code>examples/decoder</code>: ein 74HC138-3-zu-8-Decoder einschließlich seiner Freigabepfade.</sub></td>
    <td width="50%"><img src="docs/images/proteus-majority.png" alt="Das majority-Design, in Proteus 9 Professional importiert und simuliert"><br><sub><b>Majority — echter Import.</b> <code>examples/majority</code> in Proteus 9 Professional mit angewendetem ADI-Skript geöffnet: drei NAND-Gatter mit zwei Eingängen und ein NAND-Gatter mit drei Eingängen, <code>Y = AB + AC + BC</code>.</sub></td>
  </tr>
</table>

Jedes Showcase-Bild ist Engine-Ausgabe und wird mit `npm run showcase` neu erzeugt; das Proteus-Panel ist ein Screenshot eines echten Imports, kein Mockup. Die visuellen Regeln hinter dem Banner und den Renderings stehen in [docs/design-language.md](docs/design-language.md).

## Installation

Protean ist noch nicht auf npm. Aus einem Checkout bauen und den Ordner als Plugin hinzufügen:

```sh
git clone https://github.com/DRAG0NM/Protean-DSH.git
cd Protean-DSH
npm ci
npm run build
dsh plugin add .
```

Das GitHub-Repository heißt `Protean-DSH`; das npm-Paket heißt `@drag0nm/protean`.

Das Profil neu starten (`dsh web` oder die Desktop-App), damit der Host das gebaute Plugin lädt. Die Werkzeuge erscheinen in der nächsten Sitzung als `protean_*`.

Das Paket deklariert `dsh.bundle.patch`, daher behandelt `dsh plugin add` es als Bundle. Die Harness-Pakete, die es importiert, sind **absichtlich Peer-Dependencies**: Eine zweite physische Kopie von `@deepseek-ai/dsh-tools` würde die laufende Harness-Kopie überdecken und die Werkzeugregistrierung in zwei Teile spalten. Dieses Paket neben dem Harness installieren; keine zweite Kopie dieser Harness-Pakete zum selben Arbeitsbereich hinzufügen.

## Werkzeuge

Die Werkzeuge folgen dem Arbeitsablauf, nicht dem Quellbaum. Sechs Stufen decken Erstellung, Analyse, Simulation, Layout, PCB und Austausch ab; die vollständige Referenz steht weiter unten in der Ausklappung.

| Stufe | Frage, die sie beantwortet | Umfang |
|---|---|---|
| **Erstellen** | Was steht auf dem Blatt, und wie ist es verbunden? | 13 Werkzeuge — Symbole, Bauteile, Leitungen, Verbindungspunkte, Etiketten, Undo und Redo |
| **Analysieren** | Bedeutet die Zeichnung, was sie zu zeigen scheint? | 6 Werkzeuge — Netzliste, ERC, Stückliste, technische Prüfung, Digest, Revisionsdiff |
| **Simulieren** | Was tut die Schaltung, jetzt und über die Zeit? | 3 Werkzeuge — kombinatorische Auswertung, getaktete Wellenform, Testbench |
| **Layout erstellen** | Wohin kommen die Bauteile, und wie erreichen die Leitungen sie? | 3 Werkzeuge — Rasterplatzierung, eine Route, ein Satz Routen |
| **PCB** | Lässt sich die Platine prüfen, bearbeiten und exportieren? | 12 Werkzeuge — Import, Status, DRC, Luftlinien, Verschieben, Drehen, Routen, Rendern, Export, Undo/Redo |
| **Übergeben** | Wie verlässt das Design die Engine? | 5 Werkzeuge — SVG, kanonisches JSON, EDIF, ADI, Import |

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

Designs liegen im Speicher, je Sitzung. Protean schreibt keine Dateien: `protean_export`, `protean_pcb_export`, `protean_render` und `protean_export_edif` geben Text zurück, und der Agent speichert ihn mit seinem eigenen Dateisystemwerkzeug, sodass jeder Schreibvorgang unter der Sandbox-Richtlinie des Harness bleibt statt daneben.

## Designinvarianten und Vertrauensgrenzen

- **Keine impliziten Datei-E/A.** Engine- und Werkzeugfunktionen geben Daten zurück; nichts öffnet, schreibt oder löscht einen Pfad. Der einzige Weg eines Dokuments auf die Festplatte ist, dass der Aufrufer den zurückgegebenen Text speichert.
- **Eine Kopie des Harness, per Vertrag.** Peer-Dependencies halten eine zweite Kopie von `@deepseek-ai/dsh-tools` aus dem Baum; die Werkzeugregistrierung zu spalten ist der Fehler, den dieses Design nicht ausliefern will.
- **Unbekannte Netze bekommen keine Ausnahme.** Ein Pad oder eine Leiterbahn ohne bekanntes Netz gilt bei DRC und Routing als blockierendes Kupfer, nie als „wahrscheinlich dasselbe Netz“.
- **Ein fehlendes Netz lässt eine Testbench fehlschlagen.** Hat das Design kein solches Netz, meldet der Fall `(missing)` und schlägt fehl; er wird nicht stillschweigend als `Z` gelesen.
- **Nicht unterstützte Bauteile werden benannt, nicht geraten.** Ein Bauteil, für das der Simulator kein Modell hat — `NE555` ist der eingecheckte Fall —, meldet `unsupported-part`, statt stillschweigend unverbunden zu bleiben.
- **Die Suche ist begrenzt.** Das Routing bleibt innerhalb des Platinenrahmens, und der Router stoppt an seiner `maxNodes`-Grenze (standardmäßig 250.000), statt einen Pfad zurückzugeben, der Kupfer kreuzt.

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

Koordinaten sind ganzzahlige Ticks von 0,01 Zoll. Ganzzahlen halten die Konnektivität exakt: Ein Verbindungspunkt und ein Leitungsende an derselben Stelle teilen sich einen Schlüssel, ganz ohne Gleitkommatoleranz zum Justieren. Die Serialisierung ist kanonisch — Bauteile, Leitungen, Verbindungspunkte und Etiketten werden sortiert und normalisiert —, sodass derselbe Schaltplan immer dieselben Bytes erzeugt und ein Diff etwas bedeutet.

Das Format und die Entscheidungen dahinter stehen in [docs/design.md](docs/design.md).

### Ein Design verifizieren

Alle sechs eingecheckten Beispiele bilden den ganzen Arbeitsablauf in je einem Verzeichnis ab: ein Schaltplan, eine Testbench daneben, derselbe für Proteus exportierte Schaltplan samt Modellskript und ein Befehl.

| Beispiel | Inhalt |
|---|---|
| `nand` | Ein 74HC00-NAND-Gatter mit zwei Logikzuständen als Eingängen; prüft die Wahrheitstabelle |
| `toggle` | Ein 74HC74 auf sich selbst zurückgekoppelt; prüft Q nach einer, zwei und vier steigenden Flanken |
| `majority` | Das Lehrbuch-`Y = AB + AC + BC` nur aus NAND-Gattern, aus Proteus-Simulatorprimitiven aufgebaut |
| `half-adder` | Ein 74HC08 und ein 74HC86; deckt die gesamte Wahrheitstabelle ab |
| `counter` | Ein 74HC74 und ein 74HC86 an einem gemeinsamen Versorgungspaar; ein Versorgungsfall plus vier steigende Flanken |
| `decoder` | Ein 74HC138; die 3-zu-8-Wahrheitstabelle plus alle Sperrpfade |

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

`npm run verify:design` führt die Testbench jedes Beispiels aus und gibt ihre Fälle aus; es endet mit einem Exitcode ungleich null, wenn eine Schaltung ihre Erwartungen nicht mehr erfüllt — das erlaubt es, einen Schaltplan in der CI wie jedes andere Artefakt zu prüfen. `npm run verify:edif` prüft, dass jedes eingecheckte `design.edf` und `design.adi` noch byteweise der Engine-Ausgabe entspricht und die von Proteus erwartete Form hat. `npm run verify:pack` fragt `npm pack --dry-run`, was ausgeliefert würde, und schlägt fehl, wenn eine Datei fehlt, die ein Nutzer braucht, oder Repository-Zustand hineingeraten ist. `npm run showcase` rendert den Zähler-Schaltplan, die geroutete Zählerplatine und den Decoder-Schaltplan; es bricht bei einem einzigen DRC-Fehler oder einer ungerouteten Verbindung ab, und ein zweiter Lauf muss den Baum unverändert lassen.

## Das Blatt in Proteus öffnen

Dieselben Designdaten können die Engine als EDIF-2.0.0-Dokument im OrCAD-Capture-9.2-Dialekt verlassen, dem Dialekt, den Labcenter für `File > Import ECAD Files` in Proteus dokumentiert. Die exportierte Datei trägt die Symboldarstellung, die Platzierung, die Leitungen und die Netzliste; Proteus baut den Schaltplan neu auf und vergleicht dann seine eigene Netzliste mit der in der Datei.

Der Import ist die erste Hälfte. Proteus legt aus den EDIF-Symbolen einfache Bibliotheksbauteile an — Zeichnung und Konnektivität stimmen, aber das eingebaute Simulator-Modell gehört nicht zu einem importierten Symbol. Die Engine schreibt deshalb neben dem Blatt auch ein ASCII-Data-Import-Skript (`protean_export_adi`, `design.adi`), das das passende Proteus-Primitivmodell über den Bauteilnamen zuweist:

1. `File > Import ECAD Files` → `design.edf` wählen, **Continue** anklicken.
2. Den ECAD-Importer-Tab schließen, damit das Projekt übergeben wird.
3. `Tools > ASCII Data Import Tool` → `design.adi` wählen.
4. Die Simulation starten (**F12**); ein `LOGICSTATE` lässt sich per Klick umschalten.

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# oder aus einer Agentensitzung: protean_export_edif und protean_export_adi,
# dann den zurückgegebenen Text als design.edf und design.adi speichern
```

Das Skript deckt die Bauteile ab, deren Namen Proteus selbst definiert — `LOGICSTATE`, `LOGICPROBE`, `NOT`, `AND_2`, `OR_2`, `NAND_2`, `NOR_2`, `XOR_2`, `AND_3`, `OR_3`, `NAND_3`, `NOR_3` —, sodass ein aus diesen Bauteilen gebautes Design ohne manuelle Modellzuweisung simuliert. Hersteller-ICs wie `74HC00` sind ein anderes Problem: Proteus hat dafür kein Primitiv, sie brauchen ein echtes Bauteilmodell, und die Brücke behauptet vorerst nichts anderes.

Zwei Layoutregeln zählen für den Import, und die Beispiele halten sie ein: Ein Pin trägt eine Leitung (Proteus verwirft beim Import einen Pin, an dem zwei Leitungen enden), und Leitungen dürfen nicht durch einen Symbolkörper geführt werden.

Alle sechs Beispiele liefern je ein `design.edf` und ein `design.adi` neben dem JSON, und `npm run verify:edif` prüft, dass die eingecheckten Dateien noch byteweise zur Engine passen.

## Model Context Protocol

Clients, die MCP sprechen, können dieselbe Engine über einen stdio-Server nutzen:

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

Der Server beantwortet `initialize`, `tools/list` und `tools/call`, und ein Prozess hält ein Design.

## Entwicklung

Die Werkzeugkette wird auf Node 24 getestet; das veröffentlichte `dist` ist reines JavaScript und läuft auf Node 22.19 oder neuer.

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js mit umgeschriebenen .js-Importen
npm run typecheck
npm test           # Unit-Tests, direkt aus TypeScript ausgeführt
npm run verify     # End-to-End-Prüfungen gegen dist, inklusive des MCP-Kanals
npm run verify:design  # die Testbench jedes Beispiels
npm run verify:edif    # EDIF und ADI jedes Beispiels gegen die Engine
npm run verify:pack    # die Dateien, die npm veröffentlichen würde
npm run examples   # die JSON-, SVG-, EDF- und ADI-Dateien der Beispiele neu erzeugen
npm run showcase   # die von der Engine gerenderten Showcase-SVGs des README neu erzeugen
npm run check      # Typecheck, Tests, Build, Smoke und alle sechs Beispiele
```

Die Unit-Tests importieren die TypeScript-Quellen direkt: Node entfernt die Typen, also gibt es keinen Build-Schritt zwischen Änderung und Ergebnis. Sie laufen mit `--test-isolation=none`, was den Runner in einem Prozess hält — das ist in Sandboxes nötig, die das Starten von Unterprozessen verweigern, und überall sonst schneller.

Paketierung, der Eintrag im Plugin-Index und die Release-Checkliste stehen in [docs/publishing.md](docs/publishing.md).

## Roadmap

- Bauteilbibliotheken: eine Hersteller-`.LIB` ins Symbolmodell einlesen, mit Pinzuordnung und Eigenschaften.
- No-Connect-Semantik: einen ungenutzten Gate-Pin als bewusst unverbunden markieren, damit die Regelprüfung dazu still bleibt.
- PCB-Authoring: skriptgesteuerte Footprint-Platzierung gibt es (Verschieben, Drehen, Batch-Routing), aber es gibt nur zwei Kupferlagen; Siebdruck, Lötstoppmaske, weitere Lagen und eine Fertigungsübergabe sind noch nicht gebaut.
- Layout-Unterstützung: eine Platzierung, die Routingkosten bedenkt, und ein Routing, das bestehende Leitungen ebenso meidet wie Symbolkörper und Pins.
- Firmware: ein Compiler-Rundlauf, damit ein Programm die simulierten Netze treiben kann.
- Proteus-Modelle für Hersteller-ICs: Die primitiven Gatter und die interaktiven Anregungen bringen ihre Simulator-Modelle bereits mit, aber ein `74HC00` oder ein `74HC74` braucht in Proteus weiterhin ein echtes Bauteilmodell, das zugewiesen wird.
- Rückwärts-Austausch: ein OrCAD-EDIF, ein Proteus-Projekt oder eine Netzliste zurück ins Design-Dokument einlesen.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Hinweise zu Dritten stehen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Offizielle DSH-Ressourcen

- [DeepSeek-Harness-Repository](https://github.com/deepseek-ai/deepseek-harness)
- [Erste Plugin-Anleitung](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [Plugin paketieren und installieren](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
