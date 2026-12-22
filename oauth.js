const CONFIGURATION_ERROR =
  "Google Drive sign-in is not configured. Add a Google OAuth web client ID to config.js, enable the Drive API, and authorize this site in Google Cloud. See the OAuth setup in README.md.";
const INVALID_CLIENT_ID_ERROR =
  "The Google OAuth client ID in config.js looks invalid. Use the ID for a Google Cloud Web application.";

export function getGoogleClientId(value) {
  const clientId = typeof value === "string" ? value.trim() : "";
  if (!clientId) throw new Error(CONFIGURATION_ERROR);
  if (!clientId.endsWith(".apps.googleusercontent.com")) {
    throw new Error(INVALID_CLIENT_ID_ERROR);
  }
  return clientId;
}
