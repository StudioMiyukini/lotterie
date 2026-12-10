# Lotterie

Ce qu'on peut vraiment calculer sur une loterie — et ce qu'on ne peut pas.

**En ligne : https://loto.miyukini-home.org**

```bash
npm run dev -w @miyu/lotterie     # http://127.0.0.1:3012 (developpement)
npm run check -w @miyu/lotterie   # typecheck + lint + 49 tests
npm run build -w @miyu/lotterie   # puis : npx pm2 restart lotterie
```

## Mise en production

Un tunnel Cloudflare dedie, comme les autres applications du monorepo — plutot
qu'une regle de plus dans la config du service Windows, dont le redemarrage
couperait brievement tous les autres sites.

| Piece | Valeur |
|---|---|
| Tunnel | `loto` — `92d34e2d-966c-45f6-a30e-baa5dba6f93c` |
| Config | `~/.cloudflared/loto-config.yml` |
| Origine | `http://127.0.0.1:3013`, servi par `server/static.mjs` |
| PM2 | `lotterie` (statique) et `lotterie-tunnel` |

Le serveur statique ne sert que `dist/` : exposer Vite donnerait acces aux
sources et a son websocket de rechargement. Le CSV des tirages y est servi en
`text/csv` et **sans cache** — il ne porte pas d'empreinte dans son nom, donc un
cache d'un an le figerait pour un an a chaque publication de nouveaux tirages.

## La prémisse

**Un tirage est indépendant de tous les précédents.** Aucun calcul, sur aucun
historique, ne rend un numéro plus probable qu'un autre pour le prochain tirage.
Une application qui prétend « prédire les prochains numéros » vend le sophisme
du joueur, et celle-ci ne le fera pas.

Ce qui reste calculable est loin d'être vide, et tient en quatre onglets.

## Ce que l'application calcule

### 1. Les cotes exactes

La seule vraie réponse à « quelle est la probabilité du prochain tirage ». Elle
vaut avant chaque tirage, à l'identique, pour toujours.

Pour un tirage de `k` numéros parmi `n` et `b` complémentaires parmi `m`, la
probabilité d'en trouver exactement `i` et `j` :

```
C(k,i) · C(n−k, k−i)     C(b,j) · C(m−b, b−j)
--------------------  ×  --------------------
       C(n,k)                   C(m,b)
```

Tout est calculé en **arithmétique entière exacte** (`bigint`), sans arrondi
avant l'affichage. EuroMillions&nbsp;: 1 sur 139 838 160. Loto&nbsp;: 1 sur
19 068 840. Ces deux valeurs sont vérifiées par des tests contre les chiffres
officiels.

### 2. Ce que l'historique dit vraiment

Test du χ² sur l'historique chargé, avec la bande à 95 % qu'un tirage
*parfaitement équitable* produirait, numéro par numéro.

Sur les 682 tirages EuroMillions fournis (04/02/2020 → 14/08/2026)&nbsp;:

```
χ² = 50,21   ddl = 49   p = 0,43
```

Soit exactement ce qu'une urne honnête produit. Quatre numéros sortent de la
bande à 95 % — et une urne honnête en fait sortir 2,5 en moyenne, parce qu'en
testant 50 numéros au seuil de 5 % on en trouve toujours quelques-uns
« anormaux ». C'est le piège des comparaisons multiples, et l'onglet l'affiche
au même endroit que le résultat plutôt que de le taire.

### 3. Ce que rapporte une grille

L'espérance, en tenant compte de ce qu'on met rarement en avant&nbsp;: **le gros
lot se partage**. Si `T` autres grilles sont en jeu et que chacune a `p` de
décrocher le gros lot, le nombre d'autres gagnants suit une loi de Poisson de
paramètre `λ = T·p`, et le gagnant touche `J/(1+X)`. D'où la forme fermée&nbsp;:

```
E[1/(1+X)] = (1 − e^(−λ)) / λ
```

Les gains fixes et l'affluence ne sont pas inventés&nbsp;: ils sont mesurés sur
l'historique (rapports médians, gagnants par rang).

**Contrôle croisé de l'affluence.** Elle est estimée deux fois, par deux voies
qui ne partagent aucune donnée&nbsp;: le rang le plus fréquent (2 numéros, gagné
par un million de joueurs) donne 23,3 M de grilles&nbsp;; le nombre de gros lots
réellement tombés (122 en 682 tirages) en donne 25,0 M. Sept pour cent d'écart
entre deux mesures indépendantes&nbsp;: le chiffre tient.

### 4. Mes numéros — le classement, et ce qu'il vaut

L'onglet que tout le monde demande : il classe les numéros par **toutes** les
statistiques disponibles et en sort une grille. Six méthodes, dont un témoin.

| Méthode | Ce qu'elle fait |
|---|---|
| Les numéros chauds | Classe par nombre de sorties |
| Les numéros froids | L'inverse exact — et censé marcher pour la raison inverse |
| Les plus attendus | Classe par tirages depuis la dernière sortie |
| Les affinités | Part du numéro le plus sorti, ajoute ses meilleurs compagnons |
| Au hasard | Le témoin. Ne regarde rien |
| La moins partagée | Ne change pas les chances — change le partage |

