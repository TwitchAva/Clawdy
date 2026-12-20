# Clawdy

Buddy da desktop stile bongo cat. Cammina sul desktop, salta sulle finestre e reagisce a tastiera e mouse di tutto il sistema (non solo a Claude).

## Installazione (Windows)
Scarica `Clawdy-Setup-x.y.z.exe` dalla pagina [Releases](../../releases/latest) e avvialo. Se Clawdy è già installato, l'installer lo aggiorna. Una volta installato, si aggiorna da solo quando esce una nuova release.

## Cosa fa
- Cammina sul desktop, su tutti i monitor, e salta sulle finestre aperte (pavimenti e muri).
- Si può trascinare e lanciare; un click lo fa saltare con un'animazione; passandoci sopra il mouse avanti e indietro lo accarezzi.
- Balla con le cuffie quando c'è musica (Windows) e commenta il brano; le cuffie restano anche mentre scrivi o lo accarezzi.
- Se lo lanci, rimbalza.
- Quando si annoia (10 s senza che tu faccia niente) si inventa qualcosa: skate sulla barra delle applicazioni con ollie e kickflip, legge un libro, pesca, fa il giocoliere, beve un caffè, fa gli addominali, cammina all'indietro (moonwalk) o rincorre il cursore. Si può spegnere nelle impostazioni.
- Ha un carattere: commenti diversi per giorno, notte, stagioni, ore passate insieme; se lo punzecchi troppo gli girano le stelline.
- Commenta (in inglese, con fumetti) cosa fai: app in uso, scrittura veloce, ore del giorno. Quando arriva una notifica (a volte, a caso) corre a saltarci sopra mentre ti avvisa, e quando la notifica scivola via cade commentando ("ouch…") — le frasi sono composte a pezzi, quindi quasi mai uguali.
- Dopo 20 s di inattività dorme e si sveglia di soprassalto.
- Tasto destro o icona nella tray: **Settings…** e **Quit**.

## Sviluppo
    npm install
    npm start        # avvia
    npm run dist     # installer (su Windows)

## Pubblicare una release
Alza `version` in `package.json` e fai push su `main` (per ricostruire la stessa versione scrivi `[republish]` nel messaggio del commit): GitHub Actions costruisce l'installer e crea la release `vX.Y.Z` da sola (se quella versione esiste già, non fa nulla).

Note: su macOS serve il permesso Accessibilità; su Linux serve X11. Le finestre come piattaforme funzionano solo su Windows.
