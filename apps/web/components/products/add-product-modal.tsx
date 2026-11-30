"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import type { Product, ProductCategory, ProductForm } from "@herbal/types";
import { productCategories } from "@herbal/config";
import { productSchema } from "@herbal/validations";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

interface AddProductModalProps {
  open: boolean;
  onClose: () => void;
}

const categoryAccents: Record<ProductCategory, [string, string]> = {
  adaptogens: ["#1F5A41", "#3F8E68"],
  immunity: ["#8A5A1F", "#D9A441"],
  digestive: ["#4A5A2F", "#9CB06A"],
  "skin-hair": ["#3A4A2F", "#8FB06A"],
  women: ["#7A4668", "#C08AAE"],
  mens: ["#3A2F24", "#8A6B3A"],
  bulk: ["#6B5A3A", "#A08A5A"],
};

export function AddProductModal({ open, onClose }: AddProductModalProps) {
  const { state, addProduct } = useCrm();
  const { toast } = useToast();
  const defaultWarehouse = state.products.find((product) => product.warehouse)?.warehouse ?? "";
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = (formData: FormData) => {
    const input = {
      name: String(formData.get("name") ?? ""),
      botanicalName: String(formData.get("botanicalName") ?? ""),
      sku: String(formData.get("sku") ?? "").toUpperCase(),
      category: String(formData.get("category") ?? "adaptogens") as ProductCategory,
      form: String(formData.get("form") ?? "capsules") as ProductForm,
      price: Number(formData.get("price") ?? 0),
      cost: Number(formData.get("cost") ?? 0),
      stock: Number(formData.get("stock") ?? 0),
      reorderLevel: Number(formData.get("reorderLevel") ?? 0),
      warehouse: String(formData.get("warehouse") ?? ""),
      unit: String(formData.get("unit") ?? ""),
      description: String(formData.get("description") ?? ""),
      benefits: String(formData.get("benefits") ?? "")
        .split(",")
        .map((benefit) => benefit.trim())
        .filter(Boolean),
    };

    const parsed = productSchema.safeParse(input);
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
    window.setTimeout(() => {
      const product: Product = {
        id: `prd_${Date.now().toString(36)}`,
        sku: parsed.data.sku,
        name: parsed.data.name,
        botanicalName: parsed.data.botanicalName,
        category: parsed.data.category,
        form: parsed.data.form,
        price: parsed.data.price,
        cost: parsed.data.cost,
        stock: parsed.data.stock,
        reorderLevel: parsed.data.reorderLevel,
        warehouse: parsed.data.warehouse,
        status: "active",
        description: parsed.data.description,
        benefits: parsed.data.benefits,
        accent: categoryAccents[parsed.data.category],
        unit: parsed.data.unit,
        soldThisMonth: 0,
        rating: 0,
      };
      addProduct(product);
      setSaving(false);
      setErrors({});
      toast({ title: "Product added", description: `${product.name} is now part of your catalogue.` });
      onClose();
    }, 450);
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Add a herbal product"
      description="A new remedy for the shelf. Fill in what you know — you can refine it later."
      size="lg"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" form="add-product-form" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {saving ? "Saving…" : "Save product"}
          </button>
        </>
      }
    >
      <form id="add-product-form" action={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Product name" error={errors.name}>
            <input name="name" className="input" placeholder="Product name" autoFocus />
          </Field>
          <Field label="Botanical name" error={errors.botanicalName}>
            <input name="botanicalName" className="input" placeholder="Botanical name" />
          </Field>
          <Field label="SKU" error={errors.sku}>
            <input name="sku" className="input uppercase" placeholder="SKU" />
          </Field>
          <Field label="Unit" error={errors.unit}>
            <input name="unit" className="input" placeholder="Unit or pack size" />
          </Field>
          <Field label="Category" error={errors.category}>
            <select name="category" className="select" defaultValue="adaptogens">
              {productCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Form" error={errors.form}>
            <select name="form" className="select" defaultValue="capsules">
              <option value="capsules">Capsules</option>
              <option value="powder">Powder</option>
              <option value="tincture">Tincture</option>
              <option value="tea">Tea</option>
              <option value="oil">Oil</option>
              <option value="syrup">Syrup</option>
            </select>
          </Field>
          <Field label="Selling price (₹)" error={errors.price}>
            <input name="price" type="number" min={1} className="input" placeholder="Price" />
          </Field>
          <Field label="Cost price (₹)" error={errors.cost}>
            <input name="cost" type="number" min={0} className="input" placeholder="Cost" />
          </Field>
          <Field label="Opening stock" error={errors.stock}>
            <input name="stock" type="number" min={0} className="input" placeholder="Stock on hand" />
          </Field>
          <Field label="Reorder level" error={errors.reorderLevel}>
            <input name="reorderLevel" type="number" min={0} className="input" placeholder="Reorder level" />
          </Field>
          <Field label="Warehouse" error={errors.warehouse}>
            <input name="warehouse" className="input" defaultValue={defaultWarehouse} placeholder="Warehouse" />
          </Field>
          <Field label="Benefits" error={errors.benefits}>
            <input name="benefits" className="input" placeholder="Separate benefits with commas" />
          </Field>
        </div>
        <Field label="Description" error={errors.description}>
          <textarea name="description" className="textarea" placeholder="What makes this remedy special?" />
        </Field>
        <div className="rounded-xl bg-mint/30 px-3 py-2.5 text-[10.5px] leading-relaxed text-forest">
          Tip: keep SKUs unique — they flow through orders, inventory and reports automatically.
        </div>
        <span className={cn("hidden", errors.price && "block")} />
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
