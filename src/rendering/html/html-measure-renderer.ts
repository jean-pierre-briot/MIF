import type { Renderer } from "../renderer.js";
import type { MeasurePresentationModel } from "../../presentation/presentation-model.js";

export class HtmlMeasureRenderer
implements Renderer<MeasurePresentationModel, HTMLElement> {
  supports(model: { readonly type: string }): model is MeasurePresentationModel {
    return model.type === "measure";
  }

  render(model: MeasurePresentationModel): HTMLElement {
    const article = document.createElement("article");
    article.className = "mif-card mif-measure";

    const label = document.createElement("h2");
    label.className = "mif-card__label";
    label.textContent = model.label;

    const value = document.createElement("p");
    value.className = "mif-measure__value";
    value.textContent = model.unit === undefined
      ? String(model.value)
      : `${model.value} ${model.unit}`;

    article.append(label, value);
    if (model.description !== undefined) {
      const description = document.createElement("p");
      description.className = "mif-card__description";
      description.textContent = model.description;
      article.append(description);
    }
    return article;
  }
}
