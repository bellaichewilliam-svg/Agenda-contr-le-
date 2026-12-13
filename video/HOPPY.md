# Hoppy (הופי), la mascotte HOP!

## L'image officielle (référence)
**`livraison/kit/visuels/hoppy-officiel.png`** : c'est LUI. Toujours repartir de cette image.
Version détourée (fond transparent) : `video/public/hoppy-cut.png`, pour le poser sur n'importe quel fond.

## ⭐ Visuels pour les réseaux : UNIQUEMENT ce style
Le modèle : `video/public/reseaux/hoppy-fleurs-original.png` (« On livre aussi vos fleurs », fait avec ChatGPT et validé par le patron).
Pour Instagram, TikTok, Facebook et l'image de HOP!, on ne publie **que des visuels dans ce style** (pas de montage maison) :
- fond **bleu ciel vif** en dégradé, lumière douce, traits de vitesse derrière Hoppy ;
- en haut, gros titre **en majuscules, arrondi et très gras** : 1re ligne en **blanc**, 2e ligne en **orange vif**, petits traits orange de chaque côté ;
- juste dessous, la ligne en **hébreu, en blanc, très grasse** ;
- au centre, **Hoppy officiel** en plein saut, qui tient l'objet du thème ;
- en bas à droite, une pastille bleu nuit avec le logo **HOP!** (« HOP » blanc, « ! » orange) ;
- en bas, un **bandeau bleu nuit** aux coins arrondis : la phrase en français en blanc, et l'hébreu en orange dessous.

### Le prompt (joindre `hoppy-officiel.png` ET `reseaux/hoppy-fleurs-original.png`)
```
Create a new Instagram post, vertical 4:5 (1080x1350), in EXACTLY the same style and layout as the second attached image (the HOP! "flowers" ad), with EXACTLY the same character as the first attached image (Hoppy the kangaroo: same face, fur, navy backpack straps, navy "HOP!" bag in its pouch with "HOP" in white and "!" in orange).
- Bright sky-blue gradient background with soft light and white speed lines behind Hoppy.
- Top title, big bold rounded uppercase letters, line 1 in white: "[LIGNE 1]", line 2 in bright orange: "[LIGNE 2]", small orange burst strokes on both sides.
- Under it, in bold white Hebrew letters: "[HÉBREU]".
- Center: Hoppy jumping happily, [ACTION].
- Bottom right: navy rounded pill with the HOP! logo (white "HOP", orange "!").
- Bottom: navy band with rounded top corners, white text "[PHRASE FRANÇAISE]" and below it in orange Hebrew "[PHRASE HÉBREU]".
Spell every text exactly as written, letter by letter.
```

