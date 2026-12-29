# Météo astrophoto

Logiciel (Windows et Linux) qui suit le ciel pour l'astrophoto, à la position choisie.

## Installer

Dans le dossier `installateurs/`, ouvrir le fichier voulu puis cliquer sur « Download raw file » :

- `Meteo-Astrophoto-Windows.exe` : Windows (non signé : « Informations complémentaires », puis « Exécuter quand même »)
- `Meteo-Astrophoto-Linux.deb` : Ubuntu, Debian, Mint
- `Meteo-Astrophoto-Linux.AppImage` : autre Linux, à rendre exécutable

## Développer

- `npm install` puis `npm start` : lancer depuis les sources
- `npm run dist` : fabriquer les installateurs dans `dist/` (la version Windows demande Wine sous Linux)
- `src/page.html` : l'interface et les calculs ; `app/main.js` : fenêtre, icône de notification, démarrage automatique

- `app/om.js` : lecture directe des fichiers de modèles publiés par Open-Meteo sur Amazon (sans quota)

Licence GPL-2.0, imposée par la bibliothèque de lecture `@openmeteo/file-reader`.

Données : Open-Meteo (CC BY 4.0), MET Norway (CC BY 4.0), carte Windy. Astronomie : Astronomy Engine (MIT).
