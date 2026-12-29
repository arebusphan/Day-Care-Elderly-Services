const configuredApiUrl = import.meta.env.VITE_API_BASE_URL?.trim();

export const API_BASE_URL = (configuredApiUrl ||
  (import.meta.env.DEV
    ? "http://localhost:5075"
    : "https://day-care-elderly-services-inze.onrender.com"))
  .replace(/\/+$/, "");