Les classements sont **réels** : les fréquences, les retards et les affinités
existent bel et bien. Ce qui n'existe pas, c'est leur pouvoir de prédiction — et
plutôt que de l'affirmer, l'onglet le **mesure**.

#### Le backtest

Pour chaque tirage de l'historique, on oublie tout ce qui vient après, on
construit la grille que la méthode aurait proposée ce jour-là avec les seules
données alors disponibles, et on compte ce qu'elle aurait trouvé. 582 tirages
rejoués, contre une attente théorique de `k²/n = 0,500` bon numéro par grille :

```
stratégie             trouvés/grille    écart (σ)   misé      gagné
Les numéros chauds       0.510           +0.39     1455 €      194 €
Les numéros froids       0.454           -1.74     1455 €      173 €
Les plus attendus        0.503           +0.13     1455 €      198 €
Les affinités            0.485           -0.58     1455 €      222 €
Au hasard                0.469           -1.16     1455 €      191 €
La moins partagée        0.483           -0.64     1455 €      216 €
```

Aucune méthode ne s'écarte de la théorie de plus de deux erreurs-types, et
« au hasard » — qui ne regarde rien — se place au milieu des autres. Les écarts
entre elles sont du bruit : les classer serait classer des lancers de pièce.
Relancer avec une autre graine change l'ordre, ce qui est exactement le
symptôme attendu.

La colonne des gains est la plus parlante : à une grille par tirage sur toute la
période, chaque méthode aurait misé 1 455 € pour en récupérer entre 173 € et
222 €. Y compris la meilleure.

```bash
npm run backtest -w @miyu/lotterie   # rejoue les six méthodes hors interface
```

**La précaution qui compte.** Construire la grille avec des tirages postérieurs
à celui qu'on teste donnerait des résultats spectaculaires et entièrement faux.
C'est l'erreur qui fait vivre la moitié des « méthodes » vendues en ligne, et
elle est invisible dans le résultat. Un test dédié la rend impossible : sur un
historique parfaitement plat où chaque numéro sort dix fois, la méthode
« chauds » doit proposer 1-2-3-4-5 ; si le tirage cible fuyait dans
l'historique, ses numéros gagneraient une sortie de plus et la grille
deviendrait 46-47-48-49-50. Le test échoue dans ce cas précis.

### 5. Le seul levier qui existe

Vous ne pouvez pas changer votre probabilité de gagner. Vous pouvez changer
**avec combien de gens vous partageriez** — et ce levier-là est réel, mesurable,
et mesuré.

Le fichier FDJ donne le nombre de gagnants par rang. Le rang qui demande les 5
numéros compte les joueurs ayant exactement la combinaison tirée&nbsp;; un rang
très fréquent sert de témoin pour neutraliser l'affluence du soir. Le rapport
entre les deux, moyenné par catégorie de tirage, mesure la popularité d'un type
de grille&nbsp;:

| Effet | Mesure |
|---|---|
| 5 numéros ≤ 31 (grille « anniversaires ») | **1,56×** partagée |
| 2 numéros ≤ 31 | 0,84× |
| une paire consécutive | **0,89×** |
| aucune paire consécutive | 1,06× |

Une grille tout en dates est partagée **1,85 fois plus** qu'une grille étalée.
Les numéros qui se suivent sont fuis parce qu'ils « n'ont pas l'air tirés au
sort » — ils sortent pourtant tout autant.

**Ce qui a été écarté.** La somme des numéros semblait compter&nbsp;: les sommes
basses paraissaient 40 % plus partagées. Mais à nombre de numéros ≤ 31 fixé,
l'effet disparaît entièrement (indices 92, 102, 91). C'était l'effet « dates »
déguisé — peu de numéros bas donne mécaniquement une somme basse. Un modèle
ajusté sans réfléchir l'aurait gardé.

## Structure

```
src/core/          le calcul, sans une ligne d'interface
  combinatoire.ts  binomiaux exacts en bigint
  formats.ts       les loteries, décrites une seule fois
  cotes.ts         probabilité de chaque rang
  equite.ts        χ², p-valeur, bandes, retards
  esperance.ts     espérance et partage du gros lot
  partage.ts       les coefficients mesurés, et leur provenance
  strategies.ts    les six méthodes de sélection
  backtest.ts      le juge de paix : rejoue une méthode sur l'historique
  tirages.ts       lecture des CSV FDJ
src/ui/            cinq onglets, un par question
tools/backtest.ts  le backtest hors interface, pour vérifier l'interface
public/donnees/    l'historique officiel, fourni pour que l'app marche seule
```

Ajouter une loterie&nbsp;= ajouter un objet dans `formats.ts`. Aucun calcul
n'est écrit pour une loterie en particulier.

## Données

`public/donnees/euromillions.csv` — historique officiel FDJ, 682 tirages du
04/02/2020 au 14/08/2026. Le bouton « Importer un CSV FDJ » remplace ce jeu par
n'importe quel autre fichier au même format.

## Et la conclusion ?

Le taux de retour d'une grille EuroMillions tourne autour de 27 % sur une
cagnotte ordinaire. Jouer coûte en moyenne bien plus que cela ne rapporte, et
aucun choix de numéros ne change ce chiffre. Le seul arbitrage réel est de jouer
des grilles que personne d'autre ne joue — ce qui n'améliore pas vos chances de
gagner, seulement ce que vous toucheriez.