### Les thèmes prêts (remplacer les crochets)
| Thème | [LIGNE 1] / [LIGNE 2] | [HÉBREU] | [ACTION] | [PHRASE FRANÇAISE] / [PHRASE HÉBREU] |
|---|---|---|---|---|
| Motsei Chabbat (`motsei`, samedi soir) | ON LIVRE DÈS / LA FIN DE CHABBAT | משלוחים כבר במוצאי שבת | holding a steaming pizza box in one paw and a small grocery bag (bread, milk) in the other, three small golden stars twinkling in the sky-blue background | Restos, makolet, pharmacie : on y va pour vous. Dès 25 ₪ en ville. / מסעדות, מכולת, פארם: אנחנו הולכים בשבילכם. החל מ-25 ₪ בעיר. |
| Courses | ON FAIT / VOS COURSES | עושים לכם את הקניות | holding a wicker basket full of groceries (baguette, fresh vegetables, fruit, a bottle of milk) | Supermarché, épicerie, pharmacie… on y va à votre place. / סופר, מכולת, פארם… במקומכם. |
| Magasins | ON VA DANS / VOS MAGASINS PRÉFÉRÉS | הולכים לחנויות שאתם אוהבים | holding colorful shopping bags | Vêtements, chaussures, cadeaux, déco… on vous les rapporte. / בגדים, נעליים, מתנות, עיצוב… ואנחנו מביאים. |
| Restaurants | VOTRE RESTO / LIVRÉ CHAUD | המסעדה שלכם, חמה עד הבית | carrying a steaming pizza box and a burger bag | Au prix du resto, livré au plus vite. / במחיר המסעדה, הכי מהר. |
| Pharmacie | VOTRE PHARMACIE / SANS BOUGER | בית המרקחת, בלי לזוז | holding a small white pharmacy bag with a green cross | Super-Pharm et les autres, livrés chez vous. / סופר-פארם ועוד, עד הבית. |
| Colis | VOS COLIS / ENVOYÉS, RÉCUPÉRÉS | חבילות: שולחים ואוספים | carrying a stack of cardboard parcels | La poste, les retraits, les envois : on s'en occupe. / דואר, איסוף ומשלוח: אנחנו דואגים. |
| Pressing | VOTRE PRESSING / ALLER ET RETOUR | ניקוי יבש הלוך וחזור | holding a clean shirt on a hanger in a plastic cover | On dépose, on récupère, vous ne bougez pas. / מביאים, מחזירים, אתם לא זזים. |
| HOP! chez Carrefour | ON FAIT VOS COURSES / CHEZ CARREFOUR | עושים לכם את הקניות בקרפור | holding a big blue supermarket shopping basket full of groceries: a six-pack of water bottles, milk, orange juice, fresh fruit and vegetables, a baguette (generic products, no brand logos, no readable labels) | Au prix Carrefour, livré chez vous à Netanya. / במחיר של קרפור, עד הבית בנתניה. |
| HOP! chez BOOOM | LES PROMOS BOOOM / LIVRÉES CHEZ VOUS | המבצעים של בום עד הבית | holding a big paper shopping bag overflowing with groceries (pasta, rice, cookies, juice bottles, cleaning products), with bright red and yellow promo price tags flying around (no readable text on the tags, no brand logos) | Les produits forts et les promos de BOOOM, on fait les courses pour vous. / המוצרים החזקים והמבצעים של בום, אנחנו קונים בשבילכם. |
| Promos Rami Lévy de la semaine (chaque dimanche) | LES PROMOS RAMI LÉVY / LIVRÉES CHEZ VOUS | המבצעים של רמי לוי עד הבית | holding a big paper shopping bag overflowing with groceries (bread, cleaning sprays, cookies, juice), with bright orange "%" promo tags flying around (no readable text, no brand logos) | Les vraies promos du magasin, au vrai prix. Livré dès 25 ₪ en ville. / המבצעים האמיתיים, במחיר האמיתי. משלוח החל מ-25 ₪ בעיר. |
| Vaisselle au mikvé | VOTRE VAISSELLE / AU MIKVÉ | טבילת כלים בלי לצאת מהבית | holding with both paws a shiny new stainless steel pot with sparkling water droplets, a few new glasses and a ladle peeking out of the navy HOP! bag in its pouch (brand new, no labels) | On la trempe pour vous, aller-retour : 85 ₪ tout compris. / מטבילים בשבילכם, הלוך ושוב: 85 ₪ הכול כלול. |
| Présentation | VOICI / HOPPY ! | תכירו את הופי! | giving a big friendly thumbs up | Il livre tout Netanya… dans sa poche. / מביא את כל נתניה… בכיס. |
| Groupes 1 · Présentation | ON LIVRE / TOUT NETANYA | מביאים לכם הכול בנתניה | carrying a paper grocery bag, a pizza box and a small cardboard parcel at once | Courses, restos, pharmacie, colis… dès 25 ₪ en ville. / קניות, מסעדות, בית מרקחת, חבילות… החל מ-25 ₪ בעיר. |
| Groupes 2 · À la voix | PARLEZ. / C'EST LIVRÉ. | דברו, וזה אצלכם! | holding a big orange microphone close to his mouth, with small white sound waves | Touchez le micro et dites ce qu'il vous faut. / לוחצים על המיקרופון ואומרים מה צריך. |
| Groupes 3 · Petites galères | UN OUBLI ? / ON Y VA POUR VOUS | שכחתם משהו? אנחנו הולכים בשבילכם | holding a plain white milk carton in one hand and a bunch of keys in the other, a small parcel under his arm | Lait, colis, clés, ordonnance… dès 25 ₪ en ville. / חלב, חבילה, מפתחות, מרשם… החל מ-25 ₪ בעיר. |
| Groupes 4 · Francophones | LA LIVRAISON / EN FRANÇAIS | משלוחים גם בצרפתית | holding a fresh baguette and a paper bag with croissants | Tout Netanya livré, en français et en hébreu. / כל נתניה עד הבית, בצרפתית ובעברית. |
| Groupes 5 · Story (9:16) | ET HOP ! / C'EST LIVRÉ | והופ! זה אצלכם | both arms up in celebration, with a little orange confetti | On livre tout Netanya. Dès 25 ₪ en ville. / מביאים הכול בנתניה. החל מ-25 ₪ בעיר. |

