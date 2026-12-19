import type { IdFactory } from "../core/id.js";
import type { EntityReference, ExtensionUse } from "../core/model.js";
import { reference } from "../core/model.js";
import { entityIndex } from "../document/entities.js";
import type { MifDocument } from "../document/model.js";
import type { Derivation, Method, MethodVersion, ParameterSet, ParameterValue, ResponsibleAgent } from "../provenance/model.js";
import { mergeProvenanceModels } from "../provenance/services/processing-provenance.js";
import type { Claim, ClaimStatus, ConfidenceAssessment, EvidenceRelation, EvidenceRelationType, StatementType } from "./model.js";

const freezeArray = <T>(items: readonly T[]): readonly T[] => Object.freeze([...items]);

export type ReviewPerspective =
  | "participant"
  | "therapist"
  | "researcher"
  | "teacher"
  | "musician"
  | "observer"
  | "other";

export interface InterpretationDraftAnnotation {
  readonly id: string;
  readonly createdAt: string;
  readonly authorLabel: string;
  readonly perspective: ReviewPerspective;
  readonly claimContent: string;
  readonly statementType?: StatementType;
  readonly claimStatus: ClaimStatus;
  readonly evidenceRelationType: EvidenceRelationType;
  readonly evidenceIds: readonly string[];
  readonly confidence?: number;
  readonly comment?: string;
}

export interface InterpretationDraft {
  readonly schemaVersion: "mif-interpretation-draft-0.1";
  readonly mifDocumentId: string;
  readonly interactionSessionId: string;
  readonly sourceViewGeneratedAt?: string;
  readonly exportedAt: string;
  readonly annotations: readonly InterpretationDraftAnnotation[];
}

export interface InterpretationDraftMergeContext {
  readonly idFactory: IdFactory;
  readonly now: () => string;
}

export interface InterpretationDraftMergeOutput {
  readonly document: MifDocument;
  readonly responsibleAgents: readonly ResponsibleAgent[];
  readonly claims: readonly Claim[];
  readonly evidenceRelations: readonly EvidenceRelation[];
  readonly confidenceAssessments: readonly ConfidenceAssessment[];
}

function ensureExtension(extensions: readonly ExtensionUse[], extension: ExtensionUse): readonly ExtensionUse[] {
  return extensions.some(item => item.extensionId === extension.extensionId && item.version === extension.version)
    ? extensions
    : freezeArray([...extensions, extension]);
}

function authorKey(annotation: InterpretationDraftAnnotation): string {
  return `${annotation.perspective}::${annotation.authorLabel.trim().toLocaleLowerCase()}`;
}

export function parseInterpretationDraft(json: string): InterpretationDraft {
  const parsed: unknown = JSON.parse(json);
  if (typeof parsed !== "object" || parsed === null) throw new Error("Interpretation draft root must be an object");
  const candidate = parsed as Partial<InterpretationDraft>;
  if (candidate.schemaVersion !== "mif-interpretation-draft-0.1") {
    throw new Error(`Unsupported interpretation draft schema: ${String(candidate.schemaVersion)}`);
  }
  if (!Array.isArray(candidate.annotations)) throw new Error("Interpretation draft annotations must be an array");
  return parsed as InterpretationDraft;
}

