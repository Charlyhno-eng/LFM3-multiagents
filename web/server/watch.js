// Keep the file manifest distinct from runtime measurements. Ignore split
// checkpoints rather than treating a single shard as the complete model.
export function weights(files, id) {
  const stem = id
    .split("/")[1]
    .replace(/-gguf$/i, "")
    .toLowerCase();
  const candidates = files.filter(
    (f) =>
      f.type === "file" &&
      Number.isSafeInteger(f.size) &&
      f.size > 0 &&
      /^[\w.-]+[._-]Q4_K_M\.gguf$/i.test(f.path) &&
      !/mmproj|adapter|of-\d/i.test(f.path),
  );
  return (
    candidates.find((f) => f.path.toLowerCase() === stem + "-q4_k_m.gguf") ||
    (candidates.length === 1 ? candidates[0] : undefined)
  );
}

export async function inspectCard(base, valid, card, get, hits, signal) {
  const details = { id: base.id };
  const add = (title, text, url = "https://huggingface.co/" + base.id) =>
    hits.push({ title, url, text: text.slice(0, 600) });
  const rows = card.split(/\r?\n/).map((x) =>
    x
      .replace(/\*\*/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .trim(),
  );
  for (const [key, re] of [
    [
      "runtime",
      /on-device inference.*llama\.cpp|inference across.*llama\.cpp/i,
    ],
    [
      "memory",
      /\b(memory footprint|peak memory|peak RAM)\b.*\d[.,\d]*\s*Gi?B/i,
    ],
    ["comparison", /\b(surpassing|outperforming|compared to)\b.*\d/i],
  ]) {
    const row = rows.find((x) => re.test(x) && x.length <= 600);
    if (row) details[key] = add(base.id + " · " + key, row);
  }
  const gguf = valid.find(
    (m) => m.id.toLowerCase() === base.id.toLowerCase() + "-gguf",
  );
  if (gguf) {
    try {
      const f = weights(
        await (await get("api/models/" + gguf.id + "/tree/main")).json(),
        gguf.id,
      );
      if (f) {
        details.bytes = f.size;
        details.file = add(
          gguf.id,
          f.path + " · " + f.size + " bytes",
          "https://huggingface.co/" + gguf.id + "/tree/main",
        );
      }
    } catch {
      signal.throwIfAborted();
    }
  }

  // A cited version is only a comparison candidate. Confirm it on the
  // same publisher's account before showing any architecture comparison.
  const family = base.id.match(/^([\w-]+)\/([\w-]+)-(\d+)_(\d+)$/);
  if (family) {
    const [, owner, name, major, minor] = family;
    const older = [...card.matchAll(/title=\{([\w-]+) (\d{1,3})\.(\d{1,3}):/g)]
      .filter(
        ([, n, a, b]) =>
          n === name && (+a < +major || (+a === +major && +b < +minor)),
      )
      .sort((a, b) => b[2] - a[2] || b[3] - a[3])[0];
    if (older) {
      const id = owner + "/" + name + "-" + older[2] + "_" + older[3];
      try {
        const prev = await (await get(id + "/raw/main/README.md")).text();
        const line = prev
          .replace(/\*\*/g, "")
          .split(/\r?\n/)
          .find(
            (x) =>
              x.startsWith(name + " " + older[2] + "." + older[3] + " ") &&
              /total of [\d.]+B parameters/.test(x),
          );
        if (line)
          details.previous = add(id, line, "https://huggingface.co/" + id);
      } catch {
        signal.throwIfAborted();
      }
    }
  }
  return details;
}

export function localAssessment(lookup, question, team) {
  const d = lookup?.details;
  if (!d || d.metadata !== 2) return;
  const memory = (text) =>
    [...text.matchAll(/\b(\d{1,4})\s*(?:Gio|Go|GB|GiB)\s+(?:de )?RAM\b/gi)].map(
      (m) => Number(m[1]),
    );
  const explicit = memory(question);
  if (
    !explicit.length &&
    lookup.reused &&
    !/vram|disque|stockage/i.test(question)
  ) {
    const capacity = question.match(/^et avec (\d+)\s*Gi?o\s*\??$/i);
    if (capacity) explicit.push(Number(capacity[1]));
  }
  const sizes = new Set(
    explicit.length
      ? explicit
      : memory([team.goal, ...team.agents.map((a) => a.role)].join("\n")),
  );
  const ram = sizes.size === 1 ? [...sizes][0] : null;
  const size = d.bytes / 2 ** 30;
  const over = ram && size > ram;
  const verdict = over
    ? "Je déconseille de charger tout le Q4_K_M en RAM sur cette machine"
    : "À surveiller avant déploiement";
  const lines = [`**${d.id} — ${verdict}.**`];
  if (d.file) {
    lines.push(
      `**Mémoire.** Le fichier Q4_K_M seul pèse ${size.toFixed(2).replace(".", ",")} Gio [${d.file}]. ` +
        (over
          ? `Il dépasse les ${ram} Go de RAM indiqués, avant le contexte, le système et les éventuels modules multimédias. Un chargement partiel peut entraîner des lectures disque.`
          : (ram
              ? `Sur ${ram} Gio théoriques, il reste au maximum ${(ram - size).toFixed(2).replace(".", ",")} Gio après les poids. `
              : "") +
            "Il faut encore prévoir le contexte, le système et les éventuels modules supplémentaires."),
    );
  } else
    lines.push(
      "La taille du fichier Q4_K_M n’a pas pu être vérifiée. Le nombre de paramètres actifs ne suffit pas pour estimer la RAM.",
    );
  const intro = lookup.hits[0].text;
  const moe = intro.match(/\b(\d+(?:\.\d+)?)B-A(\d+(?:\.\d+)?)B MoE\b/i);
  const prev = lookup.hits[d.previous - 1];
  const old = prev?.text.match(/total of (\d+(?:\.\d+)?)B parameters/);
  if (moe)
    lines.push(
      `**Architecture.** ${old ? "La version " + prev.title + " comptait " + old[1] + " milliards de paramètres [" + d.previous + "]. " : ""}La fiche annonce ${moe[1]} milliards de paramètres au total et ${moe[2]} milliards actifs par jeton [1]. L’activation partielle réduit le calcul par jeton par rapport à l’activation de tous les experts, mais les poids des autres experts restent à stocker.`,
    );
  const bench = lookup.hits[d.comparison - 1]?.text.match(
    /scoring ([\d.]+) on ([\w.-]+),[^;]*?surpassing ([\w.-]+) \(([\d.]+)\),.*respectively/i,
  );
  if (bench)
    lines.push(
      `**Comparaison.** Sur ${bench[2]}, l’éditeur revendique ${bench[1]} contre ${bench[4]} pour ${bench[3]} [${d.comparison}]. Ce résultat ne mesure ni la qualité du français ni le débit sur le CPU cible.`,
    );
  const note = lookup.hits[d.memory - 1]?.text || "";
  const device = note.match(/→\s*([\d.]+) GiB.* on ([\w -]{3,48})\./i);
  if (device)
    lines.push(
      `Les ${device[1].replace(".", ",")} Gio annoncés sur ${device[2]} [${d.memory}] concernent une configuration optimisée. Ce chiffre ne prédit pas la RAM utilisée sous Linux.`,
    );
  const runtime = lookup.hits[d.runtime - 1]?.text;
  if (runtime)
    lines.push(
      `L’éditeur mentionne ${/llama\.cpp-omni/i.test(runtime) ? "llama.cpp-omni" : "llama.cpp"} [${d.runtime}]. Le fonctionnement de toutes les modalités avec ta version reste à vérifier.`,
    );
  const license = lookup.hits[d.metadata - 1]?.text.match(/license:([\w.-]+)/i);
  lines.push(
    (license
      ? `Licence indiquée par le dépôt [${d.metadata}] : ${license[1]}. `
      : "") +
      "La date de création du dépôt ne confirme pas la sortie officielle.",
  );
  lines.push(
    "**Décision de test.** " +
      (over
        ? "Ne lancer un essai que sur une machine disposant de plus de mémoire ou après vérification d’une variante plus légère. "
        : "Vérifier la mémoire disponible avant un essai. ") +
      "Pour tester en français, utiliser un jeu fixe de demandes sur la machine cible. Relever les erreurs factuelles, le pic de RAM et de VRAM, la latence initiale et le débit CPU. Aucune mesure locale de ce modèle n’est disponible ici.",
  );
  if (
    lookup.reused &&
    /\b(ram|go|gio|cpu|machine|tourne|passe)\b/i.test(question)
  )
    return [lines[0], lines[1], lines.at(-1)];
  return lines;
}

// Reuse only the immediately preceding completed public lookup. Never send
// the previous conversation or local hardware details to a search service.
export function followupCatalog(team, question) {
  if (
    !/^(?:et |alors |mais )?(?:ça |il |ce modèle |sur ma machine|avec \d+\s*(?:Go|Gio)|qu.en penses.tu|ton avis|tu en penses quoi)/i.test(
      question,
    ) ||
    !/\b(?:ram|go|gio|cpu|tourne|passe|machine|matériel|avis|penses|local|mémoire)\b/i.test(
      question,
    ) ||
    /\b(?:autre|nouveau|nouvelle|dernier|compare|web|internet)\b/i.test(
      question,
    )
  )
    return;
  const turns = team.messages.slice(team.contextStart || 0);
  const index = turns.findLastIndex((m) => m.agent === "user");
  const previous = turns[index];
  if (
    !previous?.search?.details ||
    previous.target ||
    previous.interruption ||
    !turns.slice(index + 1).some((m) => m.final && !m.partial && !m.target)
  )
    return;
  return { ...previous.search, reused: true };
}

// The qualitative paragraph should not turn an example into a guarantee.
// Keep quantitative comparisons in the separately sourced sections.
export function reviewOpinion(text, lookup) {
  const intro = lookup.hits[0].text;
  const unsupported =
    /cloud|confidentialit|plus (?:réacti|rapid|privé|performant|sûr|sécuris)|garanti|sans (?:connexion|internet)|hors ligne|\d+\s*(?:Go|GiB|Gio|tokens|%|ms\b)|\[(?!1\])\d+\]/i;
  if (!unsupported.test(text) && /\[1\]/.test(text)) return text;
  if (lookup.reused) return "";
  if (
    /full.duplex/i.test(intro) &&
    /video/i.test(intro) &&
    /audio/i.test(intro) &&
    /tool use/i.test(intro)
  ) {
    return "L’intérêt pour une entreprise serait de traiter le son et la vidéo pendant un échange et de déclencher des outils [1]. Pour une assistance à distance, je testerais par exemple si le modèle peut suivre une manipulation filmée et tenir compte d’une correction orale en cours de tâche. Pour rédiger des courriels, cette capacité apporte peu.";
  }
  return "";
}
