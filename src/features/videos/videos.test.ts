import { describe, expect, it } from "vitest";
import { formatDuration, scriptError, sceneLabel, spokenSeconds, TOTAL_VOICEOVER_MAX } from "./config";
import { voiceInput } from "./pickers";

const scenes = [
  { on_screen: "Vous mangez dehors faute de temps ?", voiceover: "Vous mangez dehors tous les soirs ?" },
  { on_screen: "30 recettes en 20 minutes", voiceover: "Trente recettes prêtes en vingt minutes." },
  { on_screen: "Recevez le guide", voiceover: "Recevez le guide maintenant." },
];

describe("video script", () => {
  it("names the scenes: the hook first, the call to action last", () => {
    expect([0, 1, 2].map((i) => sceneLabel(i, 3))).toEqual(["Accroche", "Point 1", "Appel à l'action"]);
  });

  it("reports what the server would refuse before saving", () => {
    expect(scriptError("Cuisine", scenes)).toBeNull();
    expect(scriptError(" ", scenes)).toBe("Donnez un titre à la vidéo.");
    expect(scriptError("Cuisine", scenes.slice(0, 1))).toMatch(/entre 2 et 10 scènes/);
    expect(scriptError("Cuisine", [{ ...scenes[0], on_screen: "x".repeat(91) }, scenes[2]])).toMatch(/^Accroche : le texte affiché/);
    expect(scriptError("Cuisine", [scenes[0], { ...scenes[2], voiceover: "" }])).toBe("Appel à l'action : indiquez ce que dit la voix.");
    const long = Array.from({ length: 3 }, () => ({ on_screen: "Texte", voiceover: "x".repeat(450) }));
    expect(scriptError("Cuisine", long)).toMatch(new RegExp(`plus de ${TOTAL_VOICEOVER_MAX} caractères`));
  });

  it("gives an idea of the spoken length", () => {
    expect(spokenSeconds([{ on_screen: "a", voiceover: "x".repeat(150) }])).toBe(10);
    expect(formatDuration(42_000)).toBe("42 s");
    expect(formatDuration(65_000)).toBe("1 min 05");
  });

  it("turns the voice choice into the job input", () => {
    expect(voiceInput("none")).toBeNull();
    expect(voiceInput("stock:fr-awa")).toEqual({ kind: "stock", id: "fr-awa" });
    expect(voiceInput("clone:3f0c")).toEqual({ kind: "clone", id: "3f0c" });
  });
});
