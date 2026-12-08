<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — Schaltungsdesign als Daten" width="100%">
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

Protean gibt einem Agenten von DeepSeek Harness (DSH) eine Schaltung, die er lesen, bearbeiten und prüfen kann. Der Schaltplan liegt als einfaches JSON-Dokument vor — ganzzahlige Rasterkoordinaten, eine Symbolbibliothek, Leitungen, Knotenpunkte und Netzlabels — und Netzliste, Prüfung der elektrischen Regeln, Stückliste und Zeichnung werden alle aus diesem Dokument abgeleitet.

Die Engine hängt weder vom Harness noch von einem Editor ab. Das DSH-Plugin ist eine Tür hinein, ein Model-Context-Protocol-Server die andere. Nichts davon öffnet eine GUI, daher ist jeder Vorgang testbar, diffbar und in einem normalen Code-Review prüfbar.

## Was heute möglich ist

| Bereich | Abgedeckt |
|---|---|
| Schaltplan | Symbolbibliothek, Platzieren, Drehen und Spiegeln, orthogonale Verdrahtung, Knotenpunkte, Netzlabels |
| Konnektivität | Ableitung der Netzliste mit T-Anschlüssen, Knotenpunkten, Kreuzungsregeln und Erkennung verwaister Pins |
| Prüfungen | Nicht angeschlossene Pins, Ausgangskonflikte, widersprüchliche Labels und Versorgungsnamen, Netze mit nur einem Pin und schwebende Netze, Pins außerhalb des Blatts |
| Review | Abblockkondensatoren, LED-Strombegrenzung, schwebende Eingänge, ungenutzte IC-Pins, unbeschriftete Netze, Bauteile ohne Wert |
| Layout | Rasterplatzierung ohne Überlappungen, hindernisvermeidendes orthogonales Routing |
| PCB | Dokument aus Platine, Footprint, Pad, Leiterbahn und Via; eine aus dem Schaltplan zugeordnete Package-Bibliothek (DIP, SOIC, SOT-23, 0603, 0805, TO-92); netzbewusstes Routing und Abstandsprüfung; zweilagiges Rendering |
| Diff | Vergleicht zwei Revisionen: hinzugefügte, entfernte, verschobene oder im Wert geänderte Bauteile sowie Pins, die zwischen Netzen wechseln |
| Simulation | Vierwertige Auswertung: Net-Pegel, Gatterausgänge, Konflikte, schwebende Eingänge und Oszillation; getaktete Abtastung in eine Wellenform über N Zyklen |
| Verifikation | Eine Testbench-Datei: Stimulus-Zustände und erwartete Net-Pegel – kombinatorisch oder nach N Taktflanken –, pro Fall und als CI-Exit-Code gemeldet |
| Ausgabe | Stückliste als Tabelle oder CSV, eigenständiges SVG-Rendering, kanonischer JSON-Export |
| Bearbeitung | Unveränderliche Bearbeitung, Rückgängig/Wiederholen über ganze Dokumente, Import und Export |

Die Package-Bibliothek ist ein fester Satz Standardgehäuse, keine Herstellerbibliothek; ein THT-Bauteil wird als Pad auf der obersten Lage modelliert, weil das Dokument noch keine Bohrtabelle hat. Die Engine importiert keine Bauteilbibliothek aus einer `.LIB` eines Herstellers und steuert keine kommerzielle EDA-Suite an. Die getaktete Simulation ist diskret: Es gibt keine Laufzeiten und keine Setup-/Hold-Fenster, und ein Bauteil ohne Logikmodell wird gemeldet statt geraten. Das sind die nächsten Schritte, nicht der aktuelle Funktionsumfang.

## Installation

Protean ist noch nicht auf npm veröffentlicht. Installation aus einem Checkout:

```sh
git clone https://github.com/DRAG0NM/Protean.git
cd Protean
npm ci
npm run build
dsh plugin --profile web add .
```

