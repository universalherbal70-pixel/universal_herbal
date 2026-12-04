import * as XLSX from "xlsx";

export type CsvRow = Record<string, string>;

/** Common spreadsheet column names mapped to the CRM's canonical keys. */
const HEADER_ALIASES: Record<string, string> = {
  full_name: "name",
  customer_name: "name",
  email_address: "email",
  email_id: "email",
  phone_number: "phone",
  mobile_number: "phone",
  contact_number: "phone",
  customer_type: "type",
  customer_status: "status",
  expected_close_at: "expected_close_at",
  expected_close_date: "expected_close_at",
  deal_value: "value",
  win_probability: "probability",
  lead_stage: "stage",
  lead_source: "source",
  product_sku: "sku",
  item_sku: "sku",
  product_name: "name",
  botanical_name: "botanical_name",
  product_category: "category",
  product_form: "form",
  unit_price: "price",
  cost_price: "cost",
  stock_quantity: "stock",
  reorder_level: "reorder_level",
  product_status: "status",
  product_description: "description",
  product_benefits: "benefits",
  fullname: "name",
  customername: "name",
  contactname: "name",
  emailaddress: "email",
  emailid: "email",
  mail: "email",
  phonenumber: "phone",
  mobile: "phone",
  mobilenumber: "phone",
  contact: "phone",
  contactnumber: "phone",
  location: "city",
  district: "city",
  customertype: "type",
  customerstatus: "status",
  address: "line1",
  address1: "line1",
  address_line_1: "line1",
  addressline1: "line1",
  postalcode: "postal_code",
  pincode: "postal_code",
  pin: "postal_code",
  zip: "postal_code",
  zipcode: "postal_code",
  expectedclose: "expected_close_at",
  expectedcloseat: "expected_close_at",
  expectedclosedate: "expected_close_at",
  closedate: "expected_close_at",
  expectedat: "expected_close_at",
  dealvalue: "value",
  amount: "value",
  winprobability: "probability",
  probabilitypercent: "probability",
  leadstage: "stage",
  leadsource: "source",
  productsku: "sku",
  itemsku: "sku",
  productname: "name",
  botanical: "botanical_name",
  botanicalname: "botanical_name",
  chemicalname: "chemical_name",
  cas: "cas_number",
  casnumber: "cas_number",
  lotnumber: "lot_number",
  batchnumber: "lot_number",
  batch_number: "lot_number",
  sdsurl: "sds_url",
  productcategory: "category",
  productform: "form",
  unitprice: "price",
  rate: "price",
  costprice: "cost",
  stockquantity: "stock",
  stockqty: "stock",
  reorder: "reorder_level",
  reorderlevel: "reorder_level",
  productstatus: "status",
  productdescription: "description",
  productbenefits: "benefits",
};

/** Normalise spreadsheet display values such as "At Risk" or "Cold Call". */
export const normalizeEnumValue = (value: string, fallback = "") => {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!normalized) return fallback;
  const aliases: Record<string, string> = {
    men: "mens",
    ecommerce: "marketplace",
  };
  return aliases[normalized] ?? normalized;
};

const normalizeKey = (value: string) => {
  const normalized = value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return HEADER_ALIASES[normalized] ?? normalized;
};

/** Small dependency-free CSV reader supporting quotes, commas and newlines. */
export function parseCsv(text: string): CsvRow[] {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && field.length === 0) {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = "";
      if (char === "\r" && source[index + 1] === "\n") index += 1;
    } else {
      field += char;
    }
  }

  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  if (rows.length === 0) return [];

  const [header, ...dataRows] = rows;
  const keys = header.map(normalizeKey);
  return dataRows.map((cells) =>
    Object.fromEntries(
      keys.map((key, index) => [key, (cells[index] ?? "").trim()]),
    ),
  );
}

const escapeCell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return "";
  const columns = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row).forEach((key) => set.add(key));
      return set;
    }, new Set<string>()),
  );
  const header = columns.map(escapeCell).join(",");
  const lines = rows.map((row) =>
    columns.map((column) => escapeCell(row[column])).join(","),
  );
  return `\uFEFF${[header, ...lines].join("\r\n")}\r\n`;
}

const hasZipSignature = (buffer: Buffer) =>
  buffer[0] === 0x50 && buffer[1] === 0x4b;

const hasOldExcelSignature = (buffer: Buffer) =>
  buffer[0] === 0xd0 && buffer[1] === 0xcf;

function parseWorkbook(buffer: Buffer): CsvRow[] {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const sheetName = workbook.SheetNames[0];
  const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
  if (!sheet) return [];

  const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
    dateNF: "yyyy-mm-dd",
  });

  return records
    .map((record) =>
      Object.fromEntries(
        Object.entries(record).map(([key, value]) => [
          normalizeKey(key),
          value === null || value === undefined ? "" : String(value).trim(),
        ]),
      ),
    )
    .filter((row) => Object.values(row).some((value) => value !== ""));
}

function asBuffer(input: string | Buffer, fileName: string): Buffer {
  if (Buffer.isBuffer(input)) return input;
  // Legacy jobs may have stored a binary workbook as a UTF-8 string.
  if (/^\s*PK/.test(input)) return Buffer.from(input, "latin1");
  return Buffer.from(input, "utf8");
}

export function parseImportContent(
  input: string | Buffer,
  fileName: string,
): CsvRow[] {
  const buffer = asBuffer(input, fileName);
  const lowerName = fileName.toLowerCase();

  if (
    lowerName.endsWith(".xlsx") ||
    lowerName.endsWith(".xls") ||
    hasZipSignature(buffer) ||
    hasOldExcelSignature(buffer)
  ) {
    const rows = parseWorkbook(buffer);
    if (rows.length === 0) throw new Error("The Excel file has no data rows.");
    return rows;
  }

  if (lowerName.endsWith(".json")) {
    const parsed: unknown = JSON.parse(buffer.toString("utf8"));
    if (!Array.isArray(parsed)) {
      throw new Error("The JSON file must contain an array of records.");
    }
    const rows = parsed.map((item) => {
      if (!item || typeof item !== "object") return {};
      return Object.fromEntries(
        Object.entries(item as Record<string, unknown>).map(([key, value]) => [
          normalizeKey(key),
          value === null || value === undefined ? "" : String(value),
        ]),
      );
    });
    if (rows.length === 0) throw new Error("The JSON file has no data rows.");
    return rows;
  }

  const rows = parseCsv(buffer.toString("utf8"));
  if (rows.length === 0) throw new Error("The CSV file has no data rows.");
  return rows;
}
