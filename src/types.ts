export type Pay = { min: number; max: number; currency: string; period: "hour" | "day" | "week" | "month" | "year" };

export type Posting = {
  url: string;
  title: string;
  company: string;
  /** Countries the employer accepts. Empty means anywhere, undefined means it does not say. */
  countries: string[] | undefined;
  /** Undefined means the employer does not say. */
  remote: boolean | undefined;
  /** Plain text. */
  description: string;
  postedAt: Date;
  pay?: Pay;
};

export type Profile = {
  country: string;
  countryCode: string;
  /** Every place name in a location that includes the Applicant: country, city, regions. */
  placeNames: string[];
  /** Hours the Applicant cannot work, in their own time zone. */
  unavailable: { timeZone: string; from: string; to: string };
  /** Monthly. */
  payFloor: { amount: number; currency: string };
  /** Value of one unit of each currency in US dollars. */
  usdRates: Record<string, number>;
  /** Postings asking for more years than this are rejected. */
  maxYears: number;
  /** Postings asking for more than this are kept but marked as a stretch. */
  comfortableYears: number;
  maxAgeDays: number;
  searches: string[];
  skills: string[];
  excludeCompanies: string[];
};

export type Lane = "automation" | "bottleneck" | "ai-engineer" | "ml-vision";
export type Kept = { posting: Posting; lane: Lane; score: number; skills: string[]; confirm: string[] };
export type Rejected = { posting: Posting; reason: string };
export type Shortlist = { kept: Kept[]; rejected: Rejected[] };
