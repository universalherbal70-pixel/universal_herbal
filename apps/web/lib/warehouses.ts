import { warehouseLocations } from "@herbal/config";

export function warehouseLocation(name: string): string {
  const city = name.split(/\s*[-–—]\s*/, 1)[0].trim().toLowerCase();
  if (city === "bangalore") return "Bengaluru";
  return warehouseLocations.find((location) => location.toLowerCase() === city) ?? name;
}
