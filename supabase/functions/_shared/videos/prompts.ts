import { LANGUAGE_NAMES, renderProjectBrief } from "../projects/context.ts";
import type { ProjectContext } from "../projects/types.ts";
import { MAX_VOICEOVER_CHARS, SCRIPT_LENGTHS, type ScriptLength } from "./config.ts";

export function scriptPrompt(input: {
  project: ProjectContext;
  summary: string;
  length: ScriptLength;
  instructions?: string;
}): { prompt: string; instructions: string } {
  const { scenes, maxVoiceChars } = SCRIPT_LENGTHS[input.length];
  const language = LANGUAGE_NAMES[input.project.language];
  const prompt = [
    "Projet et produit :",
    renderProjectBrief(input.project),
    "",
    "Résumé validé de l'ebook (la référence pour tout ce que dit la vidéo) :",
    input.summary.trim(),
    "",
    `Écrivez le script d'une vidéo publicitaire de ${scenes} scènes pour les réseaux sociaux.`,
    "- Scène 1 : une accroche qui arrête le défilement en moins de 3 secondes (une question ou un constat qui parle au public visé).",
    `- Scènes 2 à ${scenes - 1} : un bénéfice concret par scène, tiré du résumé.`,
    `- Scène ${scenes} : l'appel à l'action, avec le prix et la garantie s'ils sont connus.`,
    "- on_screen : le texte affiché à l'écran, court et percutant (60 caractères conseillés, 90 au maximum), sans emoji ni hashtag.",
    "- voiceover : ce que dit la voix off, à l'oral, naturel, en phrases courtes (220 caractères au maximum par scène).",
    `- Toutes les voix off réunies ne dépassent pas ${maxVoiceChars} caractères.`,
    "- title : un titre court pour retrouver cette vidéo (60 caractères au maximum).",
    input.instructions ? `\nConsignes du créateur : ${input.instructions.trim()}` : "",
  ].join("\n").trim();
  const instructions = [
    "Vous êtes scénariste de publicités vidéo courtes pour des créateurs de produits digitaux en Afrique francophone.",
    `Écrivez en ${language}${input.project.language === "fr" ? ", en vouvoyant le spectateur" : ""}.`,
    "N'inventez aucun chiffre, témoignage, résultat ou garantie qui ne figure pas dans le projet ou le résumé.",
    `Ne dépassez jamais ${MAX_VOICEOVER_CHARS} caractères de voix off au total.`,
  ].join(" ");
  return { prompt, instructions };
}
