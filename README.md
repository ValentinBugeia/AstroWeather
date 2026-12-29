# Météo astrophoto

Logiciel (Windows et Linux) qui suit le ciel pour l'astrophoto, à la position choisie.

- `npm install` puis `npm start` : lancer depuis les sources
- `npm run dist` : fabriquer les installateurs dans `dist/` (la version Windows demande Wine sous Linux)
- `src/page.html` : l'interface et les calculs ; `app/main.js` : fenêtre, icône de notification, démarrage automatique

Données : Open-Meteo (CC BY 4.0), MET Norway (CC BY 4.0), carte Windy. Astronomie : Astronomy Engine (MIT).
