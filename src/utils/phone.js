// Phone numbers are typed freely ("+977-98…", "98 2436 8996", "9779824368996"), so the same
// person shows up in several spellings. The last 10 digits are the identity key for
// de-duplicating; the wa.me number gets the Nepal country code added when it's missing.
export const phoneDigits = (phone) => (phone || "").replace(/\D/g, "").replace(/^00/, "");

export const phoneKey = (phone) => {
  const d = phoneDigits(phone);
  return d.length >= 7 ? d.slice(-10) : "";
};

export const whatsappNumber = (phone) => {
  const d = phoneDigits(phone);
  return d.length === 10 && d.startsWith("9") ? `977${d}` : d;
};
