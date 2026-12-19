/** Technology-independent models describing what should be communicated. */
export interface MeasurePresentationModel {
  readonly type: "measure";
  readonly label: string;
  readonly value: number;
  readonly unit?: string;
  readonly description?: string;
}

export interface GaugePresentationModel {
  readonly type: "gauge";
  readonly label: string;
  readonly value: number;
  readonly minimum: number;
  readonly maximum: number;
  readonly unit?: string;
  readonly description?: string;
}

export interface TextPresentationModel {
  readonly type: "text";
  readonly text: string;
}

export interface TablePresentationModel {
  readonly type: "table";
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface ChartSeriesModel {
  readonly name: string;
  readonly values: readonly number[];
}

export interface ChartPresentationModel {
  readonly type: "chart";
  readonly title: string;
  readonly xAxis: {
    readonly label: string;
    readonly unit?: string;
    readonly values: readonly number[];
  };
  readonly yAxis: {
    readonly label: string;
    readonly unit?: string;
  };
  readonly series: readonly ChartSeriesModel[];
}

export type PresentationModel =
  | MeasurePresentationModel
  | GaugePresentationModel
  | TextPresentationModel
  | TablePresentationModel
  | ChartPresentationModel;

export type PresentationType = PresentationModel["type"];
