export function companyWebsite(value: string): string | undefined {
  const input = value.trim();
  if (!input) return undefined;
  const url = URL.parse(input.includes("://") ? input : "https://" + input);
  if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password ||
      url.href.length > 2048 || url.hostname.split(".").some(part => !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(part))) {
    throw new Error("Enter a valid website, such as https://example.com, or leave it blank.");
  }
  return url.href;
}