Starten Sie das Profil neu (`dsh web` oder die Desktop-App), damit der Host das gebaute Plugin lädt. Die Werkzeuge erscheinen in der nächsten Sitzung als `protean_*`.

Das Paket deklariert `dsh.bundle.patch`, daher behandelt `dsh plugin add` es als Bundle. Die Harness-Pakete, die es importiert, sind bewusst Peer-Abhängigkeiten (`peerDependencies`): Eine zweite physische Kopie von `@deepseek-ai/dsh-tools` würde die laufende Harness-Kopie überschatten und die Werkzeugregistrierung in zwei Teile zerreißen.

## Werkzeuge

| Werkzeug | Funktion |
|---|---|
| `protean_library` | Listet die platzierbaren Symbole mit ihren Pin-Zahlen auf |
| `protean_new` | Legt in dieser Sitzung einen leeren Schaltplan an |
| `protean_status` | Meldet, was auf dem Blatt liegt, und ob Rückgängig oder Wiederholen verfügbar ist |
| `protean_add_part` | Platziert ein Bauteil und gibt sein Referenzkennzeichen zurück |
| `protean_update_part` | Verschiebt, dreht oder spiegelt ein platziertes Bauteil oder ändert seinen Wert |
| `protean_delete_part` | Entfernt ein Bauteil und die Leitungen, die auf seinen Pins endeten |
| `protean_connect` | Verbindet zwei Pins und fügt bei Bedarf Knotenpunkte hinzu |
| `protean_wire` | Zeichnet orthogonale Leitungen zwischen zwei Punkten |
| `protean_junction` | Fügt einen Knotenpunkt hinzu, damit sich kreuzende oder überlappende Leitungen verbinden |
| `protean_label` | Benennt ein Netz |
| `protean_netlist` | Leitet die Netze ab und listet die Pins an jedem Netz auf |
| `protean_check` | Führt die Prüfung der elektrischen Regeln aus |
| `protean_simulate` | Wertet das Logiknetz aus und meldet für jedes Netz Pegel und Konflikte |
| `protean_simulate_clocked` | Treibt die Schaltung Taktzyklus für Taktzyklus voran und zeichnet eine Wellenform auf |
| `protean_testbench` | Führt erwartete Net-Pegel gegen den Schaltplan aus und meldet Bestehen oder Fehlschlag |
| `protean_review` | Prüft das Design wie ein Ingenieur: Abblockung, LED-Strom, schwebende Eingänge |
| `protean_digest` | Fasst den Schaltplan als maschinenlesbares JSON zusammen |
| `protean_autoplace` | Platziert die Bauteile auf einem Raster, ohne dass sich Körper überlappen |
| `protean_route` | Routet eine Verbindung um Symbolkörper herum |
| `protean_bom` | Fasst die Bauteile zu einer Stückliste zusammen, als Tabelle oder CSV |
| `protean_render` | Rendert das Blatt als eigenständiges SVG-Dokument |
| `protean_package_list` | Listet die Footprints in der PCB-Package-Bibliothek auf |
| `protean_pcb_from_design` | Baut aus den Netzen des Schaltplans ein PCB mit der Package-Bibliothek auf |
| `protean_pcb_status` | Meldet die in dieser Sitzung aufgebaute Platine |
| `protean_pcb_route` | Routet eine Pad-zu-Pad-Verbindung auf der Platine, frei von anderen Netzen |
| `protean_pcb_check` | Führt den Design Rule Check für die Sitzungsplatine oder ein gegebenes Dokument aus |
| `protean_pcb_render` | Rendert ein PCB-Dokument als eigenständiges SVG-Dokument |
| `protean_pcb_export` | Gibt die Platine als kanonischen JSON-Text zurück |
| `protean_diff` | Vergleicht zwei Revisionen und trennt Dokumentänderungen von Konnektivitätsänderungen |
| `protean_export` | Gibt das gesamte Design als kanonischen JSON-Text zurück |
| `protean_import` | Ersetzt das offene Design durch ein exportiertes Dokument |
| `protean_undo`, `protean_redo` | Bewegen sich durch die Bearbeitungshistorie |