export function mergeInterpretationDraft(
  document: MifDocument,
  draft: InterpretationDraft,
  context: InterpretationDraftMergeContext
): InterpretationDraftMergeOutput {
  if (draft.mifDocumentId !== document.id) {
    throw new Error(`Interpretation draft targets document ${draft.mifDocumentId}, not ${document.id}`);
  }
  if (!document.interaction.sessions.some(session => session.id === draft.interactionSessionId)) {
    throw new Error(`Interpretation draft references unknown InteractionSession ${draft.interactionSessionId}`);
  }
  const index = entityIndex(document);
  const agentByAuthor = new Map<string, ResponsibleAgent>();
  const agents: ResponsibleAgent[] = [];
  const claims: Claim[] = [];
  const evidenceRelations: EvidenceRelation[] = [];
  const confidenceAssessments: ConfidenceAssessment[] = [];
  const derivations: Derivation[] = [];
  const now = context.now();

  const method: Method = Object.freeze({
    id: context.idFactory.next("method"),
    entityType: "mif:Method",
    label: "Participatory interpretation draft merge",
    description: "Transforms review annotations exported by the MIF report into explicit Claims, EvidenceRelations, ConfidenceAssessments, and ResponsibleAgents."
  });
  const methodVersion: MethodVersion = Object.freeze({
    id: context.idFactory.next("method-version"),
    entityType: "mif:MethodVersion",
    label: "Participatory interpretation draft merge 0.1",
    methodRef: reference(method),
    version: "0.1.0",
    description: method.description,
    implementation: "MIF TypeScript reference implementation alpha.6"
  });
  const parameterSet: ParameterSet = Object.freeze({
    id: context.idFactory.next("parameter-set"),
    entityType: "mif:ParameterSet",
    label: "Interpretation draft merge parameters",
    values: freezeArray<ParameterValue>([
      { name: "draftSchemaVersion", value: draft.schemaVersion, origin: "explicit" },
      { name: "annotationCount", value: draft.annotations.length, origin: "derived" },
      { name: "sourceViewGeneratedAt", value: draft.sourceViewGeneratedAt ?? null, origin: "explicit" }
    ])
  });
  const softwareAgent: ResponsibleAgent = Object.freeze({
    id: context.idFactory.next("responsible-agent"),
    entityType: "mif:ResponsibleAgent",
    label: "MIF participatory review merge service",
    agentKind: "software"
  });
  const provenanceExecutionId = context.idFactory.next("execution");

  for (const annotation of draft.annotations) {
    const authorLabel = annotation.authorLabel.trim();
    const claimContent = annotation.claimContent.trim();
    if (!authorLabel) throw new Error(`Annotation ${annotation.id} has no author label`);
    if (!claimContent) throw new Error(`Annotation ${annotation.id} has no claim content`);
    if (annotation.statementType !== undefined && !["descriptive-finding", "hypothesis", "interpretation", "other"].includes(annotation.statementType)) {
      throw new Error(`Annotation ${annotation.id} has unsupported statementType`);
    }
    const evidenceEntities = annotation.evidenceIds.map(id => {
      const entity = index.get(id);
      if (!entity) throw new Error(`Annotation ${annotation.id} references unknown evidence ${id}`);
      return entity;
    });
    if (evidenceEntities.length === 0) throw new Error(`Annotation ${annotation.id} has no evidence`);

    const key = authorKey(annotation);
    let author = agentByAuthor.get(key);
    if (!author) {
      author = Object.freeze({
        id: context.idFactory.next("responsible-agent"),
        entityType: "mif:ResponsibleAgent",
        label: `${authorLabel} (${annotation.perspective})`,
        agentKind: "human",
        pseudonym: authorLabel
      });
      agentByAuthor.set(key, author);
      agents.push(author);
    }

    const scopeRefs: EntityReference[] = [
      Object.freeze({ id: draft.interactionSessionId, entityType: "mif:InteractionSession" }),
      ...evidenceEntities.map(reference)
    ];
    const claim: Claim = Object.freeze({
      id: context.idFactory.next("claim"),
      entityType: "mif:Claim",
      label: `Review claim ${annotation.id}`,
      content: claimContent,
      ...(annotation.statementType ? { statementType: annotation.statementType } : {}),
      status: annotation.claimStatus,
      scopeRefs: freezeArray(scopeRefs),
      responsibleAgentRef: reference(author),
      createdAt: annotation.createdAt,
      ...(annotation.comment?.trim() ? { contextualNote: annotation.comment.trim() } : {})
    });
    claims.push(claim);

    for (const evidence of evidenceEntities) {
      evidenceRelations.push(Object.freeze({
        id: context.idFactory.next("evidence-relation"),
        entityType: "mif:EvidenceRelation",
        label: `${annotation.evidenceRelationType} evidence for ${claim.label ?? claim.id}`,
        evidenceRef: reference(evidence),
        claimRef: reference(claim),
        relationType: annotation.evidenceRelationType,
        responsibleAgentRef: reference(author)
      }));
    }

    if (annotation.confidence !== undefined) {
      if (!Number.isFinite(annotation.confidence) || annotation.confidence < 0 || annotation.confidence > 1) {
        throw new Error(`Annotation ${annotation.id} confidence must be between 0 and 1`);
      }
      confidenceAssessments.push(Object.freeze({
        id: context.idFactory.next("confidence-assessment"),
        entityType: "mif:ConfidenceAssessment",
        label: `Confidence in ${claim.label ?? claim.id}`,
        targetRef: reference(claim),
        value: annotation.confidence,
        scale: "0..1",
        responsibleAgentRef: reference(author)
      }));
    }

    derivations.push(Object.freeze({
      id: context.idFactory.next("derivation"),
      entityType: "mif:Derivation",
      label: `${claim.label ?? claim.id} interpretation derivation`,
      derivedRef: reference(claim),
      inputRefs: freezeArray(evidenceEntities.map(reference)),
      executionRef: Object.freeze({ id: provenanceExecutionId, entityType: "mif:Execution" }),
      derivationType: "interpretedFrom"
    }));
  }

  const outputRefs = freezeArray([
    ...agents.map(reference),
    ...claims.map(reference),
    ...evidenceRelations.map(reference),
    ...confidenceAssessments.map(reference)
  ]);
  const evidenceInputRefs = freezeArray([
    Object.freeze({ id: draft.interactionSessionId, entityType: "mif:InteractionSession" } as EntityReference),
    ...draft.annotations.flatMap(annotation => annotation.evidenceIds.map(id => reference(index.get(id)!)))
  ]);
  const execution = Object.freeze({
    id: provenanceExecutionId,
    entityType: "mif:Execution" as const,
    label: "Participatory interpretation draft merge execution",
    executionKind: "interpretation" as const,
    methodVersionRef: reference(methodVersion),
    parameterSetRef: reference(parameterSet),
    responsibleAgentRefs: freezeArray([reference(softwareAgent), ...agents.map(reference)]),
    inputRefs: evidenceInputRefs,
    outputRefs,
    status: "completed" as const,
    startedAt: now,
    endedAt: context.now()
  });

  const updated: MifDocument = Object.freeze({
    ...document,
    prototypeVersion: "0.4.0-alpha.7",
    extensions: ensureExtension(document.extensions, {
      extensionId: "mif-participatory-review",
      version: "0.1.0",
      namespace: "review"
    }),
    interpretation: Object.freeze({
      ...document.interpretation,
      claims: freezeArray([...document.interpretation.claims, ...claims]),
      evidenceRelations: freezeArray([...document.interpretation.evidenceRelations, ...evidenceRelations]),
      confidenceAssessments: freezeArray([...document.interpretation.confidenceAssessments, ...confidenceAssessments])
    }),
    provenance: mergeProvenanceModels(document.provenance, Object.freeze({
      responsibleAgents: freezeArray([softwareAgent, ...agents]),
      methods: freezeArray([method]),
      methodVersions: freezeArray([methodVersion]),
      parameterSets: freezeArray([parameterSet]),
      executions: freezeArray([execution]),
      derivations: freezeArray(derivations)
    }))
  });

  return Object.freeze({
    document: updated,
    responsibleAgents: freezeArray(agents),
    claims: freezeArray(claims),
    evidenceRelations: freezeArray(evidenceRelations),
    confidenceAssessments: freezeArray(confidenceAssessments)
  });
}
