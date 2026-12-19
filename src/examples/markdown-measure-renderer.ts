import type { MeasurePresentationModel, PresentationModel } from "../presentation/presentation-model.js";
import type { Renderer } from "../rendering/renderer.js";

export class MarkdownMeasureRenderer
implements Renderer<MeasurePresentationModel, string> {
  supports(
    presentation: PresentationModel
  ): presentation is MeasurePresentationModel {
    return presentation.type === "measure";
  }

  render(presentation: MeasurePresentationModel): string {
    const unit = presentation.unit === undefined ? "" : ` ${presentation.unit}`;
    return `**${presentation.label}:** ${presentation.value}${unit}`;
  }
}
