export function toInternalUsername(outletCode: string, username: string) {
  const prefix = outletCode.toLowerCase().replace(/[^a-z0-9]/g, "_");
  const handle = username.toLowerCase().trim().replace(/[^a-z0-9_.]/g, "_");
  return `${prefix}.${handle}`;
}
