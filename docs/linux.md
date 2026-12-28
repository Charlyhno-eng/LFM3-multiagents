# Utiliser LFM3 Studio sous Linux

Suivez les commandes du [README](../README.md), puis ouvrez [le studio](http://127.0.0.1:3210).
Le serveur écoute uniquement sur l’interface de boucle locale. Il est conçu pour un poste personnel de confiance, sans authentification. Ne le publiez pas sur un réseau.

Dans **Paramètres**, indiquez un chemin local vers un GGUF LFM3 de confiance. La présence du fichier est contrôlée à l’enregistrement. La compatibilité est vérifiée à la première génération.
La variable `MINI_MODEL` prévaut au démarrage sur le chemin enregistré, qui prévaut sur l’ancien fichier de préférences du terminal. `PORT` remplace le port 3210.

1. Décrivez votre besoin puis cliquez sur **Créer mon équipe**. Les exemples remplissent le champ sans lancer le modèle.
2. Relisez les missions. **Configurer** permet de les modifier, ajouter ou retirer des agents, changer l’objectif, désactiver la synthèse ou supprimer l’équipe.
3. Écrivez à toute l’équipe ou choisissez un destinataire. Entrée envoie, Maj + Entrée ajoute une ligne. **Arrêter** abandonne le tour entier, y compris les réponses partielles.
4. La corbeille du chat efface les échanges. Retirer un agent conserve ses anciens messages dans le journal.

Les agents proposent du texte. Ils ne peuvent ni consulter vos fichiers ni intervenir dans vos logiciels. Vérifiez leurs affirmations. Les échanges ciblés sont visibles dans le journal commun de l’interface.

Les données sont enregistrées en clair dans `~/.local/share/lfm3-studio/studio.sqlite`. Pour isoler une autre installation, définissez `LFM_DATA` avant le démarrage. Arrêtez le serveur avant de sauvegarder ou déplacer la base.

## Test du navigateur avec le modèle réel

Après compilation, depuis la racine du dépôt, avec Chromium installé pour Playwright ou `CHROME` défini sur son exécutable :

```sh
MINI_MODEL=/chemin/LFM3-1.7B-Q4_K_M.gguf npm --prefix web test
```

Le test utilise un répertoire temporaire et le port 3437.

## Benchmark

Use the separate benchmark with LFM3 1.7B Q4_K_M and an ordinary prompt.

```sh
cmake --build build-web --target LFM3ngine-bench --parallel 4
model=/path/to/LFM3-1.7B-Q4_K_M.gguf
./build-web/LFM3ngine-bench --model "$model" --threads 4 --context 4096 \
  --seed 2026 --max-tokens 128 --prompt "Explain how the Linux page cache works."
```

Pass `--prompt` multiple times to reuse the context across turns. To compare
builds, save the baseline executable and run both binaries with identical
arguments, alternating which one runs first. Compare the median decode rates
and use `cmp` on the captured standard output to check for identical replies.

Use `--report-every 32` to measure each block of 32 decode intervals after
the first token. CPU is process time divided by wall time, so 300% means
three logical CPUs on average. Context is the occupied token count at the
end of the block. The figures exclude prompt processing.

Use `--max-tokens` to cap a benchmark explicitly. With hidden reasoning
enabled, a short cap can expire before the model finishes reasoning and
leave no visible text.
