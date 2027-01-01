# AstroWeather

Logiciel (Windows et Linux) qui suit le ciel pour l'astrophoto, à la position choisie.

## Installer

Version 1.11.0. Pour mettre à jour, installer par-dessus l'ancienne version : le lieu et les réglages sont gardés.

À partir de la 1.2.0, le logiciel cherche une nouvelle version à l'ouverture puis toutes les 6 heures, la télécharge, vérifie son empreinte SHA-256 et l'installe. Sur Ubuntu, Debian et Mint, l'installation demande un clic et le mot de passe. Il lit `installateurs/version.json` dans ce dépôt, qui doit donc être public.

Dans le dossier `installateurs/`, ouvrir le fichier voulu puis cliquer sur « Download raw file » :

- `AstroWeather-1.11.0-Windows.exe` : Windows (non signé : « Informations complémentaires », puis « Exécuter quand même »)
- `AstroWeather-1.11.0-Linux.deb` : Ubuntu, Debian, Mint
- `AstroWeather-1.11.0-Linux.AppImage` : autre Linux, à rendre exécutable

## Développer

- `npm install` puis `npm start` : lancer depuis les sources
- `node src/release.js` : après `npm run dist`, copier les installateurs et écrire `installateurs/version.json`
- `npm run dist` : fabriquer les installateurs dans `dist/` (la version Windows demande Wine sous Linux)
- `src/page.html` : l'interface et les calculs ; `app/main.js` : fenêtre, icône de notification, démarrage automatique

- `app/om.js` : lecture directe des fichiers de modèles publiés par Open-Meteo sur Amazon (sans quota)

Licence GPL-2.0, imposée par la bibliothèque de lecture `@openmeteo/file-reader`.

Données : Open-Meteo (CC BY 4.0), MET Norway (CC BY 4.0), carte Windy. Astronomie : Astronomy Engine (MIT). Orbites : trajectoires officielles des stations relayées par CelesTrak, calculées avec satellite.js (MIT). Fuseaux horaires : tz-lookup (CC0). Carte : Leaflet (BSD) et OpenStreetMap (ODbL).

Onglet **Journée** : pour le jour choisi et la position réglée, la météo de la nuit (ciel dégagé, vent moyen et rafales heure par heure), les cibles visibles heure par heure et les passages d'une station devant la Lune ou le Soleil.

Un choix de catalogue y remplace les cibles conseillées par les objets Messier, Caldwell, Sharpless (Sh2) ou van den Bergh (vdB) visibles cette nuit-là. Survoler un nom montre sa photo.

L'app propose aussi de rassembler les cibles qui tiennent dans une même image (83′ × 147′), par exemple la Tête de cheval et la Flamme : dans ce menu, sur la fiche d'une cible et dans le plan. Le QR code vise alors le centre du groupe.

Position : ville, coordonnées ou repère posé sur une carte (« Choisir sur la carte »). Elle vaut pour tous les onglets et les alertes.

Onglet **Éclipses et transits** : date et heure à la seconde des passages de l'ISS, de la station chinoise et de Hubble devant la Lune ou le Soleil (14 jours), avec la carte des bandes de visibilité, des éclipses de Soleil et des passages de Mercure et Vénus devant le Soleil. Si le passage n'est pas visible du lieu réglé, le lieu à terre le plus proche est indiqué. Le logiciel avertit la veille et 30 minutes avant un passage visible du lieu réglé (désactivable).

Onglet **Transfert** : copie les images du Seestar (FITS, JPG ou les deux) vers un dossier du PC, par câble USB ou par le Wi-Fi de la maison. Ils sont rangés par astre, dans les dossiers du Seestar sous leur nom : `M31/M 31_mosaic_sub/…`. Un dossier d'astre déjà présent (`M31`, `M 31`, `M31 Andromède`) est réutilisé. Seuls les nouveaux fichiers sont copiés, leur taille est vérifiée, et rien n'est écrasé sur le PC. Une case, décochée à chaque ouverture, supprime du Seestar les images copiées : après confirmation, et seulement si la copie relue est identique (SHA-256) (`app/copy.js`).

## Écran

Cinq onglets : Journée, Ma cible, Plan, Éclipses et transits, Transfert. La monture, la hauteur minimale et les obstacles sont dans « Réglages ».

## Cibles

- Monture azimutale ou équatoriale, recherche parmi près de 1000 objets, courbe de lever et coucher.
- Mes obstacles : hauteur bouchée dans 8 directions, enregistrée pour chaque lieu.
- Photo de chaque cible du ciel profond, gardée sur le PC après le premier affichage. Images : Digitized Sky Survey (STScI/NASA) et Pan-STARRS DR1 (PS1 Science Consortium), mises en couleur et servies par le [CDS](https://cds.unistra.fr/) (CNRS/Université de Strasbourg, ODbL 1.0).
- Cadrage dans le champ du Seestar S50 Pro (2,45° × 1,38°).
- Meilleure nuit parmi les 10 prochaines et un plan proposé pour chaque nuit d'après les seules éphémérides (sans météo), modifiable (8 cibles au plus), sur toute la nuit ou entre deux heures choisies, avec horaire, durée réglable, filtre LP et mosaïque conseillée par cible, à reporter dans le mode Plan de l'app Seestar.
- « Avant de lancer » : avis sur le vent (limite de ZWO : 19 km/h), batterie, anti-buée, pose de la nuit et mise en station.

Catalogue : [OpenNGC](https://github.com/mattiaverga/OpenNGC), licence CC BY-SA 4.0. Numéros Caldwell, Sharpless et van den Bergh : [Stellarium](https://github.com/Stellarium/stellarium), licence GPL-2.0 ou ultérieure (`src/catalogue.py`).

### QR code

« Créer le QR code », à côté du plan, dépose le plan sur le service de partage de ZWO, qui n'est pas documenté et peut changer. Rien n'est envoyé sans clic, la position n'est pas transmise, mais toute personne ayant le code peut lire le plan. Protocole décrit par [seestarpy](https://github.com/astronomyk/seestarpy).