**Avec Gemini** : le même prompt marche (joindre les 2 images, Hoppy d'abord, le modèle ensuite). Les 5 prompts « Groupes » sont prêts à copier, déjà remplis, dans le kit : onglet ✍️ Textes, cartes « 🎨 Image Gemini » (avec les boutons pour enregistrer les 2 images à joindre). Ils vont avec les 5 textes « 👥 Groupes » du même onglet.

Le visuel reçu : l'envoyer dans la conversation, il est redimensionné en 1080 × 1350 et ajouté au kit.

## Qui est Hoppy ?
- Un **kangourou** dynamique et souriant : il fait « hop ! » en sautant, et il livre la commande **dans sa poche**.
- Caractère : joyeux, serviable, rapide, un peu malicieux. Il ne court jamais, il **saute**.
- Il parle français et hébreu. Ses répliques : « Coucou ! / שלום! », « Et hop ! / והופ! », « Livré ! / נמסר! ».

## À respecter à chaque fois (d'après l'image officielle)
| Élément | Règle |
|---|---|
| Style | personnage **3D façon film d'animation** (Pixar / Disney), fourrure douce et détaillée, lumière studio |
| Fourrure | fauve / caramel chaud, ventre, poitrine et poche **crème-sable** |
| Extrémités | bout des pattes et des pieds **brun foncé** |
| Tête | grandes oreilles dressées (intérieur rose), grands yeux bruns expressifs, sourcils marqués, nez brun, moustaches, grand sourire |
| Équipement | sac à dos à bretelles **bleu marine** + **sac isotherme bleu marine « HOP! »** (« HOP » en blanc, **« ! » en orange** `#FF6A13`) qui dépasse de la poche, avec un peu de vapeur |
| Attitude | en plein saut, pouce levé ou geste joyeux |
| Fond | blanc ou bleu nuit HOP! `#0F1F3D` (avec la version détourée) |

À éviter : changer la couleur de la fourrure, vêtements en plus, autre texte que « HOP! » sur le sac, gestes ambigus de la main.

## Le prompt pour ChatGPT (à copier tel quel)

> **Toujours joindre `hoppy-officiel.png`** à ton message et commencer par : « Garde exactement ce personnage (même visage, même fourrure, même sac HOP!), change seulement : … »

```
Keep exactly the same character as in the attached image: "Hoppy", the kangaroo mascot of HOP! (a delivery app in Netanya, Israel).
Same 3D animated-movie style (Pixar/Disney quality), same warm caramel fur with cream belly and pouch, dark brown paw and foot tips, big upright ears with pink inside, big expressive brown eyes, whiskers, big friendly smile.
Same navy-blue backpack straps and the same navy-blue insulated delivery bag sticking out of its pouch, with "HOP" in white letters and the "!" in bright orange (#FF6A13), with a little steam (the food is still hot).
Do not change his face, colors or proportions. No other text or logo.

New scene: [CHOISIR UNE SCÈNE CI-DESSOUS]
Background: [plain white / plain deep navy blue #0F1F3D]. Format 4:5 (Instagram post) or 9:16 (story). Character fully visible, with space around.
```

### Scènes prêtes à coller
- `jumping over the Netanya seaside promenade at sunset, the sea in the background`
- `knocking at an apartment door, handing the steaming HOP! bag to a happy customer`
- `riding a small delivery scooter with a navy "HOP!" top case, wind in his ears`
- `carrying grocery bags, a pizza box and a bouquet of flowers at once, juggling happily`
- `sitting on a stack of parcels, waving hello`
- `celebrating with confetti, both arms up, "Et hop !"`

### Conseils pour garder le même Hoppy
1. Une seule scène par image, toujours avec `hoppy-officiel.png` joint.
2. Si le visage ou les couleurs changent, répondre : « Reprends exactement le personnage de l'image jointe, seule la scène change. »
3. Les textes (prix, slogans) s'ajoutent ensuite dans le kit ou dans Canva, pas dans ChatGPT (il écrit souvent mal le texte).

## Fichiers
- `hoppy-officiel.png` : l'image de référence (à joindre à ChatGPT)
- `hoppy-post-fr.png` : présentation « Voici Hoppy ! » (1080 × 1350, FR + HE)
- `hoppy-story-fr.png` : la même en story (1080 × 1920)
- `hoppy-detoure-fr.png` : Hoppy sans fond (PNG transparent)
- Le premier dessin (`video/src/Mascot.tsx`) n'est plus la référence : c'était l'esquisse avant l'image officielle.

## Les versions en hébreu des visuels du patron
On ne refait pas tout : dans ChatGPT, on **joint le visuel français** et on colle le prompt ci-dessous, avec les textes du visuel.
Si le QR code de la version hébreu ne marche plus, on remet celui de la version française (copie de la zone du QR).
Fichier final : `livraison/kit/visuels/<id>-post-he.png` (1080 × 1350), original dans `video/public/reseaux/<nom>-he-original.png`.

```
Edit the attached image. Keep EXACTLY the same image: same layout, same Hoppy, same colors, same photos, same QR code, same HOP! logos ("HOP!" stays in Latin letters, white with an orange "!").
Only replace the French texts with these Hebrew texts, right-to-left, bold, big and very readable, spelled exactly letter by letter:
[TEXTES]
Same format (4:5, 1080x1350).
```

| Visuel (id) | [TEXTES] |
|---|---|
| Hallot (`halot`) | "VOS HALLOT LIVRÉES POUR CHABBAT !" → "החלות שלכם עד הבית לשבת!" · "Hallot, gâteaux, biscuits et viennoiseries." → "חלות, עוגות, עוגיות ומאפים." · "Boulangerie" → "מאפייה" · "LIVRAISON" → "משלוחים" · "ACHAT + LIVRAISON À NETANYA :" → "קנייה + משלוח בנתניה:" · "La boulangerie que vous voulez · Livraison le vendredi" → "המאפייה שאתם רוצים · משלוח ביום שישי" · "Commander" → "להזמנה" |
| Avant Chabbat (`chabbat`) | "COURSES DE DERNIÈRE MINUTE AVANT CHABBAT ?" → "קניות של הרגע האחרון לפני שבת?" · "On achète et on vous livre. Vous préparez tranquillement." → "אנחנו קונים ומביאים. אתם מתכוננים בשקט." · "Hallot" → "חלות" · "Poulet et viande" → "עוף ובשר" · "Vin et jus de raisin" → "יין ומיץ ענבים" · "Fleurs" → "פרחים" · "ACHAT + LIVRAISON À NETANYA :" → "קנייה + משלוח בנתניה:" · "CHABBAT CHALOM !" → "שבת שלום!" · "Commander en 1 minute" → "מזמינים בדקה" · "LIVRAISON" → "משלוחים" |
| Table de Chabbat (`table`) | "TOUT POUR VOTRE TABLE DE CHABBAT" → "כל מה שצריך לשולחן השבת" · "On fait vos courses à Netanya et on vous livre." → "עושים לכם את הקניות בנתניה ומביאים עד הבית." · "ACHAT + LIVRAISON :" → "קנייה + משלוח:" · "Vin · fleurs · pâtisserie · salades" → "יין · פרחים · עוגות · סלטים" · "Vendredi jusqu'à la dernière minute" → "ביום שישי, עד הרגע האחרון" · "Suivi en direct · espèces ou Bit" → "מעקב בזמן אמת · מזומן או ביט" · "Commander" → "להזמנה" · "LIVRAISON" → "משלוחים" |
| Marché Français (`partenaire-marchefr`) | "LE MARCHÉ FRANÇAIS CHEZ VOUS !" → "השוק הצרפתי אצלכם בבית!" · "Votre épicerie française de Netanya, livrée avec HOP!" → "המכולת הצרפתית של נתניה, עד הבית עם HOP!" · "LIVRAISON À NETANYA :" → "משלוח בנתניה:" · "Livré en 30 min environ" → "מגיע הכי מהר" · "Commandez · Suivez en direct" → "מזמינים · עוקבים בזמן אמת" · "Payez en espèces ou par Bit" → "משלמים במזומן או בביט" · "Commander" → "להזמנה" (le logo du magasin reste tel quel) |
| On livre tout (`courses`) | "VOUS DEMANDEZ, HOP! ON LIVRE." → "אתם מבקשים, HOP! אנחנו מביאים." · "Courses, pharmacie, restaurants, colis et bien plus." → "סופר, פארם, מסעדות, חבילות ועוד הרבה." · "ACHAT + LIVRAISON À NETANYA :" → "קנייה + משלוח בנתניה:" · "Prix du magasin · 0 frais de service" → "מחיר החנות · 0 ₪ דמי שירות" · "Tous les magasins, même les petits" → "כל החנויות, גם הקטנות" · "Découvrez HOP!" → "גלו את HOP!" |
| Nouveaux commerces (`visite`) | "DE NOUVEAUX COMMERCES CHAQUE SEMAINE !" → "עסקים חדשים בכל שבוע!" · "Restaurants, épiceries, boulangeries et boutiques de Netanya arrivent sur HOP !" → "מסעדות, מכולות, מאפיות וחנויות מנתניה מצטרפים ל-HOP!" · "LIVRAISON À NETANYA :" → "משלוח בנתניה:" · "Suivi en direct" → "מעקב בזמן אמת" · "Paiement en espèces ou Bit" → "תשלום במזומן או בביט" · "Découvrez les nouveautés" → "גלו מה חדש" |
| Vous pensez à quoi (`hoppy-pensez`, carré) | "VOUS PENSEZ À QUOI ?" → "על מה חשבתם?" · "HOPPY VOUS L'APPORTE !" → "הופי מביא לכם!" ("הופי" en orange, comme "HOPPY") · "LIVRAISON" → "משלוחים" |
À l'inverse, pour faire la version **française** d'un visuel fait en hébreu, même prompt en remplaçant « French » par « Hebrew » et « Hebrew texts, right-to-left » par « French texts ». Téléphone (`hoppy-telephone`) : "מהטלפון שלכם עד הדלת." → "De votre téléphone à votre porte." · "והופ!" → "Et hop !" · "משלוחים" → "LIVRAISON". Une envie (`hoppy-envie`) : "בא לכם משהו?" → "Une envie ?" · "והופ!" → "Et hop !" · "קניות, אוכל, פרחים, חבילות... הופי דואג להכול." → "Courses, repas, fleurs, colis… Hoppy s'occupe de tout." · "משלוחים" → "LIVRAISON".

Fleurs et magasins ont déjà l'hébreu sur l'image, et « Hoppy souffle » (`hoppy-repos`) n'a pas de texte : la même image sert en FR et en HE.
