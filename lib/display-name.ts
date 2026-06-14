function cleanNamePart(value: string) {
  return value
    .replace(/[^a-zA-Z']+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function firstNameFrom(value?: unknown) {
  if (typeof value !== "string") return "";

  const firstName = cleanNamePart(value).split(" ")[0] ?? "";
  return firstName
    ? `${firstName.charAt(0).toUpperCase()}${firstName.slice(1).toLowerCase()}`
    : "";
}

export function getUserFirstName({
  email,
  metadata
}: {
  email?: string;
  metadata?: Record<string, unknown>;
}) {
  const emailUsername = email?.split("@")[0] ?? "";
  const metadataUsername =
    metadata?.user_name ??
    metadata?.username ??
    metadata?.preferred_username;

  if (
    emailUsername.toLowerCase().startsWith("ernesto") ||
    (typeof metadataUsername === "string" && metadataUsername.toLowerCase().startsWith("ernesto"))
  ) {
    return "Ernesto";
  }

  const profileName =
    metadata?.first_name ??
    metadata?.given_name ??
    metadata?.full_name ??
    metadata?.name ??
    metadata?.display_name;
  const profileFirstName = firstNameFrom(profileName);

  if (profileFirstName) return profileFirstName;

  return firstNameFrom(emailUsername);
}
