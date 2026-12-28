import { randomUUID } from "node:crypto";
import { generate } from "./engine.js";

const grammar = (
  count,
) => String.raw`root ::= "{\"projet\":\"" label "\",\"agents\":[" agent ${' "," agent'.repeat(count - 1)} "]}"
agent ::= "{\"métier\":\"" label "\",\"mission\":\"" task "\"}"
label ::= [A-Za-zÀ-ÿ] [A-Za-zÀ-ÿ0-9 '&-]{1,34}
task ::= [^"\\\r\n]{5,150}`;

export async function design(model, signal, goal) {
  const count = Number(
    await generate(
      model,
      signal,
      `Combien de tâches distinctes sont explicitement demandées ? Réponds uniquement par un chiffre de 1 à 4. Une demande simple compte pour 1.
Demande : Je veux traduire un mail en espagnol.
Nombre de tâches : 1
Demande : Je dois écrire un livre, le corriger et le publier.
Nombre de tâches : 3
Demande : Je veux préparer mes réunions et rédiger les comptes rendus.
Nombre de tâches : 2
Demande : ${goal}
Nombre de tâches :`,
      undefined,
      'root ::= " " [1-4]',
      8,
    ),
  );
  if (!Number.isInteger(count) || count < 1 || count > 4)
    throw new Error("Nombre d’agents invalide.");
  const prompt = `Voici mon besoin : ${goal}
Conçois l'équipe minimale pour ce projet. Réponds en JSON en français. Nomme le projet en deux ou trois mots spécifiques à mon besoin. Propose exactement ${count} spécialiste(s), un par fonction demandée, sans superviseur. Chaque agent porte le nom de son métier et a une mission distincte en une phrase.`;
  const response = await generate(
    model,
    signal,
    prompt,
    undefined,
    grammar(count),
    450,
  );
  let plan;
  try {
    plan = JSON.parse(response);
  } catch {
    throw new Error("Équipe incomplète. Précisez votre objectif.");
  }
  if (plan.agents.some((a) => !a.mission.trim()))
    throw new Error("Mission vide. Précisez votre objectif.");
  const agents = plan.agents.map((a) => ({
    id: randomUUID(),
    name: a.métier.trim(),
    role: a.mission.trim(),
  }));
  return {
    id: randomUUID(),
    name: plan.projet.trim(),
    goal,
    agents,
    synthesis: agents.length > 1,
    messages: [],
  };
}
export async function discuss(model, signal, team, question, target, send) {
  const agents = team.agents.filter((a) => !target || a.id === target);
  if (!agents.length) throw new Error("Choisissez un agent existant.");
  const messages = [{ name: "Vous", agent: "user", text: question, target }];
  const context = (id) =>
    team.messages
      .filter(
        (m) =>
          m.agent === id ||
          m.agent === "summary" ||
          (m.agent === "user" && (!m.target || m.target === id)),
      )
      .map((m) => m.name + ": " + m.text)
      .join("\n")
      .slice(-2600);
  async function answer(id, name, role, notes = "") {
    const index = messages.length;
    const message = { name, agent: id, text: "" };
    messages.push(message);
    send({ index, message });
    const prompt = `Projet : ${team.goal}
Tu es ${name}. Mission : ${role}
Historique : ${context(id)}
${notes}
Tu n’as aucun accès externe. Utilise uniquement les informations fournies. Si une valeur manque, demande-la. Réponds en français dans ta spécialité en 80 mots maximum.
Demande actuelle : ${question}`;
    message.text = await generate(
      model,
      signal,
      prompt,
      (chunk, rate) => send({ index, chunk, rate }),
      undefined,
      384,
    );
    send({ index, message });
    return name + ": " + message.text.slice(0, 1200);
  }
  const replies = await Promise.all(
    agents.map((a) => answer(a.id, a.name, a.role)),
  );
  if (team.synthesis && agents.length > 1)
    await answer(
      "summary",
      "Synthèse",
      "Consolide les contributions en une réponse unique, signale les désaccords et propose la prochaine étape.",
      replies.join("\n").slice(0, 4800),
    );
  return messages;
}
