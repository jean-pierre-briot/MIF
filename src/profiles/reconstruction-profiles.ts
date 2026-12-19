import type { Source } from "../observation/model.js";
import type { ParticipantDescriptor } from "../interaction/reconstruction/segment-reconstructor.js";
import { genericParticipantResolver } from "../interaction/reconstruction/segment-reconstructor.js";

export type ReconstructionProfileId = "generic" | "continuator" | "guided";

export function continuatorParticipantResolver(source: Source): ParticipantDescriptor {
  if (source.sourceKind === "humanInput") {
    return Object.freeze({
      label: source.label ?? "Human musician",
      participantKind: "human",
      roleTerm: "continuator:humanMusician",
      contributionQualificationTerm: "continuator:humanContribution",
      attributionStatus: "inferred"
    });
  }
  if (source.sourceKind === "generatedOutput") {
    return Object.freeze({
      label: source.label ?? "Continuator",
      participantKind: "generativeModel",
      roleTerm: "continuator:continuatorSystem",
      contributionQualificationTerm: "continuator:generatedContribution",
      attributionStatus: "inferred"
    });
  }
  return genericParticipantResolver(source);
}

export function guidedInteractionParticipantResolver(source: Source): ParticipantDescriptor {
  if (source.sourceKind === "humanInput") {
    return Object.freeze({
      label: source.label ?? "Learner",
      participantKind: "human",
      roleTerm: "guided:learner",
      contributionQualificationTerm: "guided:learnerContribution",
      attributionStatus: "inferred"
    });
  }
  if (source.sourceKind === "referencePerformer") {
    return Object.freeze({
      label: source.label ?? "Reference performer",
      participantKind: "human",
      roleTerm: "guided:referencePerformer",
      contributionQualificationTerm: "guided:referenceContribution",
      attributionStatus: "inferred"
    });
  }
  if (source.sourceKind === "generatedOutput") {
    return Object.freeze({
      label: source.label ?? "Artificial guide",
      participantKind: "generativeModel",
      roleTerm: "guided:artificialGuide",
      contributionQualificationTerm: "guided:guideContribution",
      attributionStatus: "inferred"
    });
  }
  return genericParticipantResolver(source);
}

export function participantResolverForProfile(profile: ReconstructionProfileId) {
  switch (profile) {
    case "continuator":
      return continuatorParticipantResolver;
    case "guided":
      return guidedInteractionParticipantResolver;
    case "generic":
      return genericParticipantResolver;
  }
}
