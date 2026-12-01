# Demande à Google : augmenter la limite YouTube de Mixo

**Formulaire :** https://support.google.com/youtube/contact/yt_api_form
(choisir « YouTube API Services – Audit and Quota Extension »)

Se connecter avec le compte Google qui possède le projet Mixo dans la Google Cloud Console.
Le formulaire est en anglais : copier les réponses ci-dessous telles quelles.

---

## Avant de remplir : 2 infos à aller chercher

1. **Numéro du projet (Project number)** : https://console.cloud.google.com → en haut, choisir le projet Mixo → page « Tableau de bord » → carte « Informations sur le projet » → « Numéro du projet » (que des chiffres).
2. **ID client OAuth** : console → « API et services » → « Identifiants » → la ligne « ID client OAuth 2.0 » de Mixo.

---

## Réponses à copier

**Organization / Company name :** Mixo (individual developer, Israel)

**Website / App URL :** https://mixo-app.vercel.app

**Privacy policy URL :** https://mixo-app.vercel.app/confidentialite.html

**API client type :** Web application (installable PWA)

**Which YouTube API services do you use?** YouTube Data API v3, YouTube IFrame Player API

**Current quota :** 10,000 units/day

**Requested quota :** 300,000 units/day

**Describe your application (use case) :**

> Mixo is a music player for people who already listen to music on YouTube. Users sign in with their own Google account (OAuth); Mixo shows their own YouTube playlists, liked videos and subscriptions in a layout made for music, and plays every video with the official YouTube IFrame player (embedded, ads and YouTube branding untouched). Mixo does not download, store or re-host any audio or video.
>
> Users can search YouTube (search.list), open an artist's channel and its playlists, and save videos into their own YouTube playlists (playlistItems.insert). Users can also bring a list of song titles from another music service; Mixo looks each title up on YouTube with search.list and plays the YouTube video.
>
> Mixo is free, in private beta with about 20 testers, and we plan to open it to 100 testers this month.

**Why do you need more quota?**

> search.list costs 100 units, so 10,000 units allow only 100 searches a day for all users together. With 20 testers we already reach the limit every day: one active user who searches, opens a few artist pages and plays a list of songs brought from another service uses about 50 searches. For 100 testers we need about 3,000 searches a day = 300,000 units.
>
> To use as little quota as possible, Mixo already caches search results on the device for 7 days and only calls search.list when a user actually searches or plays a title.

**How do you store / cache API data?**

> Search results and channel/playlist metadata are cached for at most 7 days (on the user's device and in our database) and refreshed after that, well within the 30-day limit. Users' own data (their playlists) stays on YouTube; we only keep their YouTube channel id and display name to run the app. Users can disconnect at any time (see privacy policy).

**Do you display ads / charge users?** No. Mixo is free during the beta.

**Number of users :** about 20 today (private beta), about 100 within a month.

**Screenshots / video :** joindre 3 ou 4 captures de Mixo (accueil, recherche, lecteur, une liste) ou une courte vidéo d'écran.

---

## Ensuite

- Google répond par e-mail, souvent en 1 à 4 semaines. Il peut poser des questions ou demander une vidéo de démonstration : transférez-les moi, je prépare les réponses.
- Google contrôle que l'appli respecte ses règles. Voir le point ci-dessous avant d'envoyer.

## Point important avant l'envoi

Les règles de YouTube interdisent de **cacher ou recadrer le lecteur YouTube**, ou de **masquer ses informations** (titre, logo, « Plus de vidéos »). Deux choses de Mixo peuvent poser problème pendant le contrôle :
1. le lecteur est recadré en carré (la vidéo dépasse sur les côtés) ;
2. la pochette posée sur la vidéo pour cacher les infos YouTube (version 1.62, demandée aujourd'hui, pas encore en ligne).

Conseil : avant d'envoyer la demande, montrer la vidéo YouTube en entier (16:9) sur l'écran du lecteur et ne pas mettre la version 1.62 en ligne. Sinon Google peut refuser la demande, voire bloquer la clé YouTube de Mixo.
