<img src="public/alona-mendi.png" width="52" alt="Aloña Mendi K.E.">

# Aloña Mendi Lana Gorria

Follows Aloña Mendi Lana Gorria through Grupo Z of the Gipuzkoa girls' infantil Liga A: the table, results, upcoming matches with chances, and how strong each opponent looks.

## Use it

Needs Node 20 or newer. There is nothing to install.

    npm start        # open http://127.0.0.1:4173, results refresh every 30 minutes
    npm run update   # fetch the latest results once
    npm test

To open it from a phone on the same wifi, run `HOST=0.0.0.0 npm start` and visit this computer's address on port 4173.

## How it works

- `src/update.js` reads all four Liga A groups from [gieskubaloia.eus](https://www.gieskubaloia.eus/es/competicion/resultados-clasificaciones/) and writes `public/data.json`. If the site is down or changes, the last good data stays.
- `src/model.js` rates every team from goal margins, allowing for opponents and home advantage, then plays out the remaining matches 20,000 times.
- `public/` is the page itself. `.github/workflows/publish.yml` hosts it on GitHub Pages, refreshing hourly on weekend match days and once on weekdays. It saves new results to `data/latest.json`, which also stops GitHub pausing the schedule for inactivity.

Only team results are used. Match reports, which may name players, are never downloaded.

For a new phase or season, update the ids in `src/config.js`.
