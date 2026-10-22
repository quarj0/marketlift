/** Contact details are seller-supplied; sanitize before creating a phone URI. */
export function phoneDialHref(phone: string): string | null {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return `tel:${phone.trim().startsWith("+") ? "+" : ""}${digits}`;
}

function vcardEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
}

/** Mobile browsers can open/import a .vcf into their contact manager. */
export function sellerContactVCard(name: string, phone: string): string | null {
  const href = phoneDialHref(phone);
  if (!href) return null;
  const fullName = (name.trim() || "Marketlift seller").slice(0, 150);
  const dialNumber = href.slice(4);
  const card = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${vcardEscape(fullName)}`,
    `TEL;TYPE=CELL:${dialNumber}`,
    "END:VCARD",
    "",
  ].join("\r\n");
  return `data:text/vcard;charset=utf-8,${encodeURIComponent(card)}`;
}
