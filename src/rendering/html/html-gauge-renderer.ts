import type { Renderer } from "../renderer.js";
import type { GaugePresentationModel } from "../../presentation/presentation-model.js";

export class HtmlGaugeRenderer
implements Renderer<GaugePresentationModel, HTMLElement> {
  supports(model: { readonly type: string }): model is GaugePresentationModel {
    return model.type === "gauge";
  }

  render(model: GaugePresentationModel): HTMLElement {
    const article = document.createElement("article");
    article.className = "mif-card mif-gauge";

    const label = document.createElement("h2");
    label.className = "mif-card__label";
    label.textContent = model.label;

    const value = document.createElement("p");
    value.className = "mif-gauge__value";
    value.textContent = format(model.value, model.unit);

    const track = document.createElement("div");
    track.className = "mif-gauge__track";
    track.setAttribute("role", "meter");
    track.setAttribute("aria-valuemin", String(model.minimum));
    track.setAttribute("aria-valuemax", String(model.maximum));
    track.setAttribute("aria-valuenow", String(model.value));
    track.setAttribute("aria-label", model.label);

    const fill = document.createElement("div");
    fill.className = "mif-gauge__fill";
    fill.style.width = `${percentage(model)}%`;
    track.append(fill);

    const scale = document.createElement("div");
    scale.className = "mif-gauge__scale";
    const minimum = document.createElement("span");
    minimum.textContent = format(model.minimum, model.unit);
    const maximum = document.createElement("span");
    maximum.textContent = format(model.maximum, model.unit);
    scale.append(minimum, maximum);

    article.append(label, value, track, scale);
    if (model.description !== undefined) {
      const description = document.createElement("p");
      description.className = "mif-card__description";
      description.textContent = model.description;
      article.append(description);
    }
    return article;
  }
}

function percentage(model: GaugePresentationModel): number {
  const raw = (model.value - model.minimum) / (model.maximum - model.minimum);
  return Math.max(0, Math.min(1, raw)) * 100;
}

function format(value: number, unit?: string): string {
  return unit === undefined ? String(value) : `${value} ${unit}`;
}
