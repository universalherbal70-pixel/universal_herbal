import type { SampleRequest } from "@herbal/types";

export function sampleConversionByProduct(requests: SampleRequest[]) {
  const products = new Map<string, { id: string; name: string; sku: string; total: number; Pending: number; Converted: number; Rejected: number }>();
  for (const request of requests) {
    const product = products.get(request.productId) ?? {
      id: request.productId, name: request.productName, sku: request.productSku, total: 0, Pending: 0, Converted: 0, Rejected: 0,
    };
    product.total += 1;
    product[request.conversionStatus] += 1;
    products.set(product.id, product);
  }
  return [...products.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}
