// Cent amounts and hundredths of a percentage point, rounded half up.
function scaled(input) {
  const [whole, fraction = ""] = input.split(/[.,]/);
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}
function format(n) {
  return String(n / 100n) + "," + String(n % 100n).padStart(2, "0");
}

// Recognize only one unambiguous French order line. Leave other requests alone.
export function order(question) {
  const line = question.match(
    /(?<![.,])\b([1-9]\d{0,7})\s+(?:[\p{L}-]+\s+){1,3}à\s+(\d{1,8}(?:[.,]\d{1,2})?)\s*(?:€|euros?)\s*HT\b/iu,
  );
  if (
    !line ||
    /\b(?:hors remise|sans remise|avant remise uniquement|déjà|dont|acompte|port|transport|frais|TTC|TVA|marge|coût|revient|retour|annul|offert|gratuit|lot|douzaine|packs?|mensuel|abonnement|par mois|par an)\w*/iu.test(
      question,
    )
  )
    return;
  const discount = question.match(
    /\b(?:remise|réduction|rabais)\s+(?:de\s+)?(\d{1,3}(?:[.,]\d{1,2})?)\s*%/iu,
  );
  if (
    (question.match(/remise|réduction|rabais/giu)?.length || 0) !==
      Number(!!discount) ||
    (question.match(/%/g)?.length || 0) !== Number(!!discount)
  )
    return;
  if (
    question.match(/\d+(?:[.,]\d+)?/g)?.length !== (discount ? 3 : 2) ||
    /[-−+]\s*\d/.test(question)
  )
    return;
  const [, quantity, price] = line;
  const rate = scaled(discount?.[1] || "0");
  if (rate > 10000n) return;
  const gross = BigInt(quantity) * scaled(price);
  const net = (gross * (10000n - rate) + 5000n) / 10000n;
  const rows = [
    quantity +
      " × " +
      format(scaled(price)) +
      " € HT = " +
      format(gross) +
      " € HT",
  ];
  if (discount)
    rows.push("Remise " + discount[1] + " % : −" + format(gross - net) + " €");
  rows.push("Net HT : " + format(net) + " €");
  return { text: rows.join("\n"), net: format(net) };
}

export function orderIssue(calc, text, requireNet) {
  if (!calc) return "";
  const figures = (s) =>
    (
      s
        .replace(/(?<=\d)[ \u00a0\u202f](?=\d{3}\b)/g, "")
        .match(/\d+(?:[.,]\d+)?/g) || []
    ).map((x) => x.replace(".", ",").replace(/,00$/, ""));
  const expected = figures(calc.text);
  // A gross total is a known figure, but is still wrong when labelled as net.
  // Leave equations to the more general check below.
  const labelled = [
    ...text
      .replace(/\*/g, "")
      .matchAll(
        /\bnet HT[ \u00a0\u202f]*(?::|est de|s['’]élève à)\s*(\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?)\s*€(?!\s*[-–−+×])/gi,
      ),
  ];
  const net = figures(calc.net)[0];
  const actual = figures(
    text.replace(/\[D\d+\]/g, "").replace(/^\s*\d+[.)]\s+/gm, ""),
  );
  const rate = calc.text.match(/Remise ([\d.,]+) %/);
  if (rate)
    expected.push(
      String(Number(rate[1].replace(",", ".")) / 100).replace(".", ","),
    );
  if (
    actual.some((x) => !expected.includes(x)) ||
    labelled.some((m) => figures(m[1])[0] !== net) ||
    (requireNet && !actual.includes(net))
  )
    return (
      "Montants à contrôler. Reprendre le calcul local sans ajouter de chiffres. Net HT attendu : " +
      calc.net +
      " €."
    );
  return "";
}
