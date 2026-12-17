import { cloneElement, isValidElement, useId, type ReactNode } from "react";

const addressFields = [
  ["country", "Country / Region", 100],
  ["building", "Flat, house, or building", 160],
  ["line1", "Street address", 240],
  ["city", "City", 100],
  ["state", "State / Province", 100],
  ["postalCode", "Postal code", 24],
] as const;

const addressInputNames = [...addressFields.map(([name]) => name), "latitude", "longitude"];

export function Field({ label, children, error }: { label: string; children: ReactNode; error?: string }) {
  const errorId = useId();
  const control = error && isValidElement<{ "aria-invalid"?: boolean; "aria-describedby"?: string }>(children)
    ? cloneElement(children, {
        "aria-invalid": true,
        "aria-describedby": [children.props["aria-describedby"], errorId].filter(Boolean).join(" "),
      })
    : children;
  return (
    <div className="min-w-0">
      <label className="block"><span className="label">{label}</span>{control}</label>
      {error ? <p id={errorId} className="mt-1 text-sm font-medium text-clay">{error}</p> : null}
    </div>
  );
}

export function AddressFields({ variant, label, primary = false, clearable = false, showCoordinates = true, errors, defaultValues }: {
  variant: string;
  label: string;
  primary?: boolean;
  clearable?: boolean;
  showCoordinates?: boolean;
  errors?: Record<string, string>;
  defaultValues?: Record<string, string | number | undefined>;
}) {
  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-line px-4 pb-4 pt-2">
      <legend className="px-2 text-sm font-semibold text-forest">{label}</legend>
      {addressFields.map(([key, label, maxLength]) => {
        const required = primary && (key === "city" || key === "state");
        return (
          <Field key={key} label={required ? `${label} *` : label} error={errors?.[`${variant}-${key}`]}>
            <input name={`${variant}-${key}`} className="input" maxLength={maxLength} required={required}
              minLength={required ? 2 : undefined}
              defaultValue={defaultValues?.[key] ?? (primary && key === "country" ? "India" : undefined)} />
          </Field>
        );
      })}
      {showCoordinates ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Latitude" error={errors?.[`${variant}-latitude`]}><input name={`${variant}-latitude`} className="input" type="number" step="any" min={-90} max={90} defaultValue={defaultValues?.latitude} /></Field>
          <Field label="Longitude" error={errors?.[`${variant}-longitude`]}><input name={`${variant}-longitude`} className="input" type="number" step="any" min={-180} max={180} defaultValue={defaultValues?.longitude} /></Field>
        </div>
      ) : null}
      {clearable ? (
        <button
          type="button"
          aria-label={`Clear ${label.toLowerCase()}`}
          className="btn-ghost ml-auto flex"
          onClick={(event) => {
            const form = event.currentTarget.form;
            for (const key of addressInputNames) {
              const input = form?.elements.namedItem(`${variant}-${key}`);
              if (input instanceof HTMLInputElement) {
                input.value = "";
                if (errors?.[input.name]) input.dispatchEvent(new Event("input", { bubbles: true }));
              }
            }
          }}
        >
          Clear all
        </button>
      ) : null}
    </fieldset>
  );
}

export function readAddress(read: (name: string) => string, variant: string) {
  const value = (key: string) => read(`${variant}-${key}`);
  const latitude = value("latitude");
  const longitude = value("longitude");
  return {
    country: value("country") || undefined,
    building: value("building") || undefined,
    line1: value("line1") || undefined,
    city: value("city"),
    state: value("state"),
    postalCode: value("postalCode") || undefined,
    latitude: latitude ? Number(latitude) : undefined,
    longitude: longitude ? Number(longitude) : undefined,
  };
}

export function copyAddressFields(form: HTMLFormElement, from: string, to: string) {
  for (const key of addressInputNames) {
    const source = form.elements.namedItem(`${from}-${key}`);
    const target = form.elements.namedItem(`${to}-${key}`);
    if (source instanceof HTMLInputElement && target instanceof HTMLInputElement) target.value = source.value;
  }
}
