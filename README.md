# Clawdy

Buddy da desktop stile bongo cat. Cammina sul desktop, salta sulle finestre e reagisce a tastiera e mouse di tutto il sistema (non solo a Claude).

## Installazione (Windows)
Scarica `Clawdy-Setup-x.y.z.exe` dalla pagina [Releases](../../releases/latest) e avvialo. Se Clawdy è già installato, l'installer lo aggiorna. Una volta installato, si aggiorna da solo quando esce una nuova release.

## Comportamento
- Cammina, si ferma, dorme dopo 45 s senza input.
- Le finestre aperte sono piattaforme: ci salta sopra, ci cammina, cade dai bordi, e viene portato in giro se sposti la finestra. I loro lati sono muri.
- Quando scrivi o clicchi si ferma, sale una scrivania e picchia i tasti.
- Scrittura veloce: occhi socchiusi, saltelli, cuoricini. Gli occhi seguono il cursore.
- Tasto destro sull'icona nella tray: "Cammina sul desktop" / "Scrivania fissa", controllo aggiornamenti, esci.

## Sviluppo
    npm install
    npm start        # avvia
    npm run dist     # installer (su Windows)

## Pubblicare una release
Alza `version` in `package.json` e fai push su `main`: GitHub Actions costruisce l'installer e crea la release `vX.Y.Z` da sola (se quella versione esiste già, non fa nulla).

Note: su macOS serve il permesso Accessibilità; su Linux serve X11. Le finestre come piattaforme funzionano solo su Windows.