Designs liegen im Speicher, nach Sitzung geschlüsselt. Protean schreibt keine Dateien: `protean_export` und `protean_render` geben Text zurück, und der Agent speichert ihn mit seinem eigenen Dateisystem-Werkzeug. So bleibt jeder Schreibvorgang unter der Sandbox-Richtlinie des Harness, statt daneben zu laufen.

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

Koordinaten sind ganzzahlige Ticks von 0,01 Zoll. Ganzzahlen halten die Konnektivität exakt: Ein Knotenpunkt und ein Leitungsende an derselben Stelle teilen sich einen Schlüssel, ohne Gleitkomma-Toleranz zum Justieren. Die Serialisierung ist kanonisch — Bauteile, Leitungen, Knotenpunkte und Labels werden sortiert und normalisiert —, sodass derselbe Schaltplan immer dieselben Bytes ergibt und ein Diff etwas bedeutet.

### Ein Design verifizieren

`examples/nand` und `examples/toggle` sind jeweils der gesamte Workflow in einem Verzeichnis: ein Schaltplan, eine Testbench daneben und ein Befehl.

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

Das Beispiel `toggle` macht dasselbe für eine getaktete Schaltung: Seine Fälle prüfen Q nach einer, zwei und vier steigenden Flanken an einem 74HC74, das auf sich selbst zurückgeführt ist.

Derselbe Befehl endet mit einem Exit-Code ungleich null, wenn die Schaltung ihre Erwartungen nicht mehr erfüllt – so lässt sich ein Schaltplan in CI wie jedes andere Artefakt prüfen.

Das Format und die Entscheidungen dahinter stehen in [docs/design.md](https://github.com/DRAG0NM/Protean/blob/main/docs/design.md).

## Model Context Protocol

Clients, die MCP sprechen, können dieselbe Engine über einen stdio-Server nutzen:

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

Die Toolchain ist unter Node 24 getestet; das veröffentlichte `dist` ist reines JavaScript und läuft auf Node 22.19 oder neuer.

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js with rewritten .js imports
npm run typecheck
npm test           # unit tests, run straight from TypeScript
npm run verify     # end-to-end checks against dist, including the MCP channel
npm run check      # all of the above
```

Die Unit-Tests importieren die TypeScript-Quellen direkt: Node entfernt die Typen, daher liegt zwischen einer Änderung und einem Ergebnis kein Build-Schritt. Sie laufen mit `--test-isolation=none`, was den Runner in einem Prozess hält — nötig in Sandboxes, die das Starten von Unterprozessen verweigern, und überall sonst schneller.

## Roadmap

- Bauteilbibliotheken: eine `.LIB` eines Herstellers in das Symbolmodell einlesen, mit Pin-Mapping und Eigenschaften.
- PCB-Erstellung: interaktive Footprint-Platzierung, Vias und mehrlagiges Routing auf der aktuellen Regelprüfung.
- Layout-Unterstützung: konnektivitätsbewusstes Platzieren und Routing, das auch andere Pins und vorhandene Leitungen meidet.
- Firmware: ein Roundtrip durch den Compiler, damit ein Programm die simulierten Netze ansteuern kann.
- Eine native Brücke zur Proteus-Suite (Labcenter), damit ein hier gezeichnetes Blatt dort geöffnet, simuliert und gefertigt werden kann.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Hinweise zu Dritten stehen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Offizielle DSH-Ressourcen

- [DeepSeek-Harness-Repository](https://github.com/deepseek-ai/deepseek-harness)
- [Leitfaden für das erste Plugin](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [Plugin paketieren und installieren](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)

