/** Experiment configuration, not the MIF segmentation threshold. */
export interface PhraseGapConfiguration {
  readonly seconds: number;
  readonly origin: "methodDefault" | "explicit" | "experimentConfiguration";
}

export function phraseGapConfiguration(seconds: number, origin: PhraseGapConfiguration["origin"]): PhraseGapConfiguration {
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error("Phrase gap must be a finite non-negative number");
  if (!["methodDefault", "explicit", "experimentConfiguration"].includes(origin)) throw new Error("Invalid phrase-gap origin");
  if (origin === "methodDefault" && seconds !== 1) throw new Error("The documented Web Continuator default is 1 second; use an explicit or confirmed origin for a different value");
  return Object.freeze({ seconds, origin });
}

export const WEB_CONTINUATOR_DEFAULT_PHRASE_GAP = phraseGapConfiguration(1, "methodDefault");
