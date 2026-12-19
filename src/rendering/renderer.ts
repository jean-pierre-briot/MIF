import type { PresentationModel } from "../presentation/presentation-model.js";

export interface Renderer<P extends PresentationModel, O> {
  supports(presentation: PresentationModel): presentation is P;
  render(presentation: P): O;
}
