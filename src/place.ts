const GENERIC = /\b(remote(?:ly)?|fully|100|first|work|from|home|wfh|based|distributed|virtual|flexible|any|anywhere|location|worldwide|global(?:ly)?|international|office|or|and|in|the|ok|friendly|only|position|role)\b/gi;
const EVERYWHERE = /\b(anywhere|worldwide|global(?:ly)?|international)\b/i;

const PLACE = "((?:the )?[A-Z][\\w.&' ,/()-]{1,80})";
const RESTRICTIONS = [
  new RegExp(`\\b(?:[Mm]ust|[Ss]hould|[Rr]equired to|[Nn]eed to|[Cc]andidates|[Aa]pplicants)\\b[^.]{0,30}?\\b(?:based|located|reside|residing|live|living)\\s+(?:in|within)\\s+${PLACE}`),
  new RegExp(`\\b(?:authori[sz]ed|eligible|legally able|right)\\s+to\\s+work\\s+(?:lawfully\\s+)?in\\s+${PLACE}`),
  /\b((?:U\.?S\.?A?|United States|UK|EU|Canada|Australia|India|LATAM|Europe)\.?)[ -](?:[Oo]nly|citizens|residents|persons?)\b/,
];

const names = (text: string, placeNames: string[]) => placeNames.some((name) => new RegExp(`(?<!\\w)${name}(?!\\w)`, "i").test(text));

/** Reads a location field: is it open to a person in one of `placeNames`? */
export function readLocation(location: string, placeNames: string[]): "open" | "elsewhere" | "unstated" {
  if (names(location, placeNames)) return "open";
  if (/[\p{L}]/u.test(location.replace(GENERIC, ""))) return "elsewhere";
  return EVERYWHERE.test(location) ? "open" : "unstated";
}

/** The sentence in a description that limits where people may live or work, unless it includes the Applicant. */
export function statedRestriction(description: string, placeNames: string[]): string | undefined {
  for (const pattern of RESTRICTIONS) {
    const match = pattern.exec(description);
    if (match && !names(match[1]!, placeNames)) return match[0].trim().slice(0, 90);
  }
  return undefined;
}
