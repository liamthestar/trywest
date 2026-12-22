/**
 * Who runs West. The law asks for this on the policies, so the policy pages and every link to them
 * stay hidden until all three are filled in.
 */
export const OWNER = { name: "Liam N Kosan", country: "the United States", email: "liamnkosan@gmail.com" };
export const LEGAL_READY = Object.values(OWNER).every(Boolean);
