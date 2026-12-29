# Cahier des charges – Sécheresse Grand Sud

Herinjaka, Angela, Francia, Angelie · 28 décembre 2026

## 1. Objectif

Prédire si la pluie du mois prochain sera inférieure à 75 % de la normale à Toliara, Betioky, Ampanihy, Ejeda, Ambovombe et Tsihombe. L’utilisateur choisit une localité et un mois, saisit ses mesures et obtient un risque faible, modéré ou élevé avec sa probabilité.

## 2. Données et modèle

- Source : NASA POWER, 1990 à 2024 (pluie, température, humidité).
- Entrées : pluie des 3 derniers mois, température, humidité, localité, mois.
- Découpage temporel : entraînement jusqu’en 2014, test après 2014.
- Normales calculées sur les années d’entraînement seulement.
- Comparer un modèle de référence (classe majoritaire), une régression logistique et une Random Forest. Rapporter l’AUC, le rappel et la précision tels qu’ils sont, même faibles.
- L’application ne doit jamais présenter des données simulées comme réelles. Si la NASA est injoignable, l’entraînement s’arrête avec un message clair.

## 3. Interface et ergonomie

Application Gradio en français, une tâche principale par écran.

| Principe | Exigence vérifiable |
|---|---|
| Loi de Hick | Listes courtes, valeurs par défaut, un seul bouton principal |
| Loi de Fitts | Bouton « Prédire » large, placé juste après les champs |
| Loi de Miller et Gestalt | Champs regroupés en 2 blocs : lieu et période, puis mesures |
| Loi de Jakob | Composants habituels, aucune interaction inventée |
| Visibilité de l’état | Indication de chargement, résultat affiché près du bouton |
| Prévention des erreurs | Unités dans les libellés, bornes sur les champs |
| Messages d’erreur | Ils disent quoi corriger, en langage courant |
| Accessibilité | Contraste d’au moins 4,5:1, usage au clavier, risque écrit en toutes lettres et pas seulement en couleur |
| Mobile | Lisible sans défilement horizontal à 360 px de large |

Se référer aussi aux heuristiques de Nielsen et aux critères de Bastien et Scapin.

## 4. Style du code et de l’interface

### Règles de code (mode « ponytail »)

- Avant d’écrire, lire la tâche et le code concerné, puis lister tout ce que le changement touche (appels, tests, configuration).
- Choisir dans cet ordre : ne pas faire ce qui n’est pas demandé, réutiliser l’existant, bibliothèque standard, dépendance déjà installée, sinon le minimum de code.
- Aucune abstraction, classe, option ou configuration « pour plus tard ». Supprimer vaut mieux qu’ajouter.
- Lisibilité d’abord : une ligne difficile à décoder n’est pas plus courte.
- Commenter seulement le pourquoi, en une ligne, en français.
- Corriger un bug à sa cause, une seule fois, après avoir vérifié tous les appels.
- Toute logique non triviale a un petit test.
- Une limite connue est notée ainsi : `shortcut: <limite>, <quand améliorer>`.
- Ne jamais supprimer la validation des entrées, la gestion des erreurs contre la perte de données, la sécurité, l’accessibilité, ni ce qui est demandé.
- Finir chaque réponse par 1 ou 2 lignes : ce qui a été laissé de côté ou non vérifié, et les risques.

### Interface sobre

- Aucun emoji ni icône : boutons, titres, onglets, messages, README.
- Masquer le pied de page de Gradio. Pas de slogan, d’image décorative ni d’animation.
- Titres courts, une phrase d’aide au plus, pas de détails techniques à l’écran.
- Une seule couleur d’accent, une seule police, des espacements réguliers.

### Architecture des dossiers et fichiers

```
secheresse-grand-sud/
├── app.py                  interface seulement
├── src/
│   ├── donnees.py          téléchargement et préparation
│   └── modele.py           entraînement et prédiction
├── tests/
│   └── test_projet.py
├── notebooks/
│   └── secheresse_colab.ipynb
├── modeles/
│   └── modele.joblib       produit par l’entraînement
├── requirements.txt
├── README.md
└── .gitignore
```

- Aucun autre fichier ni dossier sans raison. Noms en minuscules, sans accents ni espaces.
- `app.py` appelle `src/`, jamais l’inverse. Aucun calcul du modèle dans l’interface.
- Le notebook importe `src/` au lieu de recopier le code.
- README court : but, installation, lancement, limites.

## 5. Organisation de l’équipe

| Membre | Fichiers | Ce qu’il faut savoir expliquer |
|---|---|---|
| Herinjaka | src/donnees.py | Source, nettoyage, normales |
| Angela | src/modele.py, notebooks/secheresse_colab.ipynb | Découpage temporel, comparaison des modèles |
| Francia | app.py | Choix d’ergonomie |
| Angelie | tests/test_projet.py, README.md, requirements.txt, .gitignore | Tests et déploiement |

En tête de chaque fichier de code : « Responsable : Prénom ». Ajouter « Relu par : Prénom » seulement après une vraie relecture. La répartition peut changer, mais les noms doivent suivre le travail réel.

## 6. Travail sur GitHub

1. Chaque membre crée son compte GitHub.
2. Une personne crée le dépôt, puis invite les 3 autres : Settings, Collaborators, Add people.
3. Chacune, à son tour, lit et essaie ses fichiers, puis les envoie depuis son compte : Add file, Upload files, « Create a new branch », Propose changes.
4. Elle ouvre une Pull Request. Une autre la relit, commente, puis clique sur Merge.
5. Ordre : données, modèle, application, tests et README.

GitHub garde le code. Il n’exécute pas une application Gradio (GitHub Pages ne sert que des sites statiques) : la mise en ligne de l’application se fait sur Hugging Face Spaces.

## 7. Livrables et critères d’acceptation

- L’arborescence de la section 4 est respectée.
- Les tests passent : entrées impossibles refusées (humidité 150 %, pluie négative), toutes les combinaisons localité et mois répondent.
- Le notebook s’exécute en entier dans Colab avec les vraies données NASA.
- L’application démarre avec les commandes du README.

## 8. Consigne à copier à l’agent

> Réalise le projet décrit dans ce cahier des charges. Commence par donnees.py, puis modele.py, app.py et les tests. Exécute les tests après chaque étape. N’invente aucun résultat : dis ce que tu n’as pas pu tester. N’ajoute aucune fonction non demandée. Respecte strictement les règles de code, l’interface sans emoji ni icône et l’arborescence de la section 4. Ne crée pas de commits au nom des membres de l’équipe.
