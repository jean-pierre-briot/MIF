/** Technology- and presentation-independent values produced by metrics. */
export interface ScalarValue {
  readonly type: "scalar";
  readonly value: number;
  readonly unit?: string;
}

export interface DurationValue {
  readonly type: "duration";
  readonly milliseconds: number;
}

export interface PercentageValue {
  readonly type: "percentage";
  readonly value: number;
}

export interface LabeledVectorValue {
  readonly type: "labeled-vector";
  readonly values: Readonly<Record<string, number>>;
}

export interface TimeSeriesPoint {
  readonly time: number;
  readonly value: number;
}

export interface TimeSeriesValue {
  readonly type: "time-series";
  readonly points: readonly TimeSeriesPoint[];
  readonly timeUnit: string;
  readonly valueUnit?: string;
}

export type MetricValue =
  | ScalarValue
  | DurationValue
  | PercentageValue
  | LabeledVectorValue
  | TimeSeriesValue;
