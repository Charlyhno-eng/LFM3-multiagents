// These checks flag review candidates, never certify the meaning of an answer.
export const correspondence = /\b(e-?mail|courriel|message|lettre|letter)\b/i;

export function communicationIssue(question, facts, text) {
  if (!correspondence.test(question)) return "";
  const supplied = question + "\n" + facts;
  const forbiddenTime =
    /(?:sans|aucun|pas de|ne promets|ni|évite)[^.\n]{0,40}(?:délai|date|échéance)/i.test(
      question,
    );
  if (
    forbiddenTime &&
    /sous peu|meilleurs délais|brefs délais|rapidement|prochainement|dès que|au plus vite|aujourd.hui|demain|sous \d+|d.ici|nous nous engageons|nous vous promettons/i.test(
      text,
    )
  )
    return "Supprime la promesse ou le délai, même vague. Ne donne aucune indication de temps.";
  const claims = [
    /(?:facture|commande|demande|livraison|dossier|remboursement|traitement) (?:est |a été |sera )?(?:prêt|validé|expédié|envoyé|traité|effectué|en cours|lancé|transmis|approuvé|planifié)(?:e|es|s)?/i,
    /nous avons (?:transmis|contacté|effectué|envoyé|procédé|expédié|relancé)/i,
    /(?:adresse de livraison|coordonnées bancaires|numéro de téléphone)/i,
  ];
  for (const pattern of claims) {
    const claim = text.match(pattern)?.[0];
    if (claim && !supplied.toLowerCase().includes(claim.toLowerCase()))
      return (
        "Vérifie ou supprime la mention non fournie « " +
        claim +
        " ». Ne prends aucun engagement supplémentaire."
      );
  }
  return "";
}

export function timingIssue(question, text) {
  if (!/\b(tableau|compte.rendu|actions|échéances?)\b/i.test(question))
    return "";
  const day = question.match(
    /\b(avant|après|au plus tard) (?:le )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/i,
  );
  if (day && !text.toLowerCase().includes(day[0].toLowerCase()))
    return "Conserve l’échéance exacte « " + day[0] + " ».";
  return "";
}

// For French mail, drop a standalone unsupported sentence only if
// substantive text remains. Skip structured tables and code.
export function trimCommitments(question, facts, text) {
  if (!communicationIssue(question, facts, text) || /[|`]/.test(text))
    return text;
  const sentences = new Intl.Segmenter("fr", { granularity: "sentence" });
  const kept = [...sentences.segment(text)]
    .map((part) => part.segment)
    .filter((part) => !communicationIssue(question, facts, part));
  const result = kept
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (
    kept.filter(
      (part) => part.trim().length >= 20 && /[.!?]$/.test(part.trim()),
    ).length < 2
  )
    return text;
  if (/suivi/i.test(question) && !/suivi/i.test(result)) return text;
  return result;
}

// A form of address or signature must not be inferred from an agent role.
export function neutralMail(question, facts, text) {
  if (!correspondence.test(question) || /[`|]/.test(text)) return text;
  const supplied = (question + "\n" + facts).toLowerCase();
  if (!/\b(?:madame|monsieur|mme|m\.)\b/i.test(supplied)) {
    text = text.replace(
      /^(>\s*)?(?:bonjour[ \t]+)?(?:madame|monsieur)[ \t]*,[ \t]*$/gim,
      (_, prefix) => (prefix || "") + "Bonjour,",
    );
  }
  if (!/sign(?:e|é|ature)/i.test(question)) {
    text = text.replace(
      /((?:cordialement|bien à vous|salutations)[,.]?[ \t]*\n+)([^\n]{1,90})\s*$/i,
      (whole, end, signature) => {
        if (
          supplied.includes(signature.trim().toLowerCase()) ||
          !/^\s*(?:l[’']équipe|le service|la direction|équipe |service )/i.test(
            signature,
          )
        )
          return whole;
        return end + "[Signature]";
      },
    );
  }
  return text;
}

// A single, overall sentence count. Ignore per-item and range requests.
export function sentenceIssue(question, text, lang) {
  const pattern =
    /\b(?:en|in) (une?|deux|trois|quatre|cinq|one|two|three|four|five|[1-9]) (?:courtes? |short )?(?:phrases?|sentences?)\b/gi;
  const matches = [...question.matchAll(pattern)];
  if (
    matches.length !== 1 ||
    /(?:phrases?|sentences?) (?:par|per|chacun|each|ou|or)\b/i.test(question)
  )
    return "";
  const n = matches[0][1].toLowerCase();
  const expected =
    Number(n) ||
    {
      un: 1,
      une: 1,
      deux: 2,
      trois: 3,
      quatre: 4,
      cinq: 5,
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
    }[n];
  const clean = text
    .replace(/^sources?\s*:\s*(?:\[D?\d+\]\s*)+$/gim, "")
    .replace(/\[D?\d+\]/gi, "")
    .replace(/^\s*\d+[.)]\s+/gm, "");
  const count = [
    ...new Intl.Segmenter(lang === "French" ? "fr" : "en", {
      granularity: "sentence",
    }).segment(clean),
  ].filter(({ segment }) => /[\p{L}\p{N}]/u.test(segment)).length;
  if (count === expected) return "";
  return lang === "French"
    ? "Respecte le nombre de phrases demandé (" +
        expected +
        "). Supprime les détails hors sujet."
    : "Use the requested number of sentences (" +
        expected +
        "). Remove unrelated details.";
}
