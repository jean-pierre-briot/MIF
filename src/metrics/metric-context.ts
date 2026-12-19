/** Evaluation data that is external to the metric's scientific definition. */
export interface MetricContext {
  readonly sessionId?: string;
  readonly subjectId?: string;
  readonly interval?: {
    readonly start: number;
    readonly end: number;
    readonly unit: string;
  };
  readonly parameters?: Readonly<Record<string, unknown>>;
}
