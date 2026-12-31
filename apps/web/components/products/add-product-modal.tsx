"use client";

import { ApiSelect, ApiOptions, useOptions } from "@/components/ui/api-options";
import { useState, type FormEvent } from "react";
import { Check, Loader2 } from "lucide-react";
import { chemicalProductForms, isChemicalCategory, type Product, type ProductCategory, type ProductForm } from "@herbal/types";
import { productSchema } from "@herbal/validations";
import { useCrm } from "@/lib/crm-store";
import { useProductCategorySettings } from "@/lib/use-product-category-settings";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";

interface AddProductModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
  product?: Product;
}

const catalogueFields = [
  { key: "brand", label: "Brand" },
  { key: "principal", label: "Principal" },
  { key: "inciName", label: "INCI name" },
  { key: "packaging", label: "Packaging" },
] as const;

const editableProductSchema = productSchema.omit({ stock: true }).partial();

export function AddProductModal({ open, onClose, onCreated, product }: AddProductModalProps) {
  const { state, addProduct, updateProduct } = useCrm();
  const { toast } = useToast();
  const directory = useOptions("warehouse");
  const warehouses = [...new Set<string>([
    ...directory.map(row => row.value),
    ...state.products.map((item) => item.warehouse).filter(Boolean),
    ...(product?.warehouse ? [product.warehouse] : []),
  ])];
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const { settings: categorySettings, availableCategories } = useProductCategorySettings();
  const [selectedCategory, setCategory] = useState<ProductCategory>(product?.category ?? "reagents");
  const category = availableCategories.some(({ id }) => id === selectedCategory)
    || (product?.category === selectedCategory && !isChemicalCategory(selectedCategory))
    ? selectedCategory : availableCategories[0]?.id ?? "";
  const chemical = isChemicalCategory(category);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const formData = new FormData(event.currentTarget);
    const optional = (key: string) => String(formData.get(key) ?? "").trim() || undefined;
    const fields = {
      ...Object.fromEntries(catalogueFields.map(({ key }) => [key, optional(key) ?? (product?.[key] ? null : undefined)])),
      name: String(formData.get("name") ?? ""),
      ...(chemical ? {
        chemicalName: optional("chemicalName"),
        casNumber: optional("casNumber") ?? (product?.casNumber ? null : undefined),
        grade: optional("grade") ?? (product?.grade ? null : undefined),
        lotNumber: optional("lotNumber") ?? (product?.lotNumber ? null : undefined),
        sdsUrl: optional("sdsUrl") ?? (product?.sdsUrl ? null : undefined),
      } : { botanicalName: optional("botanicalName") }),
      sku: String(formData.get("sku") ?? "").toUpperCase(),
      category,
      form: String(formData.get("form") ?? "powder") as ProductForm,
      price: Number(formData.get("price") ?? 0),
      cost: Number(formData.get("cost") ?? 0),
      reorderLevel: Number(formData.get("reorderLevel") ?? 0),
      warehouse: String(formData.get("warehouse") ?? "").trim(),
      unit: String(formData.get("unit") ?? ""),
      description: String(formData.get("description") ?? ""),
      benefits: String(formData.get("benefits") ?? "")
        .split(",")
        .map((benefit) => benefit.trim())
        .filter(Boolean),
    };

    const stock = Number(formData.get("stock") ?? 0);
    const changedFields = product
      ? Object.fromEntries(Object.entries(fields).filter(([key, value]) =>
          JSON.stringify(value) !== JSON.stringify(product[key as keyof typeof fields]),
        ))
      : fields;
    const parsed = product
      ? editableProductSchema.safeParse(changedFields)
      : productSchema.safeParse({ ...fields, stock });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setSaving(true);
    try {
      if (product) {
        const patch = Object.fromEntries(Object.entries(parsed.data).filter(([key]) => Object.hasOwn(changedFields, key)));
        if (Object.keys(patch).length) await updateProduct(product.id, patch);
      } else {
        await addProduct({
          ...fields,
          casNumber: parsed.data.casNumber ?? undefined,
          grade: parsed.data.grade ?? undefined,
          lotNumber: parsed.data.lotNumber ?? undefined,
          sdsUrl: parsed.data.sdsUrl ?? undefined,
          brand: parsed.data.brand ?? undefined,
          principal: parsed.data.principal ?? undefined,
          inciName: parsed.data.inciName ?? undefined,
          packaging: parsed.data.packaging ?? undefined,
          stock,
          status: "active",
        });
        onCreated?.();
      }
      setErrors({});
      toast({ title: product ? "Sample updated" : "Sample added", description: fields.name });
      onClose();
    } catch (caught) {
      setErrors({ form: caught instanceof Error ? caught.message : "Could not save the product." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={product ? "Edit sample" : "Add chemical sample"}
      description={product?.name}
      size="lg"
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" form="add-product-form" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {saving ? "Saving…" : "Save sample"}
          </button>
        </>
      }
    >
      <form id="add-product-form" onSubmit={(event) => void submit(event)} className="space-y-4">
        {errors.form ? <p role="alert" className="text-sm text-clay">{errors.form}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Sample name" error={errors.name}>
            <input name="name" className="input" placeholder="Sample name" defaultValue={product?.name} autoFocus />
          </Field>
          {chemical ? (
            <>
              <Field label="Chemical name" error={errors.chemicalName}><input name="chemicalName" className="input" required maxLength={180} defaultValue={product?.chemicalName} /></Field>
              <Field label="CAS number" error={errors.casNumber}><input name="casNumber" className="input" placeholder="e.g. 7647-14-5" maxLength={12} defaultValue={product?.casNumber} /></Field>
              <Field label="Grade" error={errors.grade}><input name="grade" className="input" placeholder="e.g. Analytical grade" maxLength={100} defaultValue={product?.grade} /></Field>
              <Field label="Lot / batch number" error={errors.lotNumber}><input name="lotNumber" className="input" maxLength={100} defaultValue={product?.lotNumber} /></Field>
              <Field label="Safety data sheet (SDS) URL" error={errors.sdsUrl}><input name="sdsUrl" type="url" className="input" placeholder="https://" maxLength={2000} defaultValue={product?.sdsUrl} /></Field>
            </>
          ) : (
            <Field label="Legacy identification" error={errors.botanicalName}><input name="botanicalName" className="input" required defaultValue={product?.botanicalName} /></Field>
          )}
          <Field label="SKU" error={errors.sku}>
            <input name="sku" className="input uppercase" placeholder="SKU" defaultValue={product?.sku} />
          </Field>
          <Field label="Unit" error={errors.unit}>
            <input name="unit" className="input" placeholder="e.g. 100 g or 250 mL" defaultValue={product?.unit} />
          </Field>
          {catalogueFields.map(({ key, label }) => <Field key={key} label={label} error={errors[key]}>
            <input name={key} className="input" maxLength={180} defaultValue={product?.[key]} />
          </Field>)}
          <Field label="Category" error={errors.category}>
            <select name="category" className="select" required value={category} onChange={(event) => setCategory(event.target.value as ProductCategory)}>
              {!category && <option value="">No categories available</option>}
              {product && !isChemicalCategory(product.category) && <option value={product.category}>
                {categorySettings.find(({ id }) => id === product.category)?.label ?? "Legacy Catalogue"}
              </option>}
              {availableCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Form" error={errors.form}>
            <ApiSelect key={String(chemical)} name="form" className="select" defaultValue={product && (!chemical || chemicalProductForms.some((form) => form === product.form)) ? product.form : "powder"}>
              {!chemical && product && !(chemicalProductForms as readonly string[]).includes(product.form) && <option value={product.form}>{product.form} (legacy)</option>}
              <ApiOptions group="chemicalForms" className="capitalize" />
            </ApiSelect>
          </Field>
          <Field label="Selling price (₹)" error={errors.price}>
            <input name="price" type="number" min={0} className="input" placeholder="Price" defaultValue={product?.price} />
          </Field>
          <Field label="Cost price (₹)" error={errors.cost}>
            <input name="cost" type="number" min={0} className="input" placeholder="Cost" defaultValue={product?.cost} />
          </Field>
          {!product ? <Field label="Opening stock" error={errors.stock}>
            <input name="stock" type="number" min={0} className="input" placeholder="Stock on hand" />
          </Field> : null}
          <Field label="Reorder level" error={errors.reorderLevel}>
            <input name="reorderLevel" type="number" min={0} className="input" placeholder="Reorder level" defaultValue={product?.reorderLevel} />
          </Field>
          <Field label="Warehouse" error={errors.warehouse}>
            <input name="warehouse" list="product-warehouses" className="input" defaultValue={product?.warehouse ?? ""} required />
            <datalist id="product-warehouses">
              {warehouses.map((warehouse) => (
                <option key={warehouse} value={warehouse}>{warehouse}</option>
              ))}
            </datalist>
          </Field>
          <Field label="Applications" error={errors.benefits}>
            <input name="benefits" className="input" placeholder="Separate applications with commas" defaultValue={product?.benefits.join(", ")} />
          </Field>
        </div>
        <Field label="Description" error={errors.description}>
          <textarea name="description" className="textarea" placeholder="Sample description" defaultValue={product?.description} />
        </Field>
      </form>
    </Modal>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[10.5px] font-medium text-clay">{error}</span> : null}
    </label>
  );
}
