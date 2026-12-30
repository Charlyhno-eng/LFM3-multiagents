# Pilote en entreprise sur poste individuel

Cette application aide une personne à préparer un brouillon, une synthèse ou une réponse appuyée sur des documents internes. Les agents partagent le même modèle LFM3 1,7B. Un accord entre agents ne constitue donc pas une validation indépendante.

## Première utilisation

Suivre [l’installation](../README.md), puis ouvrir [l’application locale](http://127.0.0.1:3210). Dans **Settings**, sélectionner le GGUF LFM3 1.7B Q4_K_M. Depuis **New team**, choisir un modèle d’équipe avant de remplir le formulaire. Les rôles restent modifiables.

Commencer par **Direct** pour préparer un brouillon court. **Auto review** permet plusieurs passages de relecture et **Autonomous** ajoute une critique. Pour faire travailler deux spécialistes à la suite, séparer leurs missions avec « puis ». Vérifier le routage affiché sous **Contributors**. Si nécessaire, sélectionner un agent précis.

### Service client

1. Créer un fichier UTF-8 `retours.md` avec cette procédure fictive, à remplacer par une procédure validée pour le pilote.

   > Retours : pour un achat en boutique, délai de 14 jours. Pour une commande en ligne, délai de 30 jours.

2. L’ajouter avec **Add TXT or Markdown** dans l’équipe **Service client**. Enregistrer et demander « Le client peut-il encore retourner son article après 19 jours ? Cite la règle exacte. »
3. Ouvrir **Local references** sous la question. Vérifier le texte associé à [D1]. Dans cet exemple, le délai est dépassé en boutique et ne l’est pas en ligne. Il faut connaître le canal d’achat avant de répondre au client.

La sélection repose sur les mots communs. Elle peut manquer une exception ou une procédure plus récente. Les références [D1] à [D4] sont propres à chaque question. La présence d’un identifiant valide ne garantit pas que la conclusion en découle. Seuls les extraits affichés entrent dans la réponse du tour, en plus du contexte conversationnel. Pour une synthèse exhaustive, contrôler le document complet.

### Suivi commercial

> Calcule le net de 43 lampes à 29,90 € HT avec remise de 5 % puis rédige un courriel de confirmation sans date.

Déplier **Local calculation**. Contrôler la quantité, le prix unitaire et la remise. Le montant brut vaut 1 285,70 € HT. La convention retenue arrondit le net au centime supérieur à partir du demi-centime, soit 1 221,42 € HT. La remise affichée correspond à la différence. Arrondir d’abord la remise peut donner un autre résultat. Vérifier la convention du logiciel de facturation.

Le calculateur reconnaît certaines formulations françaises avec une seule ligne, une quantité entière, un prix HT en euros et éventuellement une remise globale. Sans ce panneau, aucun calcul de commande n’a été effectué par ce module. Ne pas l’utiliser comme moteur de facturation, notamment pour la TVA, les frais et les commandes complexes.

### Pilotage de projet

> Analyse ces notes et donne un tableau action, responsable, échéance. Luc relit le contrat avant jeudi. Le devis reste à attribuer. Aucune date pour le devis.

Relire les échéances et distinguer « avant jeudi » de « jeudi ». Le devis ne doit avoir ni responsable ni date inventés. Le module ne crée aucune tâche dans un outil externe.

## Avant de réutiliser une réponse

- Attendre la fin du traitement. Une proposition en cours peut encore changer. Lire les alertes et, le cas échéant, les corrections dans **Answer**.
- Vérifier les chiffres, les hypothèses, les noms et chaque citation. Comparer les engagements annoncés avec les actions effectivement réalisées. Un texte sans alerte peut rester erroné.
- Faire valider les messages par la personne responsable. L’application ne les envoie pas. **Export answer with sources** produit un fichier texte local contenant aussi la question, les éventuels avertissements et les extraits. Relire le fichier avant de le partager.
- Pour chaque nouveau métier, constituer un jeu de demandes anonymisées et de réponses attendues. Inclure des sources contradictoires, des données manquantes et des cas hors périmètre. Faire évaluer les sorties par le métier avant d’élargir le pilote.

## Données

Utiliser un poste de confiance et conserver l’écoute sur 127.0.0.1. Le serveur ne fournit ni comptes ni séparation entre collaborateurs. Tous les chats sont accessibles dans cette interface. Le ciblage d’un agent limite les données placées dans les prompts, sans constituer un droit d’accès.

Les fichiers TXT et Markdown sont copiés dans la base SQLite locale non chiffrée, avec une limite de huit documents et 96 000 octets cumulés par chat. Chaque agent de ce chat y a accès. N’importer que des textes de confiance. Retirer un fichier réinitialise la mémoire de travail mais conserve les extraits déjà cités dans l’historique. Supprimer le chat depuis l’application pour retirer cet historique de l’interface. Les sauvegardes et exports sont distincts.

Dans **Modules**, activer la recherche web pour la veille. Décocher **Automatic search** pour limiter les appels à `/web`. Le réglage vaut pour toutes les équipes. En mode automatique, une question sur les dernières sorties peut déclencher une consultation des cinq dépôts récents d’un éditeur sur Hugging Face et de la fiche du modèle. La création du dépôt ne prouve pas la date de sortie. DuckDuckGo peut recevoir jusqu’à 160 caractères de la première ligne, notamment en cas d’échec du catalogue. Les fichiers et l’historique restent locaux. Pour les sujets confidentiels, désactiver la recherche. Les filtres de confidentialité ne détectent pas tous les secrets.

## Rejouer les essais

Les scénarios de [l’évaluation locale](../web/evaluation/business.js) utilisent des entrées fictives, sans accès à la base utilisateur ni recherche web. Exécuter depuis la racine après compilation.

```sh
export MINI_MODEL=/chemin/LFM3-1.7B-Q4_K_M.gguf
npm --prefix web run --silent evaluate
WORK_MODE=auto npm --prefix web run --silent evaluate -- email handoff
```

Chaque ligne JSON contient la demande, le routage, la réponse complète et un résultat de contrôle mécanique. Les essais utilisent le mode Direct par défaut et plafonnent les modes itératifs à trois tours. Lire les réponses même si tous les contrôles passent. Les tests de présence de mots ne suffisent pas à repérer une contradiction.

## Résultats observés le 30 décembre 2026

Les cinq premières demandes ont été exécutées en mode Direct sur la révision initiale `6d31821` puis avec les changements du pilote, sur le même poste Linux avec le même GGUF LFM3 1.7B Q4_K_M. Chaque scénario démarre avec un historique vide. Les deux suivants utilisent les nouveaux modèles d’équipe et le routage automatique. Les deux derniers testent un autre domaine, les notes de frais, avec une procédure fictive et un seul spécialiste. Les observations portent sur les réponses finales lues, pas uniquement sur les contrôles du script.

| Cas | Observation initiale | Résultat du pilote |
|---|---|---|
| Commande de 137 pièces | Les agents divergent. La synthèse annonce 1 953,44 € HT. | Le calcul local et la synthèse indiquent 2 388,94 € HT. Une phrase affirmant que la commande était prête a été retirée. |
| Courriel de retard | Le brouillon annonce un rappel « sous peu » malgré la consigne. | Le courriel propose un point de suivi sans promettre de délai. |
| Retour après 19 jours, règles dans le contexte | Les deux cas sont distingués, avec des répétitions. | Les deux délais sont comparés correctement. Le texte reste répétitif. |
| Compte rendu | « Avant jeudi » devient « jeudi ». La réponse évoque des coûts hors sujet. | Le tableau conserve « Avant jeudi » et signale les deux champs manquants du devis. |
| Marge sans coût de revient | Le modèle demande le coût et ajoute un calcul de chiffre d’affaires. | Il demande uniquement la donnée nécessaire au calcul. |
| Retour, procédure jointe | Fonction absente | La réponse cite [D1], distingue boutique et commande en ligne et demande de préciser le canal. |
| Devis de 43 lampes puis courriel | Nouveau scénario | Les deux spécialistes interviennent dans l’ordre prévu et le courriel reprend 1 221,42 € HT. |

Deux demandes supplémentaires ont été introduites après ces premiers essais. Pour le déjeuner, le premier brouillon a ajouté « reçu ou facture » sans preuve dans le document. Le contrôle a ensuite été adapté pour redemander une réponse courte à partir des sources, sans reprendre les ajouts du brouillon.

| Cas | Observation après correction |
|---|---|
| Déjeuner en déplacement | Le modèle indique le plafond de 23 € par personne et l’obligation d’un justificatif avec [D1]. La procédure ne précise pas le type de pièce. La réponse reste peu explicite sur ce dernier point. |
| Hôtel à Bordeaux, procédure absente | Le modèle demande le texte de la règle et le serveur signale l’absence d’extrait. Le test exige cet avertissement et rejette un montant inventé. |

Le courriel de retard et le devis de 43 lampes ont également été essayés en mode Auto review avec trois tours maximum. Les contrôles de ces deux cas sont passés. La relecture peut conserver une formulation maladroite ou ajouter une civilité injustifiée. Le traitement final remplace certaines civilités et signatures non fournies par « Bonjour » et un champ de signature.

Ce petit jeu de développement a servi à ajuster les consignes et les contrôles. Il ne permet pas de prédire un taux de réussite sur de nouveaux dossiers. Pendant les itérations, une réponse a même cité les bons délais tout en donnant une conclusion contradictoire. La validation métier reste indispensable.

## Veille sur les modèles locaux

Dans une équipe francophone consacrée à la veille, à GGUF ou à llama.cpp, préciser la mémoire de la machine dans un rôle, par exemple « Linux CPU, 16 Go de RAM ». Activer **Automatic search** et poser au groupe « Regarde le dernier modèle sorti par OpenBMB et dis-moi ce que tu en penses ». Une question comme « Et avec 32 Go de RAM ? » réutilise localement les sources du tour public précédent et recalcule la marge. Le panneau **Previous sources** signale cette réutilisation.

Pour les éditeurs reconnus, la recherche examine cinq dépôts récents. Elle consulte la fiche du candidat puis, si elle les identifie, le manifeste de sa conversion GGUF et une fiche antérieure citée du même éditeur. Elle ne télécharge aucun poids. Les extraits et liens figurent sous la question et dans l’export. Le candidat trouvé ne constitue pas une preuve de la toute dernière sortie.

Pour un avis collectif avec une fiche exploitable et sans documents joints, le mode automatique demande une contribution par spécialiste puis une synthèse. Le mode approfondi reste disponible. Le modèle rédige l’appréciation qualitative. Le serveur ajoute les calculs, les comparaisons reconnues et les précautions de test. La reconnaissance des formats de fiches et des noms de fichiers est partielle. Une taille manquante ou plusieurs configurations incompatibles ne permettent pas de conclure que le modèle tient en RAM.

La comparaison de mémoire suppose une résidence complète des poids et traite la capacité nominale saisie en Go comme des Gio. Elle ne prédit ni le débit, ni la consommation réelle. Vérifier séparément le contexte, les composants multimédias, la mémoire vidéo, la version du moteur et les conditions de licence. Un score communiqué par l’éditeur ne remplace pas un essai sur la machine cible.
