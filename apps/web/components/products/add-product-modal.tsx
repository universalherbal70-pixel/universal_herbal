"use client";

import { useState, type FormEvent } from "react";
import { Check, Loader2 } from "lucide-react";
import type { Product, ProductCategory, ProductForm } from "@herbal/types";
import { productCategories } from "@herbal/config";
import { productSchema } from "@herbal/validations";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";

interface AddProductModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
  product?: Product;
}

const editableProductSchema = productSchema.omit({ stock: true }).partial();

export function AddProductModal({ open, onClose, onCreated, product }: AddProductModalProps) {
  const { state, addProduct, updateProduct } = useCrm();
  const { toast } = useToast();
  const warehouses = [...new Set<string>([
    ...state.products.map((item) => item.warehouse).filter(Boolean),
    ...(product?.warehouse ? [product.warehouse] : []),
  ])];
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const formData = new FormData(event.currentTarget);
    const fields = {
      name: String(formData.get("name") ?? ""),
      botanicalName: String(formData.get("botanicalName") ?? ""),
      sku: String(formData.get("sku") ?? "").toUpperCase(),
      category: String(formData.get("category") ?? "adaptogens") as ProductCategory,
      form: String(formData.get("form") ?? "capsules") as ProductForm,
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
          stock,
          status: "active",
        });
        onCreated?.();
      }
      setErrors({});
      toast({ title: product ? "Product updated" : "Product added", description: fields.name });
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
      title={product ? "Edit product" : "Add product"}
      description={product?.name}
      size="lg"
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" form="add-product-form" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {saving ? "Saving…" : "Save product"}
          </button>
        </>
      }
    >
      <form id="add-product-form" onSubmit={(event) => void submit(event)} className="space-y-4">
        {errors.form ? <p role="alert" className="text-sm text-clay">{errors.form}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Product name" error={errors.name}>
            <input name="name" className="input" placeholder="Product name" defaultValue={product?.name} autoFocus />
          </Field>
          <Field label="Botanical name" error={errors.botanicalName}>
            <input name="botanicalName" className="input" placeholder="Botanical name" defaultValue={product?.botanicalName} />
          </Field>
          <Field label="SKU" error={errors.sku}>
            <input name="sku" className="input uppercase" placeholder="SKU" defaultValue={product?.sku} />
          </Field>
          <Field label="Unit" error={errors.unit}>
            <input name="unit" className="input" placeholder="Unit or pack size" defaultValue={product?.unit} />
          </Field>
          <Field label="Category" error={errors.category}>
            <select name="category" className="select" defaultValue={product?.category ?? "adaptogens"}>
              {productCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Form" error={errors.form}>
            <select name="form" className="select" defaultValue={product?.form ?? "capsules"}>
              <option value="capsules">Capsules</option>
              <option value="powder">Powder</option>
              <option value="tincture">Tincture</option>
              <option value="tea">Tea</option>
              <option value="oil">Oil</option>
              <option value="syrup">Syrup</option>
            </select>
          </Field>
          <Field label="Selling price (₹)" error={errors.price}>
            <input name="price" type="number" min={1} className="input" placeholder="Price" defaultValue={product?.price} />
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
          <Field label="Benefits" error={errors.benefits}>
            <input name="benefits" className="input" placeholder="Separate benefits with commas" defaultValue={product?.benefits.join(", ")} />
          </Field>
        </div>
        <Field label="Description" error={errors.description}>
          <textarea name="description" className="textarea" placeholder="Product description" defaultValue={product?.description} />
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
